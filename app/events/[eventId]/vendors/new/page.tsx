import { getEvent, getEventRoster } from "@/actions/events";
import { getVendors } from "@/actions/vendors";
import { EventVendorForm } from "@/components/event-vendor-form";
import { H2, Muted } from "@/components/typography";
import Link from "next/link";
import { notFound } from "next/navigation";

export const instant = false;

export default async function AddVendor({
  params,
}: PageProps<"/events/[eventId]/vendors/new">) {
  const { eventId } = await params;
  const event = await getEvent(eventId);
  if (!event) notFound();
  const [vendors, roster] = await Promise.all([
    getVendors(),
    getEventRoster(eventId),
  ]);
  const available = vendors.filter(
    (vendor) =>
      !roster.some(
        (row) => row.vendorId === vendor.id && row.bookingStatus !== null,
      ),
  );
  return (
    <>
      <header className="space-y-2">
        <H2>Add vendor</H2>
        <Muted>{event.name}</Muted>
      </header>
      {event.status !== "open" ? (
        <Muted>Open the event before adding vendors.</Muted>
      ) : event.totalSpots === null ? (
        <Muted>
          <Link
            className="text-primary hover:underline"
            href={`/events/${eventId}/edit`}
          >
            Set the event&apos;s total spots
          </Link>{" "}
          before adding vendors.
        </Muted>
      ) : available.length === 0 ? (
        <Muted>
          No vendors available.{" "}
          <Link className="text-primary hover:underline" href="/vendors/new">
            Add a vendor to the database.
          </Link>
        </Muted>
      ) : (
        <EventVendorForm event={event} vendors={available} />
      )}
    </>
  );
}
