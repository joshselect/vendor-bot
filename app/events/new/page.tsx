import { EventForm } from "@/components/event-form";
import { H2 } from "@/components/typography";
import { getEvent } from "@/actions/events";
import { notFound } from "next/navigation";

export const instant = false;

export default async function NewEvent({
  searchParams,
}: PageProps<"/events/new">) {
  const { copy } = await searchParams;
  const source = typeof copy === "string" ? await getEvent(copy) : undefined;
  if (copy && !source) notFound();
  return (
    <>
      <header>
        <H2>{source ? "Duplicate event" : "Create event"}</H2>
        {source && (
          <p className="mt-2 text-sm text-muted-foreground">
            Review the copied details and choose a new date.
          </p>
        )}
      </header>
      <EventForm key={source?.id ?? "new"} copyFrom={source} />
    </>
  );
}
