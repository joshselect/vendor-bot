import "server-only";

import { db } from "@/db/drizzle";
import { conversations, messages, vendors } from "@/db/schema";
import { photon, photonProjectId, whatsappResourceId } from "@/lib/photon";
import { ApiError, PhotonError } from "@photon-ai/api";
import type {
  Message,
  Space,
  User,
  WhatsappBusinessMessage,
} from "@photon-ai/api";
import {
  and,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { cache } from "react";

export const imageTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

export const ensureConversation = cache(async (chatId: string) => {
  if (!/^pho_spc_[0-9a-hjkmnp-tv-z]{26}$/.test(chatId))
    throw new Error("Invalid conversation ID.");
  const space: Space | undefined = await photon.projects.getSpace({
    path: { id: photonProjectId, spaceId: chatId },
  });
  if (
    !space ||
    space.platform !== "whatsapp_business" ||
    space.participantIds.length !== 2
  )
    throw new Error("Conversation not found.");
  const users: (User | undefined)[] = await Promise.all(
    space.participantIds.map((userId) =>
      photon.projects.getUser({ path: { id: photonProjectId, userId } }),
    ),
  );
  const sender = users.find(
    (user) =>
      user?.platform === "whatsapp_business" &&
      user.details.resourceId === whatsappResourceId,
  );
  if (!sender || sender.platform !== "whatsapp_business")
    throw new Error("Sending account not found in this conversation.");
  const peer = users.find(
    (user) => user?.platform === "whatsapp_business" && user.id !== sender.id,
  );
  if (!peer || peer.platform !== "whatsapp_business")
    throw new Error("Contact not found in this conversation.");
  const [existing] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.externalConversationId, chatId));
  let vendorId = existing?.vendorId;
  if (!vendorId) {
    const matching = await db
      .select({ id: vendors.id })
      .from(vendors)
      .where(
        inArray(sql`regexp_replace(${vendors.phone}, '\D', '', 'g')`, [
          peer.handle.replace(/\D/g, ""),
          peer.handle.replace(/^\+1/, ""),
        ]),
      )
      .limit(2);
    vendorId = matching.length === 1 ? matching[0].id : null;
  }
  const displayName =
    typeof peer.metadata?.displayName === "string"
      ? peer.metadata.displayName
      : peer.handle;
  const [conversation] = await db
    .insert(conversations)
    .values({
      externalConversationId: chatId,
      externalContactId: peer.id,
      senderId: sender.id,
      phone: peer.handle,
      displayName,
      vendorId,
    })
    .onConflictDoUpdate({
      target: conversations.externalConversationId,
      set: {
        externalContactId: peer.id,
        senderId: sender.id,
        phone: peer.handle,
        displayName,
        vendorId: sql`coalesce(${conversations.vendorId}, ${vendorId ?? null}::uuid)`,
      },
    })
    .returning();
  return { ...conversation, senderPhone: sender.handle };
});

