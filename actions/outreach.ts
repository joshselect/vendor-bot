"use server";

import { getEvents, getEvent } from "@/actions/events";
import { getVendor } from "@/actions/vendors";
import { db } from "@/db/drizzle";
import {
  applications,
  bookings,
  conversations,
  messages,
  vendors,
} from "@/db/schema";
import {
  getConversationTemplates,
  sendConversationTemplate,
} from "@/lib/templates";
import { templateMappings } from "@/lib/template-mappings";
import { photon, photonProjectId, whatsappResourceId } from "@/lib/photon";
import type { WhatsappBusinessUser } from "@photon-ai/api";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function getOutreachOptions(vendorIds: string[]) {
  if (
    !Array.isArray(vendorIds) ||
    !vendorIds.length ||
    vendorIds.length > 50 ||
    vendorIds.some(
      (id) =>
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          id,
        ),
    )
  )
    throw new Error("Select between 1 and 50 vendors.");
  const [events, templates, fees] = await Promise.all([
    getEvents(),
    getConversationTemplates(),
    db
      .select({
        eventId: applications.eventId,
        vendorId: applications.vendorId,
        feeCents: bookings.feeCents,
      })
      .from(bookings)
      .innerJoin(applications, eq(bookings.applicationId, applications.id))
      .where(
        and(
          inArray(applications.vendorId, vendorIds),
          or(
            eq(bookings.status, "confirmed"),
            and(
              eq(bookings.status, "held"),
              or(
                isNull(bookings.holdExpiresAt),
                gt(bookings.holdExpiresAt, sql`now()`),
              ),
            ),
          ),
        ),
      ),
  ]);
  return {
    events: events.filter((event) => event.status === "open"),
    templates: templates.filter((template) =>
      template.variables.every(
        (variable) => templateMappings[template.name]?.[variable],
      ),
    ),
    fees,
  };
}

export async function getEventOutreach(eventId: string) {
  return db
    .select({
      id: messages.id,
      vendorId: messages.vendorId,
      firstName: vendors.firstName,
      lastName: vendors.lastName,
      shopName: vendors.shopName,
      phone: conversations.phone,
      chatId: conversations.externalConversationId,
      templateName: messages.templateName,
      createdAt: messages.createdAt,
      sentAt: messages.sentAt,
      status: messages.status,
      externalMessageId: messages.externalMessageId,
      error: messages.error,
    })
    .from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .leftJoin(vendors, eq(messages.vendorId, vendors.id))
    .where(eq(messages.eventId, eventId))
    .orderBy(desc(messages.createdAt), desc(messages.id));
}

export async function sendOutreach(
  vendorId: string,
  eventId: string,
  templateId: string,
  inputValues: Record<string, string>,
) {
  const [vendor, event, templates] = await Promise.all([
    getVendor(vendorId),
    getEvent(eventId),
    getConversationTemplates(),
  ]);
  if (!vendor) return { error: "Vendor no longer exists." };
  if (!event || event.status !== "open")
    return { error: "Choose an open event." };
  const template = templates.find((template) => template.id === templateId);
  if (
    !template ||
    !template.variables.every(
      (variable) => templateMappings[template.name]?.[variable],
    )
  )
    return { error: "This template is no longer available for outreach." };
  const values: Record<string, string> = {};
  for (const variable of template.variables) {
    const value = inputValues?.[variable];
    if (
      typeof value !== "string" ||
      !value.trim() ||
      value.trim().length > 1024
    )
      return { error: "Fill every message field with 1 to 1,024 characters." };
    values[variable] = value.trim();
  }
  if (!vendor.phone || !/^\+[1-9]\d{6,14}$/.test(vendor.phone))
    return {
      error: "Add a phone number with its country code to this vendor.",
    };
  const [local] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.vendorId, vendor.id))
    .orderBy(desc(conversations.lastInboundAt))
    .limit(1);
  if (local?.blockedAt) return { error: "This conversation is blocked." };
  let chatId = local?.externalConversationId;
  if (!chatId) {
    let sender: WhatsappBusinessUser | undefined;
    let pageToken: string | undefined;
    do {
      const page = await photon.projects.listUsers({
        path: { id: photonProjectId },
        query: { platform: "whatsapp_business", pageSize: 100, pageToken },
      });
      sender = page.items.find(
        (user): user is WhatsappBusinessUser =>
          user.platform === "whatsapp_business" &&
          user.details.resourceId === whatsappResourceId,
      );
      pageToken = page.nextPageToken;
    } while (!sender && pageToken);
    if (!sender) return { error: "The WhatsApp sending line is unavailable." };
    const peer = await photon.projects.createOrGetUser({
      path: { id: photonProjectId },
      body: { platform: "whatsapp_business", handle: vendor.phone },
    });
    if (peer.platform !== "whatsapp_business")
      return { error: "Photon returned an unexpected contact platform." };
    const space = await photon.projects.createOrGetSpace({
      path: { id: photonProjectId },
      headers: { "idempotency-key": `outreach-space:${sender.id}:${peer.id}` },
      body: {
        platform: "whatsapp_business",
        participantIds: [sender.id, peer.id],
      },
    });
    if (space.platform !== "whatsapp_business")
      return { error: "Photon returned an unexpected conversation platform." };
    chatId = space.id;
  }
  const result = await sendConversationTemplate(
    chatId,
    template,
    values,
    `outreach:${eventId}:${vendor.phone}`,
    { eventId: event.id, vendorId: vendor.id },
  );
  revalidatePath("/conversations");
  revalidatePath(`/conversations/${chatId}`);
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/follow-ups");
  return { ...result, chatId };
}
