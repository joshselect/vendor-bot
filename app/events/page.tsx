import { getEvents } from "@/actions/events";
import { H2 } from "@/components/typography";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { EventList } from "@/components/event-list";

export default async function Events() {
  "use cache";
  const events = await getEvents();
  // eslint-disable-next-line react-hooks/purity -- Cache the server timestamp with the event snapshot.
  const now = Date.now();

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <H2>Events</H2>
        <Button nativeButton={false} render={<Link href="/events/new" />}>
          Create event
        </Button>
      </header>
      <EventList events={events} now={now} />
    </>
  );
}
