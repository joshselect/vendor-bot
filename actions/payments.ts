"use server";

import { db } from "@/db/drizzle";
import {
  applications,
  bookings,
  conversations,
  events,
  messages,
  paymentClaims,
  payments,
  vendors,
} from "@/db/schema";
import { imageTypes, sendConversationText } from "@/lib/messages";
import { photon, photonProjectId } from "@/lib/photon";
import { ApiError } from "@photon-ai/api";
import { parseMoney } from "@/lib/vendor-answers";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { NeonDbError } from "@neondatabase/serverless";
import { revalidatePath } from "next/cache";

export async function getPaymentClaims(eventId?: string) {
  return db
    .select({
      claim: paymentClaims,
      booking: bookings,
      vendor: vendors,
      event: events,
      message: messages,
      conversation: conversations,
      payment: payments,
      paidCents: sql<number>`coalesce((select sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end) from payments p where p."bookingId" = ${bookings.id}), 0)::integer`,
    })
    .from(paymentClaims)
    .innerJoin(bookings, eq(paymentClaims.bookingId, bookings.id))
    .innerJoin(applications, eq(bookings.applicationId, applications.id))
    .innerJoin(vendors, eq(applications.vendorId, vendors.id))
    .innerJoin(events, eq(applications.eventId, events.id))
    .leftJoin(messages, eq(paymentClaims.messageId, messages.id))
    .leftJoin(conversations, eq(messages.conversationId, conversations.id))
    .leftJoin(payments, eq(payments.claimId, paymentClaims.id))
    .where(eventId ? eq(events.id, eventId) : undefined)
    .orderBy(desc(paymentClaims.createdAt));
}

export async function getBookingPayments(bookingId: string) {
  return db
    .select()
    .from(payments)
    .where(eq(payments.bookingId, bookingId))
    .orderBy(desc(payments.occurredAt));
}

export async function createPaymentClaim(
  chatId: string,
  externalMessageId: string,
  _previous: { error: string; claimId: string },
  form: FormData,
) {
  const bookingId = String(form.get("bookingId") ?? "");
  const amount = parseMoney(String(form.get("amount") ?? ""));
  const method = String(form.get("method") ?? "");
  if (amount === null || amount <= 0)
    return { error: "Enter the claimed payment amount.", claimId: "" };
  if (!["venmo", "cash_app", "paypal", "zelle"].includes(method))
    return { error: "Choose Venmo, Cash App, Zelle, or PayPal.", claimId: "" };
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      bookingId,
    )
  )
    return { error: "Choose a booking.", claimId: "" };
  const [proof] = await db
    .select({ message: messages, conversation: conversations })
    .from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .where(
      and(
        eq(messages.externalMessageId, externalMessageId),
        eq(conversations.externalConversationId, chatId),
      ),
    );
  if (
    !proof ||
    proof.message.direction !== "inbound" ||
    !proof.message.attachments.length ||
    !proof.conversation.vendorId
  )
    return {
      error: "Choose an incoming screenshot from a matched vendor.",
      claimId: "",
    };
  try {
    const attachment = await photon.projects.getAttachment({
      path: {
        id: photonProjectId,
        attachmentId: proof.message.attachments[0].fileId,
      },
    });
    if (!imageTypes.includes(attachment.contentType))
      return {
        error: "Choose a JPEG, PNG, WebP, or GIF screenshot.",
        claimId: "",
      };
  } catch (error) {
    if (error instanceof ApiError)
      return {
        error:
          error.status === 404 || error.status === 410
            ? "This screenshot is no longer available."
            : "Screenshot could not be loaded. Try again.",
        claimId: "",
      };
    throw error;
  }
  const [booking] = await db
    .select({ id: bookings.id })
    .from(bookings)
    .innerJoin(applications, eq(bookings.applicationId, applications.id))
    .innerJoin(events, eq(applications.eventId, events.id))
    .where(
      and(
        eq(bookings.id, bookingId),
        eq(applications.vendorId, proof.conversation.vendorId),
        ne(events.status, "draft"),
      ),
    );
  if (!booking)
    return {
      error:
        "Choose a booking for this vendor in an event that is no longer a draft.",
      claimId: "",
    };
  const [saved] = await db
    .insert(paymentClaims)
    .values({
      bookingId,
      messageId: proof.message.id,
      method: method as "venmo" | "cash_app" | "paypal" | "zelle",
      claimedAmountCents: amount,
      payerName: String(form.get("payerName") ?? "").trim() || null,
      payerHandle: String(form.get("payerHandle") ?? "").trim() || null,
    })
    .onConflictDoNothing({ target: paymentClaims.messageId })
    .returning({ id: paymentClaims.id });
  const [existing] = saved
    ? []
    : await db
        .select({ id: paymentClaims.id })
        .from(paymentClaims)
        .where(eq(paymentClaims.messageId, proof.message.id));
  revalidatePath("/payments");
  revalidatePath(`/conversations/${chatId}`);
  revalidatePath("/");
  return { error: "", claimId: saved?.id ?? existing.id };
}

