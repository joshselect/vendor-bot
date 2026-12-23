"use server";

import { db } from "@/db/drizzle";
import {
  applications,
  bookings,
  conversations,
  events,
  messages,
  vendors,
} from "@/db/schema";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";

export async function getFollowUpQueue() {
  const paid = sql<number>`coalesce((select sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end) from payments p where p."bookingId" = ${bookings.id}), 0)::integer`;
  const [scheduled, balances, unanswered] = await Promise.all([
    db
      .select({
        chatId: conversations.externalConversationId,
        phone: conversations.phone,
        displayName: conversations.displayName,
        vendorId: vendors.id,
        firstName: vendors.firstName,
        lastName: vendors.lastName,
        shopName: vendors.shopName,
        followUpAt: conversations.followUpAt,
        date: sql<string>`to_char(${conversations.followUpAt} at time zone 'America/New_York', 'YYYY-MM-DD')`,
      })
      .from(conversations)
      .leftJoin(vendors, eq(conversations.vendorId, vendors.id))
      .where(
        and(
          isNotNull(conversations.followUpAt),
          isNull(conversations.blockedAt),
        ),
      )
      .orderBy(asc(conversations.followUpAt), conversations.id),
    db
      .select({
        vendorId: vendors.id,
        firstName: vendors.firstName,
        lastName: vendors.lastName,
        shopName: vendors.shopName,
        eventId: events.id,
        eventName: events.name,
        timezone: events.timezone,
        deadline: events.paymentDeadline,
        balanceCents: sql<number>`${bookings.feeCents} - ${paid}`,
        chatId: sql<
          string | null
        >`(select c."externalConversationId" from conversations c where c."vendorId" = ${vendors.id} and c."blockedAt" is null order by c."lastInboundAt" desc nulls last limit 1)`,
      })
      .from(bookings)
      .innerJoin(applications, eq(bookings.applicationId, applications.id))
      .innerJoin(vendors, eq(applications.vendorId, vendors.id))
      .innerJoin(events, eq(applications.eventId, events.id))
      .where(
        and(
          inArray(events.status, ["open", "closed", "completed"]),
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
          lt(paid, bookings.feeCents),
        ),
      )
      .orderBy(asc(events.paymentDeadline), vendors.shopName, vendors.lastName),
    db
      .selectDistinctOn([messages.conversationId, messages.eventId], {
        id: messages.id,
        chatId: conversations.externalConversationId,
        phone: conversations.phone,
        firstName: vendors.firstName,
        lastName: vendors.lastName,
        shopName: vendors.shopName,
        eventId: events.id,
        eventName: events.name,
        timezone: events.timezone,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .innerJoin(events, eq(messages.eventId, events.id))
      .leftJoin(vendors, eq(messages.vendorId, vendors.id))
      .where(
        and(
          eq(messages.direction, "outbound"),
          isNotNull(messages.externalMessageId),
          inArray(messages.status, ["queued", "sent", "delivered", "read"]),
          inArray(events.status, ["open", "closed"]),
          isNull(conversations.blockedAt),
          or(
            isNull(conversations.lastInboundAt),
            lte(conversations.lastInboundAt, messages.createdAt),
          ),
        ),
      )
      .orderBy(
        messages.conversationId,
        messages.eventId,
        desc(messages.createdAt),
      ),
  ]);
  return {
    today: new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date()),
    scheduled,
    balances,
    unanswered: unanswered.toSorted(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    ),
  };
}
