"use server";

import { photon, photonProjectId, whatsappResourceId } from "@/lib/photon";
import { getVendor, getVendors } from "@/actions/vendors";
import { db } from "@/db/drizzle";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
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
import {
  conversations as conversationRecords,
  messages as messageRecords,
} from "@/db/schema";
import type { ConversationMessage, ReplyState } from "@/lib/conversation";

export async function getConversation(chatId: string) {
  if (!/^pho_spc_[0-9a-hjkmnp-tv-z]{26}$/.test(chatId)) notFound();
  const local = await ensureConversation(chatId);
  const vendors = await getVendors();
  const vendor = vendors.find((vendor) => vendor.id === local.vendorId) ?? null;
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
    followUpAt: local.followUpAt,
  };
}

export async function getConversationMessages(
  chatId: string,
  pageToken?: string,
) {
  const local = await ensureConversation(chatId);
  const [page, deletions] = await Promise.all([
    photon.projects.listMessages({
      path: { id: photonProjectId },
      query: {
        platform: "whatsapp_business",
        resourceId: whatsappResourceId,
        excludeContentTypes:
          "message.delete,message.read,space.typing.update,space.participants.update,space.profile.share,reaction,poll.update,poll.vote",
        spaceId: chatId,
        order: "desc",
        pageSize: 50,
        pageToken,
      },
    }),
    pageToken
      ? Promise.resolve<string[]>([])
      : getConversationDeletions(chatId),
  ]);
  const messages = page.items.filter(
    (message): message is WhatsappBusinessMessage =>
      message.platform === "whatsapp_business",
  );
  await Promise.all(messages.map((message) => storeMessage(message, local.id)));
  const oldest = messages.at(-1)?.createdAt;
  const saved = await db
    .select()
    .from(messageRecords)
    .where(
      and(
        eq(messageRecords.conversationId, local.id),
        or(
          inArray(
            messageRecords.externalMessageId,
            messages.map((message) => message.id),
          ),
          and(
            isNotNull(messageRecords.requestKey),
            oldest
              ? gte(messageRecords.createdAt, new Date(oldest))
              : undefined,
            pageToken && messages[0]
              ? lte(messageRecords.createdAt, new Date(messages[0].createdAt))
              : undefined,
          ),
        ),
      ),
    )
    .orderBy(asc(messageRecords.createdAt), asc(messageRecords.id));
  const remote = new Map(messages.map((message) => [message.id, message]));
  const timeline: ConversationMessage[] = saved.map((message) => {
    const observed = message.externalMessageId
      ? remote.get(message.externalMessageId)
      : undefined;
    return {
      id: message.id,
      externalId: message.externalMessageId,
      requestKey: message.requestKey,
      direction: message.direction,
      content: observed?.content ?? {
        type: "text",
        format: "plain",
        text: message.body ?? "",
      },
      status: message.status,
      error: message.error,
      createdAt: message.createdAt.toISOString(),
    };
  });
  return {
    deletedMessageIds: deletions,
    remoteMessageIds: messages.map((message) => message.id),
    messages: timeline,
    nextPageToken: page.nextPageToken,
  };
}

export async function getConversationDeletions(chatId: string) {
  await ensureConversation(chatId);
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
  const [page, vendors] = await Promise.all([
    photon.projects.listSpaces({
      path: { id: photonProjectId },
      query: {
        platform: "whatsapp_business",
        messageResourceId: whatsappResourceId,
        orderBy: "last_message_created_at",
        order: "desc",
        pageSize: 20,
        pageToken,
      },
    }),
    getVendors(),
  ]);
  const spaces: Space[] = page.items;
  const items = await Promise.all(
    spaces
      .filter(
        (space): space is WhatsappBusinessSpace =>
          space.platform === "whatsapp_business",
      )
      .map(async (space) => {
        const [existing] = await db
          .select()
          .from(conversationRecords)
          .where(eq(conversationRecords.externalConversationId, space.id));
        const conversation = existing ?? (await ensureConversation(space.id));
        const vendor = vendors.find(
          (vendor) => vendor.id === conversation.vendorId,
        );
        const page = await photon.projects.listMessages({
          path: { id: photonProjectId },
          query: {
            platform: "whatsapp_business",
            resourceId: whatsappResourceId,
            spaceId: space.id,
            pageSize: 1,
            order: "desc",
            excludeContentTypes:
              "message.read,space.typing.update,space.participants.update,space.profile.share,reaction,poll.update,poll.vote",
          },
        });
        const last = page.items.find(
          (message): message is WhatsappBusinessMessage =>
            message.platform === "whatsapp_business",
        );
        if (last) await storeMessage(last, conversation.id);
        const [outgoing] = await db
          .select()
          .from(messageRecords)
          .where(
            and(
              eq(messageRecords.conversationId, conversation.id),
              eq(messageRecords.direction, "outbound"),
              inArray(messageRecords.status, ["sent", "delivered", "read"]),
            ),
          )
          .orderBy(desc(messageRecords.createdAt))
          .limit(1);
        const localLast =
          outgoing &&
          (!last ||
            outgoing.createdAt.getTime() >= new Date(last.createdAt).getTime());
        const deleted =
          last?.content.type === "message.delete" &&
          (last.status === "received" ||
            last.status === "accepted" ||
            last.status === "delivered");
        return {
          id: space.id,
          title: vendor
            ? vendor.shopName || `${vendor.firstName} ${vendor.lastName}`
            : conversation.displayName || conversation.phone,
          handle: conversation.phone,
          matched: Boolean(vendor),
          needsReply: Boolean(
            !localLast &&
            last &&
            !deleted &&
            last.sentBy.platform === "whatsapp_business" &&
            last.sentBy.id !== conversation.senderId,
          ),
          preview: localLast
            ? outgoing.body || "Message"
            : deleted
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
          updatedAt: localLast
            ? outgoing.createdAt.toISOString()
            : last?.createdAt,
        };
      }),
  );
  items.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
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
  await ensureConversation(chatId);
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
  _previous: ReplyState,
  formData: FormData,
): Promise<ReplyState> {
  const text =
    typeof formData.get("message") === "string"
      ? String(formData.get("message")).trim()
      : "";
  const requestId =
    typeof formData.get("requestId") === "string"
      ? String(formData.get("requestId"))
      : "";
  const failure = (error: string): ReplyState => ({
    error,
    text,
    requestId,
    message: null,
  });
  if (!text || text.length > 4096)
    return failure("Enter a message with 1 to 4,096 characters.");
  if (!/^[0-9a-f-]{36}$/i.test(requestId))
    return failure("Reload this conversation before sending.");
  const result = await sendConversationText(chatId, text, requestId);
  const conversation = await ensureConversation(chatId);
  const [saved] = await db
    .select()
    .from(messageRecords)
    .where(
      and(
        eq(messageRecords.requestKey, requestId),
        eq(messageRecords.conversationId, conversation.id),
      ),
    );
  return {
    error: result.error,
    text: result.error ? text : "",
    requestId: result.error ? requestId : crypto.randomUUID(),
    message: saved
      ? {
          id: saved.id,
          externalId: saved.externalMessageId,
          requestKey: saved.requestKey,
          direction: saved.direction,
          content: { type: "text", format: "plain", text: saved.body ?? "" },
          status: saved.status,
          error: saved.error,
          createdAt: saved.createdAt.toISOString(),
        }
      : null,
  };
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
