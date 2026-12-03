import { getApplications } from "@/actions/applications";
import { getEvent, getEvents } from "@/actions/events";
import { ApplicationReview } from "@/components/application-review";
import { H2 } from "@/components/typography";
import { notFound } from "next/navigation";
import Link from "next/link";

export const instant = false;

export default async function Applications({
  params,
  searchParams,
}: PageProps<"/events/[eventId]/applications">) {
  const { eventId } = await params;
  const query = await searchParams;
  const event = await getEvent(eventId);
  if (!event) notFound();
  const [rows, allEvents] = await Promise.all([
    getApplications(eventId),
    getEvents(),
  ]);
  const occupancy = allEvents.find((row) => row.id === eventId)!;
  return (
    <div className="-m-8 flex h-dvh min-h-0 flex-col">
      <header className="shrink-0 space-y-2 border-b px-8 py-6">
        <Link
          href={`/events/${eventId}`}
          className="text-sm text-primary hover:underline"
        >
          Back to event
        </Link>
        <H2>{event.name} applications</H2>
      </header>
      <ApplicationReview
        rows={rows}
        selectedId={
          typeof query.application === "string" ? query.application : undefined
        }
        occupancy={`${occupancy.openSpots ?? "Unknown"} open · ${occupancy.heldSpots} held · ${occupancy.confirmedSpots} confirmed`}
      />
    </div>
  );
}
