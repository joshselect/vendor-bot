"use client";

import type { getFollowUpQueue } from "@/actions/follow-ups";
import { updateConversation } from "@/actions/conversations";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError } from "@/components/ui/field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usd } from "@/lib/utils";
import { useState, useTransition } from "react";
import Link from "next/link";

export function FollowUpQueue({
  queue,
}: {
  queue: Awaited<ReturnType<typeof getFollowUpQueue>>;
}) {
  const [scheduled, setScheduled] = useState(queue.scheduled);
  const [show, setShow] = useState("due");
  const [error, setError] = useState("");
  const [completing, setCompleting] = useState<string | null>(null);
  const [pending, startUpdating] = useTransition();
  const due = scheduled.filter((row) => row.date <= queue.today);
  const rows = show === "all" ? scheduled : due;
  return (
    <Tabs defaultValue="scheduled" className="min-w-0 gap-6">
      <div className="overflow-x-auto border-b pb-1">
        <TabsList
          variant="line"
          aria-label="Follow-up queues"
          className="gap-5"
        >
          <TabsTrigger value="scheduled">
            Scheduled {scheduled.length}
          </TabsTrigger>
          <TabsTrigger value="balances">
            Outstanding balances {queue.balances.length}
          </TabsTrigger>
          <TabsTrigger value="replies">
            Awaiting replies {queue.unanswered.length}
          </TabsTrigger>
        </TabsList>
      </div>
      {error && <FieldError>{error}</FieldError>}
      <TabsContent value="scheduled" className="space-y-5">
        <Select value={show} onValueChange={(value) => setShow(value ?? "due")}>
          <SelectTrigger aria-label="Scheduled follow-up filter">
            <SelectValue>
              {show === "all" ? "All scheduled" : "Due now"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="due">Due now</SelectItem>
            <SelectItem value="all">All scheduled</SelectItem>
          </SelectContent>
        </Select>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Vendor</TableHead>
              <TableHead>Follow-up date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.chatId}>
                <TableCell>
                  <p className="font-medium">
                    {row.shopName ||
                      [row.firstName, row.lastName].filter(Boolean).join(" ") ||
                      row.displayName ||
                      row.phone}
                  </p>
                  <p className="text-xs text-muted-foreground">{row.phone}</p>
                </TableCell>
                <TableCell>
                  {new Intl.DateTimeFormat("en-US", {
                    timeZone: "America/New_York",
                    dateStyle: "medium",
                  }).format(row.followUpAt!)}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      row.date < queue.today ? "destructive" : "secondary"
                    }
                  >
                    {row.date < queue.today
                      ? "Overdue"
                      : row.date === queue.today
                        ? "Today"
                        : "Upcoming"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<Link href={`/conversations/${row.chatId}`} />}
                    >
                      Open conversation
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => {
                        setError("");
                        setCompleting(row.chatId);
                        startUpdating(async () => {
                          try {
                            const form = new FormData();
                            form.set("followUp", "");
                            const result = await updateConversation(
                              row.chatId,
                              { error: "" },
                              form,
                            );
                            if (result.error) {
                              setError(result.error);
                              return;
                            }
                            setScheduled((current) =>
                              current.filter(
                                (entry) => entry.chatId !== row.chatId,
                              ),
                            );
                          } catch {
                            setError(
                              "Follow-up couldn't be completed. Try again.",
                            );
                          } finally {
                            setCompleting(null);
                          }
                        });
                      }}
                    >
                      {completing === row.chatId ? "Completing…" : "Mark done"}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="py-12 text-center text-muted-foreground"
                >
                  {show === "due"
                    ? "No follow-ups are due."
                    : "No follow-ups are scheduled."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TabsContent>
      <TabsContent value="balances">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Vendor</TableHead>
              <TableHead>Event</TableHead>
              <TableHead>Balance due</TableHead>
              <TableHead>Payment deadline</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {queue.balances.map((row) => (
              <TableRow key={`${row.eventId}:${row.vendorId}`}>
                <TableCell>
                  <Link
                    className="font-medium hover:underline"
                    href={`/vendors/${row.vendorId}`}
                  >
                    {row.shopName || `${row.firstName} ${row.lastName}`}
                  </Link>
                </TableCell>
                <TableCell>
                  <Link
                    className="hover:underline"
                    href={`/events/${row.eventId}`}
                  >
                    {row.eventName}
                  </Link>
                </TableCell>
                <TableCell className="tabular-nums">
                  {usd.format(row.balanceCents / 100)}
                </TableCell>
                <TableCell>
                  {row.deadline
                    ? new Intl.DateTimeFormat("en-US", {
                        timeZone: row.timezone,
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(row.deadline)
                    : "Not set"}
                </TableCell>
                <TableCell>
                  {row.chatId && (
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<Link href={`/conversations/${row.chatId}`} />}
                    >
                      Open conversation
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!queue.balances.length && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-12 text-center text-muted-foreground"
                >
                  No outstanding balances.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TabsContent>
      <TabsContent value="replies">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Vendor</TableHead>
              <TableHead>Event</TableHead>
              <TableHead>Last outreach</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {queue.unanswered.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <p className="font-medium">
                    {row.shopName ||
                      [row.firstName, row.lastName].filter(Boolean).join(" ") ||
                      row.phone}
                  </p>
                  <p className="text-xs text-muted-foreground">{row.phone}</p>
                </TableCell>
                <TableCell>
                  <Link
                    className="hover:underline"
                    href={`/events/${row.eventId}`}
                  >
                    {row.eventName}
                  </Link>
                </TableCell>
                <TableCell>
                  {new Intl.DateTimeFormat("en-US", {
                    timeZone: row.timezone,
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(row.createdAt)}
                </TableCell>
                <TableCell>
                  <Button
                    nativeButton={false}
                    variant="outline"
                    size="sm"
                    render={<Link href={`/conversations/${row.chatId}`} />}
                  >
                    Open conversation
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {!queue.unanswered.length && (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="py-12 text-center text-muted-foreground"
                >
                  No outreach is awaiting a reply.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TabsContent>
    </Tabs>
  );
}