export async function reviewPayment(
  claimId: string,
  _previous: { error: string },
  form: FormData,
) {
  if (!/^[0-9a-f-]{36}$/i.test(claimId))
    return { error: "Payment claim not found." };
  const [row] = await db
    .select({
      claim: paymentClaims,
      booking: bookings,
      application: applications,
      event: events,
    })
    .from(paymentClaims)
    .innerJoin(bookings, eq(paymentClaims.bookingId, bookings.id))
    .innerJoin(applications, eq(bookings.applicationId, applications.id))
    .innerJoin(events, eq(applications.eventId, events.id))
    .where(eq(paymentClaims.id, claimId));
  if (!row || row.claim.status !== "pending")
    return {
      error: "This claim has already been reviewed or no longer exists.",
    };
  const intent = String(form.get("intent") ?? "");
  const note = String(form.get("note") ?? "").trim();
  if (note.length > 4000)
    return { error: "Keep the review note under 4,000 characters." };
  if (intent === "reject") {
    if (!note) return { error: "Enter a reason for rejecting this claim." };
    const updated = await db
      .update(paymentClaims)
      .set({
        status: "rejected",
        reviewedAt: new Date(),
        reviewedBy: "SELECT team",
        reviewNote: note,
      })
      .where(
        and(eq(paymentClaims.id, claimId), eq(paymentClaims.status, "pending")),
      )
      .returning();
    if (!updated.length)
      return { error: "This claim has already been reviewed." };
  } else if (intent === "verify") {
    const amount = parseMoney(String(form.get("amount") ?? ""));
    if (amount === null || amount <= 0)
      return { error: "Enter the amount actually received." };
    const transactionId =
      String(form.get("transactionId") ?? "").trim() || null;
    const receivingAccount =
      String(form.get("receivingAccount") ?? "").trim() || null;
    if (transactionId && !receivingAccount)
      return { error: "Enter the receiving account for this transaction." };
    try {
      const [, recorded] = await db.$client.transaction((tx) => [
        tx`select id from events where id = ${row.event.id} for update`,
        tx`with eligible as (
          select c.id from payment_claims c join bookings b on b.id = c."bookingId"
          join applications a on a.id = b."applicationId" join events e on e.id = a."eventId"
          where c.id = ${claimId} and c.status = 'pending' and b.status in ('held', 'confirmed') and e.status <> 'draft'
            and (${amount} + (select coalesce(sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end), 0) from payments p where p."bookingId" = b.id) < b."feeCents"
              or e."totalSpots" >= b.spots + (select coalesce(sum(other.spots), 0) from bookings other join applications other_app on other_app.id = other."applicationId" where other_app."eventId" = e.id and other.id <> b.id and (other.status = 'confirmed' or (other.status = 'held' and (other."holdExpiresAt" is null or other."holdExpiresAt" > now())))))
        ), reviewed as (
          update payment_claims c set status = 'verified', "reviewedAt" = now(), "reviewedBy" = 'SELECT team', "reviewNote" = ${note || null}
          where c.id in (select id from eligible) returning c.id, c."bookingId", c.method
        ) insert into payments ("bookingId", "claimId", method, kind, "amountCents", "receivingAccount", "externalTransactionId", "occurredAt", "recordedBy")
          select "bookingId", id, method, 'payment', ${amount}, ${receivingAccount}, ${transactionId}, now(), 'SELECT team' from reviewed returning id`,
        tx`update bookings b set status = 'confirmed', "confirmedAt" = coalesce(b."confirmedAt", now()), "holdExpiresAt" = null
          where b.id = ${row.booking.id} and b.status = 'held' and b."feeCents" <= (
            select coalesce(sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end), 0) from payments p where p."bookingId" = b.id
          )`,
      ]);
      if (!recorded.length)
        return {
          error:
            "Payment couldn't be verified. Reload the claim and check the booking and available spots.",
        };
    } catch (error) {
      if (error instanceof NeonDbError && error.code === "23505")
        return { error: "That payment transaction has already been recorded." };
      throw error;
    }
  } else return { error: "Choose verify or reject." };
  revalidatePath("/payments");
  revalidatePath(`/payments/${claimId}`);
  revalidatePath("/follow-ups");
  revalidatePath(`/events/${row.event.id}`);
  revalidatePath(`/vendors/${row.application.vendorId}`);
  revalidatePath("/vendors");
  revalidatePath("/conversations");
  revalidatePath("/");
  const [chat] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.vendorId, row.application.vendorId))
    .orderBy(desc(conversations.lastInboundAt));
  if (chat) {
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, row.booking.id));
    const text =
      intent === "reject"
        ? `We couldn't verify your payment for ${row.event.name}: ${note}\nSend /pay to submit another screenshot.`
        : booking.status === "confirmed"
          ? `Your payment for ${row.event.name} has been verified. Your booking for ${booking.spots} ${booking.spots === 1 ? "spot" : "spots"} is confirmed.${row.event.vendorInstructions ? `\n\n${row.event.vendorInstructions}` : ""}`
          : `Your payment for ${row.event.name} has been verified. There is still a balance due; your spot remains held.`;
    const result = await sendConversationText(
      chat.externalConversationId,
      text,
      `claim:${claimId}:${intent}`,
    );
    if (result.error)
      return {
        error: `Claim ${intent === "verify" ? "verified" : "rejected"}. ${result.error}`,
      };
  }
  return { error: "" };
}

