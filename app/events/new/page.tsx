import { EventForm } from "@/components/event-form";
import { H2 } from "@/components/typography";

export default function NewEvent() {
  return (
    <>
      <header>
        <H2>Create event</H2>
      </header>
      <EventForm />
    </>
  );
}
