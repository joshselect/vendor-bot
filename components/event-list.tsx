"use client";

import type { getEvents } from "@/actions/events";
import { Muted } from "@/components/typography";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";
import { useState } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react";

export function EventList({
  events,
  now,
}: {
  events: Awaited<ReturnType<typeof getEvents>>;
  now: number;
}) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");
  const groups = [
    { value: "all", label: "All events", events },
    {
      value: "upcoming",
      label: "Upcoming",
      events: events.filter((event) => {
        const date = event.endsAt ?? event.startsAt;
        return (
          (event.status === "open" || event.status === "closed") &&
          date !== null &&
          date.getTime() >= now
        );
      }),
    },
    {
      value: "past",
      label: "Past",
      events: events.filter((event) => {
        const date = event.endsAt ?? event.startsAt;
        return (
          event.status === "completed" ||
          (event.status !== "draft" && date !== null && date.getTime() < now)
        );
      }),
    },
    {
      value: "drafts",
      label: "Drafts",
      events: events.filter((event) => event.status === "draft"),
    },
  ];

  return (
    <Tabs defaultValue="all" data-horizontal="" className="min-w-0 gap-7">
      <div className="overflow-x-auto border-b pb-1">
        <TabsList variant="line" className="gap-5" aria-label="Filter events">
          {groups.map((group) => (
            <TabsTrigger
              key={group.value}
              value={group.value}
              className="data-active:font-semibold data-active:text-primary after:bg-primary"
            >
              {group.label} {group.events.length}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Input
          type="search"
          aria-label="Search events"
          placeholder="Search events"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="sm:max-w-80"
        />
        <Select value={sort} onValueChange={(value) => setSort(value!)}>
          <SelectTrigger aria-label="Sort events by date">
            <SelectValue>
              {sort === "newest" ? "Newest first" : "Oldest first"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {groups.map((group) => {
        const filteredEvents = group.events
          .filter((event) =>
            `${event.name} ${event.location ?? ""}`
              .toLowerCase()
              .includes(search.trim().toLowerCase()),
          )
          .toSorted((a, b) => {
            if (!a.startsAt) return b.startsAt ? 1 : 0;
            if (!b.startsAt) return -1;
            return (
              (a.startsAt.getTime() - b.startsAt.getTime()) *
              (sort === "oldest" ? 1 : -1)
            );
          });

        return (
          <TabsContent key={group.value} value={group.value}>
            <Table className="min-w-160">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[30%] px-6">Event</TableHead>
                  <TableHead className="w-[20%]">Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Bookings</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEvents.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="px-6 py-6 whitespace-normal">
                      <Link
                        href={`/events/${event.id}`}
                        className="font-medium hover:underline focus-visible:outline-ring"
                      >
                        {event.name}
                      </Link>
                      <Muted className="mt-1">
                        {event.location ?? "Location not set"}
                      </Muted>
                    </TableCell>
                    <TableCell className="py-6">
                      {event.startsAt ? (
                        <>
                          <div>
                            {event.startsAt.toLocaleDateString("en-US", {
                              timeZone: event.timezone,
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </div>
                          <Muted className="mt-1">
                            {event.startsAt.toLocaleTimeString("en-US", {
                              timeZone: event.timezone,
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                            {event.endsAt &&
                              `–${event.endsAt.toLocaleTimeString("en-US", {
                                timeZone: event.timezone,
                                hour: "numeric",
                                minute: "2-digit",
                              })}`}
                          </Muted>
                        </>
                      ) : (
                        "Not set"
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          event.status === "open" ? "default" : "secondary"
                        }
                        className="capitalize"
                      >
                        {event.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div>
                        {event.confirmedSpots}
                        {event.totalSpots !== null &&
                          ` / ${event.totalSpots}`}{" "}
                        confirmed
                      </div>
                      <Muted className="mt-1">
                        {event.heldSpots} held ·{" "}
                        {event.openSpots === null
                          ? "Capacity not set"
                          : `${event.openSpots} open`}
                      </Muted>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        nativeButton={false}
                        variant="outline"
                        size="sm"
                        render={
                          <Link
                            href={
                              event.status === "completed"
                                ? `/events/${event.id}`
                                : `/events/${event.id}/edit`
                            }
                          />
                        }
                      >
                        {event.status === "draft"
                          ? "Edit draft"
                          : event.status === "completed"
                            ? "View event"
                            : "Edit event"}
                        <ArrowRightIcon aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredEvents.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-12 text-center text-muted-foreground"
                    >
                      {search.trim()
                        ? "No events match your search."
                        : group.value === "all"
                          ? "No events yet."
                          : group.value === "drafts"
                            ? "No drafts."
                            : `No ${group.label.toLowerCase()} events.`}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
