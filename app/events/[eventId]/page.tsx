import { getEvent, getEventRoster } from "@/actions/events";
import { getEventOutreach } from "@/actions/outreach";
import { EventRoster } from "@/components/event-roster";
import { H2, H3, Muted, P } from "@/components/typography";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { notFound } from "next/navigation";

export const instant = false;

export default async function EventDetails({
  params,
}: PageProps<"/events/[eventId]">) {
  const { eventId } = await params;
  const event = await getEvent(eventId);
  if (!event) notFound();
  const [roster, outreach] = await Promise.all([
    getEventRoster(eventId),
    getEventOutreach(eventId),
  ]);
  const confirmed = roster.reduce(
    (sum, row) => sum + (row.bookingStatus === "confirmed" ? row.spots! : 0),
    0,
  );
  const held = roster.reduce(
    (sum, row) => sum + (row.bookingStatus === "held" ? row.spots! : 0),
    0,
  );
  const applications = roster.filter(
    (row) =>
      row.applicationStatus === "submitted" ||
      row.applicationStatus === "under_review",
  ).length;

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <H2>{event.name}</H2>
            <Badge variant="secondary" className="capitalize">
              {event.status}
            </Badge>
          </div>
          <Muted>
            {event.startsAt
              ? event.startsAt.toLocaleString("en-US", {
                  timeZone: event.timezone,
                  dateStyle: "long",
                  timeStyle: "short",
                })
              : "Date not set"}
            {event.endsAt &&
              ` to ${event.endsAt.toLocaleTimeString("en-US", {
                timeZone: event.timezone,
                hour: "numeric",
                minute: "2-digit",
              })}`}
            {event.location && ` · ${event.location}`}
          </Muted>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link href={`/events/new?copy=${event.id}`} />}
          >
            Duplicate event
          </Button>
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link href={`/events/${event.id}/applications`} />}
          >
            Review applications
          </Button>
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link href={`/events/${event.id}/edit`} />}
          >
            Edit event
          </Button>
          {event.status === "open" && (
            <Button
              nativeButton={false}
              render={<Link href={`/events/${event.id}/vendors/new`} />}
            >
              Add vendor
            </Button>
          )}
        </div>
      </header>
      <div className="grid gap-6 rounded-lg bg-sidebar-accent p-6 sm:grid-cols-2 lg:grid-cols-4">
        <section>
          <H3>{event.totalSpots ?? "Not set"}</H3>
          <P>Total spots</P>
        </section>
        <section>
          <H3>{confirmed}</H3>
          <P>Confirmed · {held} held</P>
        </section>
        <section>
          <H3>
            {event.totalSpots === null
              ? "Not set"
              : event.totalSpots - confirmed - held}
          </H3>
          <P>Open spots</P>
        </section>
        <section>
          <H3>{applications}</H3>
          <P>Applications to review</P>
        </section>
      </div>
      <EventRoster event={event} roster={roster} outreach={outreach} />
    </>
  );
}
