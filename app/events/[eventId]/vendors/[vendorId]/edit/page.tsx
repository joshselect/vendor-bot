import { getEvent, getEventRoster } from "@/actions/events";
import { EventVendorForm } from "@/components/event-vendor-form";
import { H2, Muted } from "@/components/typography";
import { notFound } from "next/navigation";
import { getBookingPayments } from "@/actions/payments";
import { BookingPayments } from "@/components/booking-payments";

export const instant = false;

export default async function EditBooking({
  params,
}: PageProps<"/events/[eventId]/vendors/[vendorId]/edit">) {
  const { eventId, vendorId } = await params;
  const event = await getEvent(eventId);
  if (!event) notFound();
  const roster = await getEventRoster(eventId);
  const booking = roster.find(
    (row) => row.vendorId === vendorId && row.bookingStatus !== null,
  );
  if (!booking) notFound();
  const ledger = await getBookingPayments(booking.bookingId!);
  return (
    <>
      <header className="space-y-2">
        <H2>Edit booking</H2>
        <Muted>{event.name}</Muted>
      </header>
      {event.status === "open" || event.status === "closed" ? (
        <EventVendorForm
          key={vendorId}
          event={event}
          vendors={[]}
          booking={booking}
        />
      ) : (
        <Muted>Bookings can only be edited for open or closed events.</Muted>
      )}
      {event.status !== "draft" && (
        <BookingPayments
          key={ledger.length}
          bookingId={booking.bookingId!}
          ledger={ledger}
          timezone={event.timezone}
        />
      )}
    </>
  );
}
