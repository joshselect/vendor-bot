import { getEvent } from "@/actions/events";
import { EventForm } from "@/components/event-form";
import { H2 } from "@/components/typography";
import { notFound } from "next/navigation";

export default async function EditEvent({
  params,
}: PageProps<"/events/[eventId]/edit">) {
  const { eventId } = await params;
  const event = await getEvent(eventId);
  if (!event) notFound();

  return (
    <>
      <header>
        <H2>Edit event</H2>
      </header>
      <EventForm key={event.id} event={event} />
    </>
  );
}

export const instant = false;
