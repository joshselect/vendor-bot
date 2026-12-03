"use server";

import { photon, photonProjectId, whatsappResourceId } from "@/lib/photon";
import { getVendor, getVendors } from "@/actions/vendors";
import { db } from "@/db/drizzle";
import { eq, sql } from "drizzle-orm";
import type {
  Space,
  Message,
  WhatsappBusinessMessage,
  WhatsappBusinessSpace,
} from "@photon-ai/api";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  ensureConversation,
  sendConversationText,
  storeMessage,
} from "@/lib/messages";
import { conversations as conversationRecords } from "@/db/schema";

export async function getConversation(
  chatId: string,
  pageToken?: string,
  pageSize = 50,
) {
  if (!/^pho_spc_[0-9a-hjkmnp-tv-z]{26}$/.test(chatId)) notFound();
  const local = await ensureConversation(chatId);
  const [page, vendors, deletions] = await Promise.all([
    photon.projects.listMessages({
      path: { id: photonProjectId },
      query: {
        platform: "whatsapp_business",
        resourceId: whatsappResourceId,
        excludeContentTypes:
          "message.delete,message.read,space.typing.update,space.participants.update,space.profile.share,reaction,poll.update,poll.vote",
        spaceId: chatId,
        order: "desc",
        pageSize,
        pageToken,
      },
    }),
    getVendors(),
    getConversationDeletions(chatId),
  ]);
  const vendor = vendors.find((vendor) => vendor.id === local.vendorId) ?? null;
  const messages: Message[] = page.items;
  await Promise.all(
    messages
      .filter(
        (message): message is WhatsappBusinessMessage =>
          message.platform === "whatsapp_business",
      )
      .map((message) => storeMessage(message, local.id)),
  );
  return {
    id: chatId,
    title: vendor
      ? vendor.shopName || `${vendor.firstName} ${vendor.lastName}`
      : local.displayName || local.phone,
    handle: local.phone,
    vendor,
    vendorChoices: vendors.map(({ id, firstName, lastName, shopName }) => ({
      id,
      firstName,
      lastName,
      shopName,
    })),
    senderId: local.senderId,
    localId: local.id,
    followUpAt: local.followUpAt,
    deletedMessageIds: deletions,
    messages: messages
      .filter(
        (message): message is WhatsappBusinessMessage =>
          message.platform === "whatsapp_business",
      )
      .toReversed(),
    nextPageToken: page.nextPageToken,
  };
}

async function getConversationDeletions(chatId: string) {
  const deleted = new Set<string>();
  let pageToken: string | undefined;
  do {
    const page = await photon.projects.listMessages({
      path: { id: photonProjectId },
      query: {
        platform: "whatsapp_business",
        resourceId: whatsappResourceId,
        spaceId: chatId,
        pageSize: 200,
        order: "desc",
        pageToken,
        excludeContentTypes:
          "attachment,group,message.read,message.update,poll,poll.update,poll.vote,reaction,space.background.update,space.participants.update,space.profile.share,space.typing.update,text,voice",
      },
    });
    const messages: Message[] = page.items;
    for (const message of messages) {
      if (
        message.platform === "whatsapp_business" &&
        message.content.type === "message.delete" &&
        message.parentMessageId &&
        (message.status === "received" ||
          message.status === "accepted" ||
          message.status === "delivered")
      )
        deleted.add(message.parentMessageId);
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return [...deleted];
}

export async function getConversationInbox(pageToken?: string) {
  const page = await photon.projects.listSpaces({
    path: { id: photonProjectId },
    query: {
      platform: "whatsapp_business",
      messageResourceId: whatsappResourceId,
      orderBy: "last_message_created_at",
      order: "desc",
      pageSize: 20,
      pageToken,
    },
  });
  const spaces: Space[] = page.items;
  const items = await Promise.all(
    spaces
      .filter(
        (space): space is WhatsappBusinessSpace =>
          space.platform === "whatsapp_business",
      )
      .map(async (space) => {
        const conversation = await getConversation(space.id, undefined, 1);
        const last = conversation.messages.at(-1);
        return {
          id: conversation.id,
          title: conversation.title,
          handle: conversation.handle,
          matched: conversation.vendor !== null,
          needsReply: Boolean(
            last &&
            !conversation.deletedMessageIds.includes(last.id) &&
            last.sentBy.platform === "whatsapp_business" &&
            last.sentBy.id !== conversation.senderId,
          ),
          preview:
            last && conversation.deletedMessageIds.includes(last.id)
              ? "Message deleted"
              : last?.content.type === "text" ||
                  last?.content.type === "text.update"
                ? last.content.text
                : last
                  ? last.content.type === "voice"
                    ? "Voice message"
                    : last.content.type === "attachment"
                      ? "Attachment"
                      : last.content.type === "group"
                        ? "Attachments"
                        : "Conversation activity"
                  : "No messages yet.",
          updatedAt: last?.createdAt,
        };
      }),
  );
  return { items, nextPageToken: page.nextPageToken };
}

export async function matchConversationVendor(
  chatId: string,
  _previous: { error: string },
  formData: FormData,
) {
  const vendorId = formData.get("vendorId");
  if (typeof vendorId !== "string" || !(await getVendor(vendorId)))
    return { error: "Select a vendor." };
  await getConversation(chatId);
  await db
    .update(conversationRecords)
    .set({ vendorId })
    .where(eq(conversationRecords.externalConversationId, chatId));
  revalidatePath("/conversations");
  revalidatePath(`/conversations/${chatId}`);
  return { error: "" };
}

export async function replyToConversation(
  chatId: string,
  _previous: { error: string; text: string; requestId: string },
  formData: FormData,
) {
  const text =
    typeof formData.get("message") === "string"
      ? String(formData.get("message")).trim()
      : "";
  const requestId =
    typeof formData.get("requestId") === "string"
      ? String(formData.get("requestId"))
      : "";
  const failure = (error: string) => ({ error, text, requestId });
  if (!text || text.length > 4096)
    return failure("Enter a message with 1 to 4,096 characters.");
  if (!/^[0-9a-f-]{36}$/i.test(requestId))
    return failure("Reload this conversation before sending.");
  const result = await sendConversationText(chatId, text, requestId);
  if (result.error) return failure(result.error);
  revalidatePath("/conversations");
  revalidatePath(`/conversations/${chatId}`);
  return { error: "", text: "", requestId: crypto.randomUUID() };
}

export async function updateConversation(
  chatId: string,
  _previous: { error: string },
  form: FormData,
) {
  const conversation = await ensureConversation(chatId);
  const date = String(form.get("followUp") ?? "");
  if (
    date &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(new Date(`${date}T00:00:00Z`).getTime()) ||
      new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date)
  )
    return { error: "Enter a valid follow-up date." };
  await db
    .update(conversationRecords)
    .set({
      followUpAt: date
        ? sql`${date}::date::timestamp at time zone 'America/New_York'`
        : null,
    })
    .where(eq(conversationRecords.id, conversation.id));
  revalidatePath(`/conversations/${chatId}`);
  return { error: "" };
}