export async function recordBookingPayment(
  bookingId: string,
  _previous: { error: string },
  form: FormData,
) {
  if (!/^[0-9a-f-]{36}$/i.test(bookingId))
    return { error: "Booking not found." };
  const [row] = await db
    .select({ booking: bookings, application: applications })
    .from(bookings)
    .innerJoin(applications, eq(bookings.applicationId, applications.id))
    .where(eq(bookings.id, bookingId));
  if (!row) return { error: "Booking not found." };
  const amount = parseMoney(String(form.get("amount") ?? ""));
  const kind = String(form.get("kind") ?? "");
  const method = String(form.get("method") ?? "");
  const requestId = String(form.get("requestId") ?? "");
  if (amount === null || amount <= 0)
    return { error: "Enter a positive amount." };
  if (kind !== "payment" && kind !== "refund")
    return { error: "Choose payment or refund." };
  if (
    !["venmo", "cash_app", "paypal", "zelle", "cash", "other"].includes(method)
  )
    return { error: "Choose a payment method." };
  if (!/^[0-9a-f-]{36}$/i.test(requestId))
    return { error: "Reload the booking before recording a transaction." };
  const [, rows] = await db.$client.transaction((tx) => [
    tx`select id from events where id = ${row.application.eventId} for update`,
    tx`insert into payments (id, "bookingId", method, kind, "amountCents", "occurredAt", "recordedBy")
      select ${requestId}::uuid, b.id, ${method}::payment_method, ${kind}::payment_kind, ${amount}, now(), 'SELECT team' from bookings b where b.id = ${bookingId}
      and (${kind} = 'refund' or b.status in ('held', 'confirmed'))
      and (${kind} = 'payment' or ${amount} <= (select coalesce(sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end), 0) from payments p where p."bookingId" = b.id))
      and (${kind} = 'refund' or exists (select 1 from events e where e.id = ${row.application.eventId} and e.status <> 'draft' and e."totalSpots" >= b.spots + (
        select coalesce(sum(other.spots), 0) from bookings other join applications a on a.id = other."applicationId" where a."eventId" = e.id and other.id <> b.id and (other.status = 'confirmed' or (other.status = 'held' and (other."holdExpiresAt" is null or other."holdExpiresAt" > now())))
      )))
      on conflict (id) do nothing returning id`,
    tx`update bookings b set status = case when b."feeCents" <= (select coalesce(sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end), 0) from payments p where p."bookingId" = b.id) then 'confirmed'::booking_status else 'held'::booking_status end,
      "confirmedAt" = case when b."feeCents" <= (select coalesce(sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end), 0) from payments p where p."bookingId" = b.id) then coalesce(b."confirmedAt", now()) else null end,
      "holdExpiresAt" = null where b.id = ${bookingId} and b.status in ('held', 'confirmed') and exists (select 1 from payments p where p.id = ${requestId}::uuid)`,
  ]);
  if (!rows.length)
    return {
      error:
        "Already recorded, the booking is unavailable, or the refund exceeds the amount paid.",
    };
  revalidatePath(`/vendors/${row.application.vendorId}`);
  revalidatePath("/vendors");
  revalidatePath(`/events/${row.application.eventId}`);
  revalidatePath("/follow-ups");
  revalidatePath("/payments");
  revalidatePath("/");
  return { error: "" };
}
