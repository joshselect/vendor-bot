"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "next/navigation";

export function EventFilter({
  events,
  eventId,
  basePath,
}: {
  events: { id: string; name: string }[];
  eventId?: string;
  basePath: string;
}) {
  const router = useRouter();
  return (
    <Select
      value={eventId ?? "all"}
      onValueChange={(value) =>
        router.push(value === "all" ? basePath : `${basePath}?event=${value}`)
      }
      items={[
        { value: "all", label: "All events" },
        ...events.map((event) => ({ value: event.id, label: event.name })),
      ]}
    >
      <SelectTrigger aria-label="Filter by event" className="w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All events</SelectItem>
        {events.map((event) => (
          <SelectItem value={event.id} key={event.id}>
            {event.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
