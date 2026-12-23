"use server";

import { db } from "@/db/drizzle";
import {
  applications,
  bookings,
  conversations,
  events,
  vendors,
} from "@/db/schema";
import { sendConversationText } from "@/lib/messages";
import { parseMoney } from "@/lib/vendor-answers";
import { and, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function getApplications(eventId?: string) {
  return db
    .select({
      application: applications,
      vendor: vendors,
      event: events,
      booking: bookings,
      chatId: sql<
        string | null
      >`(select c."externalConversationId" from conversations c where c."vendorId" = ${vendors.id} order by c."lastInboundAt" desc nulls last limit 1)`,
      notificationError: sql<
        string | null
      >`(select m.error from messages m where m."requestKey" like 'application:' || ${applications.id}::text || ':%' and m.status in ('failed', 'unknown') order by m."createdAt" desc limit 1)`,
    })
    .from(applications)
    .innerJoin(vendors, eq(applications.vendorId, vendors.id))
    .innerJoin(events, eq(applications.eventId, events.id))
    .leftJoin(bookings, eq(bookings.applicationId, applications.id))
    .where(eventId ? eq(applications.eventId, eventId) : undefined)
    .orderBy(desc(applications.submittedAt));
}

export async function reviewApplication(
  applicationId: string,
  _previous: { error: string },
  form: FormData,
) {
  if (!/^[0-9a-f-]{36}$/i.test(applicationId))
    return { error: "Application not found." };
  const intent = String(form.get("intent") ?? "");
  if (!["approve", "review", "waitlist", "decline"].includes(intent))
    return { error: "Choose a review action." };
  const [row] = await db
    .select({ application: applications, event: events, vendor: vendors })
    .from(applications)
    .innerJoin(events, eq(applications.eventId, events.id))
    .innerJoin(vendors, eq(applications.vendorId, vendors.id))
    .where(eq(applications.id, applicationId));
  if (!row) return { error: "Application not found." };
  if (
    !["submitted", "under_review", "waitlisted"].includes(
      row.application.status,
    )
  )
    return { error: "This application can no longer be reviewed." };
  const note = String(form.get("note") ?? "").trim();
  if (note.length > 4000)
    return { error: "Keep the review note under 4,000 characters." };
  const status =
    intent === "approve"
      ? "approved"
      : intent === "review"
        ? "under_review"
        : intent === "waitlist"
          ? "waitlisted"
          : "declined";
  let bookingId: string | undefined;
  if (intent === "approve") {
    const spots = String(form.get("spots") ?? "");
    const feeCents = parseMoney(String(form.get("fee") ?? ""));
    if (!/^\d+$/.test(spots) || Number(spots) < 1 || Number(spots) > 2147483647)
      return { error: "Enter a positive whole number of spots." };
    if (feeCents === null) return { error: "Enter a fee of $0 or more." };
    const [, held] = await db.$client.transaction((tx) => [
      tx`select id from events where id = ${row.event.id} for update`,
      tx`with approved as (
        update applications a set status = 'approved', "reviewedAt" = now(), "reviewedBy" = 'SELECT team', "reviewNote" = ${note || null}
        from events e where a.id = ${applicationId} and a."eventId" = e.id
          and a.status in ('submitted', 'under_review', 'waitlisted') and e.status = 'open'
          and not exists (select 1 from bookings b where b."applicationId" = a.id)
          and e."totalSpots" >= ${Number(spots)} + (
            select coalesce(sum(b.spots), 0) from bookings b join applications other on other.id = b."applicationId"
            where other."eventId" = e.id and (b.status = 'confirmed' or (b.status = 'held' and (b."holdExpiresAt" is null or b."holdExpiresAt" > now())))
          ) returning a.id
      ) insert into bookings ("applicationId", status, spots, "feeCents", "holdExpiresAt", "confirmedAt")
      select id, case when ${feeCents} = 0 then 'confirmed'::booking_status else 'held'::booking_status end,
        ${Number(spots)}, ${feeCents}, null, case when ${feeCents} = 0 then now() else null end from approved returning id`,
    ]);
    bookingId = held[0]?.id;
    if (!bookingId)
      return {
        error:
          "The application changed, the event is closed, or there aren't enough open spots.",
      };
  } else {
    const existingBooking = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(eq(bookings.applicationId, applicationId));
    if (existingBooking.length)
      return { error: "Change this application through its booking page." };
    const reviewed = await db
      .update(applications)
      .set({
        status,
        reviewedAt: new Date(),
        reviewedBy: "SELECT team",
        reviewNote: note || null,
      })
      .where(
        and(
          eq(applications.id, applicationId),
          eq(applications.status, row.application.status),
        ),
      )
      .returning();
    if (!reviewed.length)
      return { error: "This application changed. Reload before reviewing." };
  }
  revalidatePath("/");
  revalidatePath("/events");
  revalidatePath("/applications");
  revalidatePath(`/events/${row.event.id}`);
  revalidatePath(`/events/${row.event.id}/applications`);
  revalidatePath(`/vendors/${row.vendor.id}`);
  revalidatePath("/vendors");
  revalidatePath("/follow-ups");
  revalidatePath("/conversations");
  if (intent !== "review") {
    const [chat] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.vendorId, row.vendor.id))
      .orderBy(desc(conversations.lastInboundAt));
    if (chat) {
      const feeCents =
        intent === "approve" ? parseMoney(String(form.get("fee")))! : 0;
      const text =
        intent === "approve"
          ? feeCents === 0
            ? `You're confirmed for ${row.event.name}. ${row.event.vendorInstructions ?? ""}`
            : `You've been approved for ${row.event.name}. Your booking is held until payment is verified. The fee for ${String(form.get("spots"))} ${String(form.get("spots")) === "1" ? "spot" : "spots"} is $${(feeCents / 100).toFixed(2)}. Use ${row.vendor.vendorCode} as your payment reference. Send /pay to submit your payment method, amount, and screenshot.`
          : intent === "waitlist"
            ? `Your application for ${row.event.name} is waitlisted. We'll contact you here if a spot becomes available.`
            : `Your application for ${row.event.name} was not selected. Send /apply to see other open events.`;
      const result = await sendConversationText(
        chat.externalConversationId,
        text,
        `application:${applicationId}:${status}:${bookingId ?? "review"}`,
      );
      if (result.error)
        return { error: `Application ${status}. ${result.error}` };
    }
  }
  return { error: "" };
}
