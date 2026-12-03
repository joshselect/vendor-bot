"use server";

import { db } from "@/db/drizzle";

export async function getOverview() {
  const [row] = await db.$client`select
    (select count(*)::integer from applications where status in ('submitted', 'under_review')) as applications,
    (select count(*)::integer from payment_claims where status = 'pending') as payments,
    (select count(*)::integer from conversations c where c."lastInboundAt" is not null and c."lastInboundAt" > coalesce((select max(m."createdAt") from messages m where m."conversationId" = c.id and m.direction = 'outbound' and m."externalMessageId" is not null and m.status in ('queued', 'sent', 'delivered', 'read')), '-infinity'::timestamptz)) as conversations`;
  return {
    applications: Number(row.applications),
    payments: Number(row.payments),
    conversations: Number(row.conversations),
  };
}
