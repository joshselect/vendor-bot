import { Webhook } from "standardwebhooks";
import { db } from "@/db/drizzle";
import { messages, webhookEvents } from "@/db/schema";
import { ensureConversation, storeMessage } from "@/lib/messages";
import { processRegistrationMessage } from "@/lib/registration";
import { photon, photonProjectId, whatsappResourceId } from "@/lib/photon";
import type { Message } from "@photon-ai/api";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function POST(request: Request) {
  const secret = process.env.PHOTON_WEBHOOK_SECRET;
  if (!secret)
    return new Response("Webhook is not configured.", { status: 503 });
  let event: unknown;
  try {
    event = new Webhook(secret).verify(await request.text(), {
      "webhook-id": request.headers.get("webhook-id") ?? "",
      "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
      "webhook-signature": request.headers.get("webhook-signature") ?? "",
    });
  } catch {
    return new Response("Invalid webhook signature.", { status: 400 });
  }
  if (
    !event ||
    typeof event !== "object" ||
    !("id" in event) ||
    typeof event.id !== "string" ||
    !("type" in event) ||
    typeof event.type !== "string" ||
    !("data" in event) ||
    !event.data ||
    typeof event.data !== "object"
  )
    return new Response("Invalid webhook event.", { status: 400 });
  const data = event.data;
  if (!("projectId" in data) || data.projectId !== photonProjectId)
    return new Response("Wrong project.", { status: 400 });
  if (
    ![
      "message.received",
      "message.dispatched",
      "message.accepted",
      "message.delivered",
      "message.failed",
    ].includes(event.type)
  )
    return new Response(null, { status: 204 });
  if (
    !("object" in data) ||
    !data.object ||
    typeof data.object !== "object" ||
    !("id" in data.object) ||
    typeof data.object.id !== "string" ||
    !/^pho_msg_[0-9a-hjkmnp-tv-z]{26}$/.test(data.object.id)
  )
    return new Response("Invalid message event.", { status: 400 });
  const [prior] = await db
    .select()
    .from(webhookEvents)
    .where(eq(webhookEvents.id, event.id));
  if (prior?.processedAt) return new Response(null, { status: 204 });
  const message: Message | undefined = await photon.projects.getMessage({
    path: { id: photonProjectId, messageId: data.object.id },
  });
  if (
    !message ||
    message.platform !== "whatsapp_business" ||
    message.space.platform !== "whatsapp_business"
  )
    return new Response(null, { status: 204 });
  const agent =
    message.status === "received" ? message.receivedBy : message.sentBy;
  if (
    !agent ||
    agent.platform !== "whatsapp_business" ||
    agent.details.resourceId !== whatsappResourceId
  )
    return new Response(null, { status: 204 });
  const conversation = await ensureConversation(message.space.id);
  await storeMessage(message, conversation.id);
  await db
    .insert(webhookEvents)
    .values({ id: event.id, messageId: message.id, type: event.type })
    .onConflictDoNothing();
  if (event.type === "message.received" && message.status === "received") {
    const [incoming] = await db
      .select()
      .from(messages)
      .where(eq(messages.externalMessageId, message.id));
    if (incoming.body || incoming.attachments.length)
      await processRegistrationMessage(incoming.id);
  }
  await db
    .update(webhookEvents)
    .set({ processedAt: new Date() })
    .where(eq(webhookEvents.id, event.id));
  revalidatePath("/conversations");
  revalidatePath("/follow-ups");
  revalidatePath(`/conversations/${message.space.id}`);
  revalidatePath("/events/[eventId]", "page");
  revalidatePath("/payments");
  revalidatePath("/vendors");
  revalidatePath("/");
  return new Response(null, { status: 204 });
}