export async function storeMessage(
  message: WhatsappBusinessMessage,
  conversationId: string,
) {
  const parts =
    message.content.type === "group"
      ? message.content.parts
      : [message.content];
  const body =
    parts
      .filter((part) => part.type === "text" || part.type === "text.update")
      .map((part) => part.text)
      .join("\n") || null;
  const attachments = parts
    .filter((part) => part.type === "attachment" || part.type === "voice")
    .map((part) => ({ fileId: part.attachmentId }));
  const direction = message.status === "received" ? "inbound" : "outbound";
  const status =
    message.status === "accepted"
      ? "sent"
      : message.status === "dispatched"
        ? "queued"
        : message.status;
  const data = {
    conversationId,
    externalMessageId: message.id,
    direction,
    body,
    attachments,
    status,
    externalUpdatedAt: new Date(message.updatedAt),
    createdAt: new Date(message.createdAt),
    sentAt: direction === "outbound" ? new Date(message.createdAt) : null,
  } as const;
  const write = db
    .insert(messages)
    .values(data)
    .onConflictDoUpdate({
      target: messages.externalMessageId,
      set: {
        body,
        attachments,
        status: sql`case when ${messages.status} = 'read' and ${status} in ('sent', 'delivered', 'queued') then 'read'::message_status else ${status}::message_status end`,
        externalUpdatedAt: data.externalUpdatedAt,
        error:
          status === "sent" || status === "delivered" ? null : messages.error,
      },
      setWhere: or(
        isNull(messages.externalUpdatedAt),
        lte(messages.externalUpdatedAt, data.externalUpdatedAt),
      ),
    });
  await db.batch([
    db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${message.id}, 0))`,
    ),
    write,
  ]);
  if (direction === "inbound" && (body || attachments.length))
    await db
      .update(conversations)
      .set({
        lastInboundAt: data.createdAt,
      })
      .where(
        and(
          eq(conversations.id, conversationId),
          or(
            isNull(conversations.lastInboundAt),
            lt(conversations.lastInboundAt, data.createdAt),
          ),
        ),
      );
  if (message.content.type === "message.read" && message.parentMessageId)
    await db
      .update(messages)
      .set({ status: "read" })
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messages.externalMessageId, message.parentMessageId),
        ),
      );
  return data;
}

export async function sendConversationText(
  chatId: string,
  body: string,
  requestKey: string,
  sentBy = "SELECT",
  outreach?: { eventId: string; vendorId: string },
) {
  if (!body.trim() || body.length > 4096)
    return { error: "Message must contain 1 to 4,096 characters." };
  const conversation = await ensureConversation(chatId);
  await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      requestKey,
      eventId: outreach?.eventId,
      vendorId: outreach?.vendorId,
      direction: "outbound",
      body,
      sentBy,
      status: "queued",
    })
    .onConflictDoNothing({ target: messages.requestKey });
  const [queued] = await db
    .select()
    .from(messages)
    .where(eq(messages.requestKey, requestKey));
  if (queued.conversationId !== conversation.id || queued.body !== body)
    return {
      error:
        "This send attempt contains a different message. Reload before sending.",
    };
  if (
    queued.externalMessageId &&
    (queued.status === "sent" ||
      queued.status === "delivered" ||
      queued.status === "read")
  )
    return { error: "" };
  const incoming = await photon.projects.listMessages({
    path: { id: photonProjectId },
    query: {
      platform: "whatsapp_business",
      resourceId: whatsappResourceId,
      spaceId: chatId,
      direction: "received",
      pageSize: 1,
      order: "desc",
      excludeContentTypes:
        "message.read,message.delete,space.typing.update,reaction,space.profile.share",
    },
  });
  const last: Message | undefined = incoming.items[0];
  const [current] = await db
    .select({
      blockedAt: conversations.blockedAt,
      lastInboundAt: conversations.lastInboundAt,
    })
    .from(conversations)
    .where(eq(conversations.id, conversation.id));
  const lastInboundAt = Math.max(
    current.lastInboundAt?.getTime() ?? 0,
    last?.platform === "whatsapp_business"
      ? new Date(last.createdAt).getTime()
      : 0,
  );
  if (current.blockedAt || Date.now() - lastInboundAt >= 24 * 60 * 60 * 1000) {
    const error = current.blockedAt
      ? "This conversation is blocked."
      : "The 24-hour reply window has closed. Send an approved template or wait for a new message.";
    await db
      .update(messages)
      .set({ status: "failed", error })
      .where(eq(messages.id, queued.id));
    return { error, retryable: false };
  }
  if (last?.platform === "whatsapp_business")
    await storeMessage(last, conversation.id);
  try {
    const message: Message = await photon.projects.sendMessage({
      path: { id: photonProjectId },
      headers: { "idempotency-key": requestKey },
      body: {
        senderId: conversation.senderId,
        spaceId: chatId,
        content: { type: "text", format: "plain", text: body },
      },
    });
    if (message.platform !== "whatsapp_business")
      throw new Error("Photon returned an unexpected message platform.");
    const status =
      message.status === "failed"
        ? "failed"
        : message.status === "accepted"
          ? "sent"
          : message.status === "delivered"
            ? "delivered"
            : "queued";
    // The dispatch webhook can arrive before sendMessage returns.
    const observed = db.$with("observed").as(
      db
        .delete(messages)
        .where(
          and(
            eq(messages.externalMessageId, message.id),
            ne(messages.id, queued.id),
            isNull(messages.requestKey),
            eq(messages.direction, "outbound"),
          ),
        )
        .returning({
          status: messages.status,
          externalUpdatedAt: messages.externalUpdatedAt,
        }),
    );
    const updatedAt = new Date(message.updatedAt);
    const observedStatus = db
      .select({ status: observed.status })
      .from(observed)
      .where(
        or(
          eq(observed.status, "read"),
          gt(observed.externalUpdatedAt, updatedAt),
        ),
      )
      .limit(1);
    const observedUpdatedAt = db
      .select({ updatedAt: observed.externalUpdatedAt })
      .from(observed)
      .limit(1);
    await db.batch([
      db.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${message.id}, 0))`,
      ),
      db
        .with(observed)
        .update(messages)
        .set({
          externalMessageId: message.id,
          status: sql`coalesce((${observedStatus}), ${status}::message_status)`,
          externalUpdatedAt: sql`greatest(${message.updatedAt}::timestamptz, (${observedUpdatedAt}))`,
          createdAt: new Date(message.createdAt),
          sentAt: new Date(message.createdAt),
          error: null,
        })
        .where(eq(messages.id, queued.id)),
    ]);
    return {
      error:
        message.status === "failed" ? "The message could not be sent." : "",
    };
  } catch (error) {
    if (!(error instanceof ApiError) && !(error instanceof PhotonError))
      throw error;
    const detail =
      error instanceof ApiError
        ? error.status === 429
          ? "Send limit reached. Try again later."
          : "Message couldn't be sent."
        : "Sending wasn't confirmed. Check the conversation before sending again.";
    await db
      .update(messages)
      .set({
        status: error instanceof ApiError ? "failed" : "unknown",
        error: detail,
      })
      .where(eq(messages.id, queued.id));
    return {
      error: detail,
      retryable:
        error instanceof ApiError
          ? error.status === 429 || error.status >= 500
          : true,
    };
  }
}
