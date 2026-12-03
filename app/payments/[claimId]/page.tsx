import { getPaymentClaims } from "@/actions/payments";
import { PaymentReview } from "@/components/payment-review";
import { EventFilter } from "@/components/event-filter";
import { getEvents } from "@/actions/events";
import { H2 } from "@/components/typography";
import { notFound } from "next/navigation";

export const instant = false;

export default async function Claim({
  params,
  searchParams,
}: PageProps<"/payments/[claimId]">) {
  const { claimId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(claimId)) notFound();
  const query = await searchParams;
  const eventId =
    typeof query.event === "string" && /^[0-9a-f-]{36}$/i.test(query.event)
      ? query.event
      : undefined;
  const [rows, events] = await Promise.all([
    getPaymentClaims(eventId),
    getEvents(),
  ]);
  if (!rows.some((row) => row.claim.id === claimId)) notFound();
  return (
    <div className="-m-8 flex h-dvh min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b px-8 py-6">
        <H2>
          Payments to verify{" "}
          {rows.filter((row) => row.claim.status === "pending").length}
        </H2>
        <EventFilter events={events} eventId={eventId} basePath="/payments" />
      </header>
      <PaymentReview rows={rows} eventId={eventId} />
    </div>
  );
}
