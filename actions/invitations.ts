"use server";

import { db } from "@/db/drizzle";
import { applications, vendors } from "@/db/schema";
import { getEvent } from "@/actions/events";
import { sendConversationText } from "@/lib/messages";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function getInviteVendors(eventId: string) {
  return db
    .select({
      vendor: vendors,
      applicationStatus: applications.status,
      chatId: sql<
        string | null
      >`(select c."externalConversationId" from conversations c where c."vendorId" = ${vendors.id} and c."blockedAt" is null order by c."lastInboundAt" desc nulls last limit 1)`,
      canReply: sql<boolean>`exists(select 1 from conversations c where c."vendorId" = ${vendors.id} and c."blockedAt" is null and c."lastInboundAt" > now() - interval '24 hours')`,
    })
    .from(vendors)
    .leftJoin(
      applications,
      and(
        eq(applications.vendorId, vendors.id),
        eq(applications.eventId, eventId),
      ),
    )
    .orderBy(vendors.shopName, vendors.lastName);
}

export async function inviteVendors(
  eventId: string,
  _previous: { error: string; results: { vendorId: string; error: string }[] },
  form: FormData,
) {
  const event = await getEvent(eventId);
  if (!event || event.status !== "open")
    return { error: "Open the event before inviting vendors.", results: [] };
  const body = String(form.get("message") ?? "").trim();
  const requestId = String(form.get("requestId") ?? "");
  const selected = [
    ...new Set(
      form
        .getAll("vendorId")
        .filter((value): value is string => typeof value === "string"),
    ),
  ];
  if (!body || body.length > 4096)
    return {
      error: "Enter an invitation with 1 to 4,096 characters.",
      results: [],
    };
  if (!selected.length || selected.length > 50)
    return {
      error: "Select between 1 and 50 vendors.",
      results: [],
    };
  if (!/^[0-9a-f-]{36}$/i.test(requestId))
    return { error: "Reload the invitation before sending.", results: [] };
  const available = await getInviteVendors(eventId);
  const recipients = selected.map((id) =>
    available.find((row) => row.vendor.id === id),
  );
  if (
    recipients.some(
      (row) =>
        !row ||
        !row.chatId ||
        !row.canReply ||
        (row.applicationStatus &&
          row.applicationStatus !== "withdrawn" &&
          row.applicationStatus !== "declined"),
    )
  )
    return {
      error:
        "A selected vendor already applied or can't receive a reply. Reload the recipient list.",
      results: [],
    };
  const results: { vendorId: string; error: string }[] = [];
  for (const row of recipients) {
    const result = await sendConversationText(
      row!.chatId!,
      body,
      `invite:${eventId}:${row!.vendor.id}:${requestId}`,
      "SELECT",
      { eventId, vendorId: row!.vendor.id },
    );
    results.push({ vendorId: row!.vendor.id, error: result.error });
  }
  revalidatePath("/conversations");
  revalidatePath(`/events/${eventId}/invite`);
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/follow-ups");
  return { error: "", results };
}
