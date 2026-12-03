import { getPaymentClaims } from "@/actions/payments";
import { getEvents } from "@/actions/events";
import { PaymentReview } from "@/components/payment-review";
import { EventFilter } from "@/components/event-filter";
import { H2 } from "@/components/typography";

export const instant = false;

export default async function Payments({
  searchParams,
}: PageProps<"/payments">) {
  const query = await searchParams;
  const eventId =
    typeof query.event === "string" && /^[0-9a-f-]{36}$/i.test(query.event)
      ? query.event
      : undefined;
  const [rows, events] = await Promise.all([
    getPaymentClaims(eventId),
    getEvents(),
  ]);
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
