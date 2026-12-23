import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/db/drizzle";
import { conversations, messages } from "@/db/schema";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { processRegistrationMessage } from "@/lib/registration";

export async function POST(request: Request) {
  const secret = process.env.SPECTRUM_SIGNING_SECRET;
  if (!secret)
    return new Response("Webhook is not configured.", { status: 503 });
  const timestamp = request.headers.get("x-spectrum-timestamp") ?? "";
  const signature = request.headers.get("x-spectrum-signature") ?? "";
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!timestamp || !Number.isFinite(age) || age > 300)
    return new Response("Invalid webhook timestamp.", { status: 401 });
  const body = await request.text();
  const expected =
    "v0=" +
    createHmac("sha256", secret)
      .update(`v0:${timestamp}:${body}`)
      .digest("hex");
  const receivedSignature = Buffer.from(signature);
  const expectedSignature = Buffer.from(expected);
  if (
    receivedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(receivedSignature, expectedSignature)
  )
    return new Response("Invalid webhook signature.", { status: 401 });
  let payload: {
    event?: string;
    message?: {
      id?: string;
      platform?: string;
      direction?: string;
      timestamp?: string;
      sender?: { id?: string };
      content?: {
        type?: string;
        raw?: {
          whatsapp_type?: string;
          text?: string;
          type?: string;
          reply?: { title?: string };
        };
      };
    };
  } | null;
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response("Invalid webhook JSON.", { status: 400 });
  }
  const message = payload?.message;
  if (
    payload?.event !== "messages" ||
    message?.platform !== "whatsapp_business" ||
    message.direction !== "inbound"
  )
    return new Response(null, { status: 204 });
  const content = message.content;
  const raw = content?.raw;
  if (
    content?.type !== "custom" ||
    !raw ||
    !["button", "interactive"].includes(raw.whatsapp_type ?? "")
  )
    return new Response(null, { status: 204 });
  const text = raw.whatsapp_type === "button" ? raw.text : raw.reply?.title;
  const sender = message.sender?.id;
  const createdAt = new Date(message.timestamp ?? "");
  if (
    typeof message.id !== "string" ||
    !message.id.startsWith("wamid.") ||
    typeof sender !== "string" ||
    !/^\+?\d{7,15}$/.test(sender) ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 4096 ||
    Number.isNaN(createdAt.getTime())
  )
    return new Response("Invalid button reply.", { status: 400 });
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.phone, `+${sender.replace(/^\+/, "")}`));
  if (!conversation)
    return new Response("Conversation not found.", { status: 503 });
  await db.batch([
    db
      .insert(messages)
      .values({
        conversationId: conversation.id,
        externalMessageId: message.id,
        direction: "inbound",
        body: text,
        status: "received",
        createdAt,
      })
      .onConflictDoNothing({ target: messages.externalMessageId }),
    db
      .update(conversations)
      .set({ lastInboundAt: createdAt })
      .where(
        and(
          eq(conversations.id, conversation.id),
          or(
            isNull(conversations.lastInboundAt),
            lt(conversations.lastInboundAt, createdAt),
          ),
        ),
      ),
  ]);
  const [incoming] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(eq(messages.externalMessageId, message.id));
  await processRegistrationMessage(incoming.id);
  revalidatePath("/conversations");
  revalidatePath("/follow-ups");
  revalidatePath(`/conversations/${conversation.externalConversationId}`);
  return new Response(null, { status: 204 });
}
