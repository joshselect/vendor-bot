import { getApplications } from "@/actions/applications";
import { getEvents } from "@/actions/events";
import { ApplicationReview } from "@/components/application-review";
import { EventFilter } from "@/components/event-filter";
import { H2 } from "@/components/typography";
import { notFound } from "next/navigation";

export const instant = false;

export default async function Applications({
  searchParams,
}: PageProps<"/applications">) {
  const query = await searchParams;
  const eventId = typeof query.event === "string" ? query.event : undefined;
  if (
    eventId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      eventId,
    )
  )
    notFound();
  const [rows, events] = await Promise.all([
    getApplications(eventId),
    getEvents(),
  ]);
  if (eventId && !events.some((event) => event.id === eventId)) notFound();
  const selectedId =
    typeof query.application === "string" ? query.application : undefined;
  const selected = rows.find((row) => row.application.id === selectedId);
  const event = events.find((event) => event.id === selected?.event.id);
  return (
    <div className="-m-8 flex h-dvh min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b px-8 py-6">
        <H2>Applications</H2>
        <EventFilter
          events={events}
          eventId={eventId}
          basePath="/applications"
        />
      </header>
      <ApplicationReview
        rows={rows}
        selectedId={selectedId}
        occupancy={
          event
            ? `${event.openSpots ?? "Unknown"} open · ${event.heldSpots} held · ${event.confirmedSpots} confirmed`
            : ""
        }
        baseHref={`/applications${eventId ? `?event=${eventId}` : ""}`}
      />
    </div>
  );
}
