import { getEvent } from "@/actions/events";
import { getInviteVendors } from "@/actions/invitations";
import { EventInvitations } from "@/components/event-invitations";
import { H2, Muted } from "@/components/typography";
import Link from "next/link";
import { notFound } from "next/navigation";

export const instant = false;

export default async function Invite({
  params,
}: PageProps<"/events/[eventId]/invite">) {
  const { eventId } = await params;
  const event = await getEvent(eventId);
  if (!event) notFound();
  const recipients = await getInviteVendors(eventId);
  return (
    <div className="-m-8 flex h-dvh min-h-0 flex-col">
      <header className="shrink-0 space-y-2 border-b px-8 py-6">
        <Link
          className="text-sm text-primary hover:underline"
          href={`/events/${event.id}`}
        >
          Back to event
        </Link>
        <H2>Invite vendors</H2>
        <Muted>{event.name}</Muted>
      </header>
      {event.status === "open" ? (
        <EventInvitations event={event} recipients={recipients} />
      ) : (
        <div className="flex-1 p-8">
          <Muted>Open this event before inviting vendors.</Muted>
        </div>
      )}
    </div>
  );
}
