"use client";

import type { getEvent, getEventRoster } from "@/actions/events";
import type { getEventOutreach } from "@/actions/outreach";
import { Muted, P } from "@/components/typography";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
import { usd } from "@/lib/utils";
import { useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@phosphor-icons/react";

export function EventRoster({
  event,
  roster,
  outreach,
}: {
  event: NonNullable<Awaited<ReturnType<typeof getEvent>>>;
  roster: Awaited<ReturnType<typeof getEventRoster>>;
  outreach: Awaited<ReturnType<typeof getEventOutreach>>;
}) {
  const [search, setSearch] = useState("");
  const [bookingState, setBookingState] = useState("all");
  const rows = roster.filter(
    (row) =>
      `${row.vendorCode} ${row.firstName} ${row.lastName} ${row.shopName ?? ""} ${row.instagram ?? ""}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (bookingState === "all" ||
        (row.bookingStatus ?? "unbooked") === bookingState),
  );

  return (
    <Tabs defaultValue="vendors" data-horizontal="" className="min-w-0 gap-7">
      <div className="overflow-x-auto border-b pb-1">
        <TabsList variant="line" className="gap-5" aria-label="Event sections">
          <TabsTrigger
            value="vendors"
            className="data-active:font-semibold data-active:text-primary after:bg-primary"
          >
            Vendors {roster.length}
          </TabsTrigger>
          <TabsTrigger
            value="details"
            className="data-active:font-semibold data-active:text-primary after:bg-primary"
          >
            Event details
          </TabsTrigger>
          <TabsTrigger
            value="outreach"
            className="data-active:font-semibold data-active:text-primary after:bg-primary"
          >
            Outreach history {outreach.length > 0 ? outreach.length : ""}
          </TabsTrigger>
        </TabsList>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Event reviews">
        <Button
          nativeButton={false}
          variant="outline"
          size="sm"
          render={<Link href={`/events/${event.id}/applications`} />}
        >
          Applications
          <ArrowRightIcon aria-hidden="true" />
        </Button>
        <Button
          nativeButton={false}
          variant="outline"
          size="sm"
          render={<Link href={`/payments?event=${event.id}`} />}
        >
          Payments
          <ArrowRightIcon aria-hidden="true" />
        </Button>
        <Button
          nativeButton={false}
          variant="outline"
          size="sm"
          render={<Link href={`/events/${event.id}/invite`} />}
        >
          Invite vendors
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </nav>
      <TabsContent value="vendors" className="space-y-7">
        <div className="flex flex-wrap gap-3">
          <Input
            type="search"
            aria-label="Search vendors"
            placeholder="Search vendors"
            className="sm:max-w-80"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            value={bookingState}
            onValueChange={(value) => setBookingState(value!)}
          >
            <SelectTrigger aria-label="Booking state">
              <SelectValue>
                {bookingState === "all"
                  ? "All booking states"
                  : bookingState === "unbooked"
                    ? "Not booked"
                    : bookingState.charAt(0).toUpperCase() +
                      bookingState.slice(1)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All booking states</SelectItem>
              <SelectItem value="held">Held</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="canceled">Canceled</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
              <SelectItem value="unbooked">Not booked</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Table className="min-w-160">
          <TableHeader>
            <TableRow>
              <TableHead className="px-6">Vendor</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Application</TableHead>
              <TableHead>Booking</TableHead>
              <TableHead>Spots</TableHead>
              <TableHead>Fee</TableHead>
              <TableHead>Paid</TableHead>
              <TableHead>Conversation</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.vendorId}>
                <TableCell className="px-6 py-6 whitespace-normal">
                  <P className="font-medium">
                    <Link
                      href={`/vendors/${row.vendorId}`}
                      className="hover:underline"
                    >
                      {row.shopName || `${row.firstName} ${row.lastName}`}
                    </Link>
                  </P>
                  {row.instagram && <Muted>{row.instagram}</Muted>}
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    {row.vendorCode}
                  </p>
                </TableCell>
                <TableCell className="whitespace-normal">
                  {row.categories.join(", ") || "Not set"}
                </TableCell>
                <TableCell className="capitalize">
                  {row.applicationStatus.replaceAll("_", " ")}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="capitalize">
                    {row.bookingStatus ?? "Not booked"}
                  </Badge>
                </TableCell>
                <TableCell>{row.spots ?? "Not booked"}</TableCell>
                <TableCell>
                  {row.feeCents === null
                    ? "Not set"
                    : usd.format(row.feeCents / 100)}
                </TableCell>
                <TableCell>{usd.format(row.paidCents / 100)}</TableCell>
                <TableCell>
                  {row.chatId ? (
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<Link href={`/conversations/${row.chatId}`} />}
                    >
                      Open conversation
                      <ArrowRightIcon aria-hidden="true" />
                    </Button>
                  ) : (
                    "Not linked"
                  )}
                </TableCell>
                <TableCell>
                  {row.bookingStatus !== null &&
                    (event.status === "open" || event.status === "closed") && (
                      <Button
                        nativeButton={false}
                        variant="outline"
                        size="sm"
                        render={
                          <Link
                            href={`/events/${event.id}/vendors/${row.vendorId}/edit`}
                          />
                        }
                      >
                        Edit booking
                        <ArrowRightIcon aria-hidden="true" />
                      </Button>
                    )}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={9}
                  className="py-12 text-center text-muted-foreground"
                >
                  {roster.length === 0
                    ? "No vendors yet."
                    : "No vendors match these filters."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TabsContent>
      <TabsContent value="details">
        <dl className="grid gap-6 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted-foreground">Location</dt>
            <dd className="mt-1">{event.location ?? "Not set"}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Timezone</dt>
            <dd className="mt-1">{event.timezone}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">
              Default vendor fee
            </dt>
            <dd className="mt-1">
              {event.defaultFeeCents === null
                ? "Not set"
                : usd.format(event.defaultFeeCents / 100)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Space per spot</dt>
            <dd className="mt-1">{event.spaceDescription ?? "Not set"}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Payment deadline</dt>
            <dd className="mt-1">
              {event.paymentDeadline
                ? event.paymentDeadline.toLocaleString("en-US", {
                    timeZone: event.timezone,
                    dateStyle: "long",
                    timeStyle: "short",
                  })
                : "Not set"}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-sm text-muted-foreground">
              Vendor instructions
            </dt>
            <dd className="mt-1 whitespace-pre-wrap">
              {event.vendorInstructions ?? "Not set"}
            </dd>
          </div>
        </dl>
      </TabsContent>
      <TabsContent value="outreach">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Vendor</TableHead>
              <TableHead>Template</TableHead>
              <TableHead>Time</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Conversation</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {outreach.map((entry) => {
              const status = {
                received: "Received",
                queued: entry.externalMessageId ? "Accepted" : "Sending",
                sent: "Sent",
                delivered: "Delivered",
                read: "Read",
                failed: "Failed",
                unknown: "Send unconfirmed",
              }[entry.status];
              const name =
                entry.shopName ||
                [entry.firstName, entry.lastName].filter(Boolean).join(" ") ||
                entry.phone;
              return (
                <TableRow key={entry.id}>
                  <TableCell>
                    {entry.vendorId ? (
                      <Link
                        className="font-medium hover:underline"
                        href={`/vendors/${entry.vendorId}`}
                      >
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                    <Muted>{entry.phone}</Muted>
                  </TableCell>
                  <TableCell>
                    {entry.templateName ?? "Freeform message"}
                  </TableCell>
                  <TableCell>
                    {new Intl.DateTimeFormat("en-US", {
                      timeZone: event.timezone,
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(entry.sentAt ?? entry.createdAt)}
                  </TableCell>
                  <TableCell className="max-w-80 whitespace-normal">
                    <p>{status}</p>
                    {entry.error && (
                      <p className="mt-1 text-xs text-destructive">
                        {entry.error}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<Link href={`/conversations/${entry.chatId}`} />}
                    >
                      Open conversation
                      <ArrowRightIcon aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {!outreach.length && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-12 text-center text-muted-foreground"
                >
                  No outreach has been sent for this event.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TabsContent>
    </Tabs>
  );
}
