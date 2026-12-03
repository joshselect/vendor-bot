"use client";

import { getInviteVendors, inviteVendors } from "@/actions/invitations";
import { getEvent } from "@/actions/events";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@phosphor-icons/react";

export function EventInvitations({
  event,
  recipients,
}: {
  event: NonNullable<Awaited<ReturnType<typeof getEvent>>>;
  recipients: Awaited<ReturnType<typeof getInviteVendors>>;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [state, action, pending] = useActionState(
    inviteVendors.bind(null, event.id),
    { error: "", results: [] },
  );
  const categories = [
    ...new Set(recipients.flatMap((row) => row.vendor.categories)),
  ].sort();
  const invitation = `We're taking applications for ${event.name}${event.startsAt ? ` on ${event.startsAt.toLocaleString("en-US", { timeZone: event.timezone, dateStyle: "long", timeStyle: "short" })}` : ""}${event.location ? ` at ${event.location}` : ""}.${event.defaultFeeCents !== null ? ` The vendor fee is $${(event.defaultFeeCents / 100).toFixed(2)}.` : ""}\n\nSend /apply in this chat to apply.`;
  return (
    <form
      action={action}
      className="grid min-h-0 min-w-0 flex-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)]"
      aria-busy={pending}
    >
      <input type="hidden" name="requestId" value={requestId} />
      {selected.map((id) => (
        <input key={id} type="hidden" name="vendorId" value={id} />
      ))}
      <section className="min-h-0 min-w-0 overflow-y-auto border-r p-6 lg:p-8">
        <div className="mb-5 flex flex-wrap gap-3">
          <Input
            className="sm:max-w-72"
            type="search"
            placeholder="Search vendors or location"
            aria-label="Search invitation recipients"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Select
            value={category}
            onValueChange={(value) => setCategory(value!)}
          >
            <SelectTrigger aria-label="Vendor category">
              <SelectValue>
                {category === "all" ? "All categories" : category}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {recipients
          .filter(
            (row) =>
              `${row.vendor.shopName} ${row.vendor.firstName} ${row.vendor.lastName} ${row.vendor.city} ${row.vendor.region}`
                .toLowerCase()
                .includes(search.toLowerCase()) &&
              (category === "all" || row.vendor.categories.includes(category)),
          )
          .map((row) => {
            const result = state.results.find(
              (result) => result.vendorId === row.vendor.id,
            );
            const applied =
              row.applicationStatus &&
              row.applicationStatus !== "withdrawn" &&
              row.applicationStatus !== "declined";
            return (
              <div
                key={row.vendor.id}
                className="flex items-start gap-4 border-b py-5"
              >
                <Checkbox
                  id={`invite-${row.vendor.id}`}
                  className="mt-1"
                  checked={selected.includes(row.vendor.id)}
                  disabled={
                    pending ||
                    !row.canReply ||
                    !row.chatId ||
                    Boolean(applied) ||
                    Boolean(result && !result.error)
                  }
                  onCheckedChange={(checked) =>
                    setSelected((previous) =>
                      checked
                        ? [...previous, row.vendor.id]
                        : previous.filter((id) => id !== row.vendor.id),
                    )
                  }
                />
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor={`invite-${row.vendor.id}`}
                    className="font-medium"
                  >
                    {row.vendor.shopName ||
                      `${row.vendor.firstName} ${row.vendor.lastName}`}
                  </label>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {[
                      row.vendor.categories.join(", "),
                      [row.vendor.city, row.vendor.region]
                        .filter(Boolean)
                        .join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {applied ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Already applied
                    </p>
                  ) : !row.chatId ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      No linked conversation
                    </p>
                  ) : !row.canReply ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Vendor needs to message first
                    </p>
                  ) : null}
                  {result && (
                    <p className="mt-2 text-sm">
                      {result.error || "Invitation sent"}
                    </p>
                  )}
                </div>
                {row.chatId && (
                  <Button
                    nativeButton={false}
                    variant="outline"
                    size="sm"
                    render={<Link href={`/conversations/${row.chatId}`} />}
                  >
                    Open conversation
                    <ArrowRightIcon aria-hidden="true" />
                  </Button>
                )}
              </div>
            );
          })}
        {!recipients.length && (
          <p className="py-12 text-sm text-muted-foreground">No vendors yet.</p>
        )}
      </section>
      <section className="flex min-h-0 flex-col gap-5 overflow-y-auto bg-sidebar-accent/50 p-6 lg:p-8">
        <h2 className="text-xl font-semibold">Invitation</h2>
        <p className="text-sm">
          {selected.length} {selected.length === 1 ? "vendor" : "vendors"}{" "}
          selected
        </p>
        <Field className="min-h-0 flex-1">
          <FieldLabel htmlFor="invitation" className="sr-only">
            Invitation message
          </FieldLabel>
          <Textarea
            id="invitation"
            name="message"
            defaultValue={invitation}
            className="min-h-48 flex-1"
            required
            maxLength={4096}
            disabled={pending}
          />
        </Field>
        {state.error && <FieldError>{state.error}</FieldError>}
        <Button type="submit" disabled={pending || !selected.length}>
          {pending
            ? "Sending…"
            : `Send ${selected.length} ${selected.length === 1 ? "invitation" : "invitations"}`}
        </Button>
      </section>
    </form>
  );
}
