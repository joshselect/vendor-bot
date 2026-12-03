"use client";

import { getApplications, reviewApplication } from "@/actions/applications";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn, usd } from "@/lib/utils";
import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightIcon } from "@phosphor-icons/react";

type Application = Awaited<ReturnType<typeof getApplications>>[number];

function ReviewForm({ row }: { row: Application }) {
  const [state, action, pending] = useActionState(
    reviewApplication.bind(null, row.application.id),
    { error: "" },
  );
  const canReview =
    !row.booking &&
    ["submitted", "under_review", "waitlisted"].includes(
      row.application.status,
    );
  return (
    <form action={action} className="space-y-5" aria-busy={pending}>
      {state.error && <FieldError>{state.error}</FieldError>}
      {canReview && (
        <fieldset disabled={pending} className="space-y-5">
          <div className="grid grid-cols-2 gap-4 rounded-lg bg-background p-5">
            <Field>
              <FieldLabel htmlFor="fee">Vendor fee (USD)</FieldLabel>
              <Input
                id="fee"
                name="fee"
                inputMode="decimal"
                defaultValue={
                  row.event.defaultFeeCents === null
                    ? ""
                    : (row.event.defaultFeeCents / 100).toFixed(2)
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="spots">Spots</FieldLabel>
              <Input
                id="spots"
                name="spots"
                type="number"
                min={1}
                step={1}
                defaultValue={1}
              />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="review-note">Review note</FieldLabel>
            <Textarea
              id="review-note"
              name="note"
              maxLength={4000}
              defaultValue={row.application.reviewNote ?? ""}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" name="intent" value="decline" variant="ghost">
              Decline
            </Button>
            <Button type="submit" name="intent" value="review" variant="ghost">
              Mark under review
            </Button>
            <Button
              type="submit"
              name="intent"
              value="waitlist"
              variant="outline"
            >
              Waitlist
            </Button>
            <Button type="submit" name="intent" value="approve">
              {pending ? "Saving…" : "Approve & hold"}
            </Button>
          </div>
        </fieldset>
      )}
    </form>
  );
}

export function ApplicationReview({
  rows,
  selectedId,
  occupancy,
  baseHref,
}: {
  rows: Awaited<ReturnType<typeof getApplications>>;
  selectedId?: string;
  occupancy: string;
  baseHref?: string;
}) {
  const [search, setSearch] = useState("");
  const router = useRouter();
  const requested = rows.find((row) => row.application.id === selectedId);
  const [activeGroup, setActiveGroup] = useState(
    requested
      ? ["submitted", "under_review", "waitlisted"].includes(
          requested.application.status,
        )
        ? requested.application.status
        : "all"
      : "submitted",
  );
  const selected =
    requested &&
    (activeGroup === "all" || requested.application.status === activeGroup)
      ? requested
      : undefined;
  const answers = selected?.application.answers ?? selected?.vendor;
  const failedReplies = rows.filter((row) => row.notificationError);
  const groups = [
    { value: "submitted", label: "New" },
    { value: "under_review", label: "Under review" },
    { value: "waitlisted", label: "Waitlisted" },
    { value: "all", label: "All" },
  ];
  return (
    <div className="grid min-h-0 min-w-0 flex-1 lg:grid-cols-[minmax(280px,1.05fr)_minmax(340px,1fr)]">
      <section
        className={cn(
          "min-h-0 min-w-0 flex-col p-6 lg:p-8",
          selected ? "hidden lg:flex" : "flex",
        )}
      >
        <Input
          type="search"
          placeholder="Search applicants"
          aria-label="Search applicants"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="mb-5"
        />
        {failedReplies.length > 0 && (
          <div
            role="alert"
            className="mb-5 max-h-32 shrink-0 space-y-2 overflow-y-auto text-sm text-destructive"
          >
            {failedReplies.map((row) => (
              <p key={row.application.id}>
                <Link
                  className="underline"
                  onClick={() => setActiveGroup("all")}
                  href={`${baseHref ?? `/events/${row.event.id}/applications`}${baseHref?.includes("?") ? "&" : "?"}application=${row.application.id}`}
                >
                  {row.vendor.shopName ||
                    `${row.vendor.firstName} ${row.vendor.lastName}`}
                </Link>
                : {row.notificationError}
              </p>
            ))}
          </div>
        )}
        <Tabs
          value={activeGroup}
          onValueChange={(value) => {
            setActiveGroup(String(value));
            if (requested)
              router.replace(
                baseHref ?? `/events/${requested.event.id}/applications`,
                {
                  scroll: false,
                },
              );
          }}
          data-horizontal=""
          className="min-h-0 flex-1"
        >
          <TabsList
            variant="line"
            className="mb-4 max-w-full shrink-0 overflow-x-auto overflow-y-hidden group-data-horizontal/tabs:h-11"
          >
            {groups.map((group) => (
              <TabsTrigger
                value={group.value}
                key={group.value}
                className="data-active:font-semibold data-active:text-primary after:bg-primary group-data-horizontal/tabs:after:bottom-0"
              >
                {group.label}{" "}
                {
                  rows.filter(
                    (row) =>
                      group.value === "all" ||
                      row.application.status === group.value,
                  ).length
                }
              </TabsTrigger>
            ))}
          </TabsList>
          {groups.map((group) => (
            <TabsContent
              value={group.value}
              key={group.value}
              className="min-h-0 overflow-y-auto"
            >
              <nav aria-label={`${group.label} applications`}>
                {rows
                  .filter(
                    (row) =>
                      (group.value === "all" ||
                        row.application.status === group.value) &&
                      `${row.vendor.vendorCode} ${row.vendor.shopName} ${row.vendor.firstName} ${row.vendor.lastName}`
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                  )
                  .map((row) => (
                    <Link
                      key={row.application.id}
                      href={`${baseHref ?? `/events/${row.event.id}/applications`}${baseHref?.includes("?") ? "&" : "?"}application=${row.application.id}`}
                      aria-current={
                        row.application.id === selected?.application.id
                          ? "page"
                          : undefined
                      }
                      className={cn(
                        "flex items-center justify-between gap-4 border-b px-4 py-6 hover:bg-sidebar-accent",
                        row.application.id === selected?.application.id &&
                          "bg-primary/5",
                      )}
                    >
                      <div>
                        <p className="font-semibold">
                          {row.vendor.shopName ||
                            `${row.vendor.firstName} ${row.vendor.lastName}`}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {row.vendor.firstName} {row.vendor.lastName}
                        </p>
                        {baseHref && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {row.event.name}
                          </p>
                        )}
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {row.vendor.categories.join(", ")}
                      </span>
                    </Link>
                  ))}
                {!rows.some(
                  (row) =>
                    group.value === "all" ||
                    row.application.status === group.value,
                ) && (
                  <p className="py-10 text-sm text-muted-foreground">
                    No applications in this queue.
                  </p>
                )}
              </nav>
            </TabsContent>
          ))}
        </Tabs>
      </section>
      <section
        className={cn(
          "min-h-0 min-w-0 space-y-6 overflow-y-auto border-l bg-sidebar-accent/50 p-6 lg:p-8",
          !selected && "hidden lg:block",
        )}
        aria-label="Application details"
      >
        {selected && answers ? (
          <>
            <div className="flex justify-end">
              <Button
                nativeButton={false}
                variant="ghost"
                size="sm"
                render={
                  <Link
                    href={
                      baseHref ?? `/events/${selected.event.id}/applications`
                    }
                  />
                }
              >
                Close application
              </Button>
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold">
                  {answers.shopName ||
                    `${answers.firstName} ${answers.lastName}`}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {answers.firstName} {answers.lastName} ·{" "}
                  {[answers.city, answers.region].filter(Boolean).join(", ")}
                </p>
                <p className="mt-2 font-mono text-xs text-muted-foreground">
                  {selected.vendor.vendorCode}
                </p>
              </div>
              <Badge className="capitalize" variant="secondary">
                {selected.application.status.replaceAll("_", " ")}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {baseHref && (
                <Button
                  nativeButton={false}
                  variant="outline"
                  size="sm"
                  render={<Link href={`/events/${selected.event.id}`} />}
                >
                  {selected.event.name}
                  <ArrowRightIcon aria-hidden="true" />
                </Button>
              )}
              <Button
                nativeButton={false}
                variant="outline"
                size="sm"
                render={<Link href={`/vendors/${selected.vendor.id}`} />}
              >
                View vendor
                <ArrowRightIcon aria-hidden="true" />
              </Button>
              {selected.chatId && (
                <Button
                  nativeButton={false}
                  variant="outline"
                  size="sm"
                  render={<Link href={`/conversations/${selected.chatId}`} />}
                >
                  Open conversation
                  <ArrowRightIcon aria-hidden="true" />
                </Button>
              )}
              {answers.instagram && <span>@{answers.instagram}</span>}
            </div>
            <dl className="space-y-5 border-t pt-6">
              <div>
                <dt className="text-sm font-semibold">What they sell</dt>
                <dd className="mt-2 whitespace-pre-wrap text-sm leading-6">
                  {answers.goodsDescription || "Not provided"}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-semibold">Setup</dt>
                <dd className="mt-2 whitespace-pre-wrap text-sm leading-6">
                  {answers.equipmentRequests || "No equipment requested"}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-semibold">Contact</dt>
                <dd className="mt-2 text-sm">
                  {answers.email}
                  <br />
                  {answers.phone}
                </dd>
              </div>
            </dl>
            <div className="space-y-2 text-sm">
              <p>
                {selected.event.spaceDescription
                  ? `${selected.event.spaceDescription} per spot`
                  : "Space not set"}
              </p>
              <p className="text-muted-foreground">{occupancy}</p>
            </div>
            <ReviewForm key={selected.application.id} row={selected} />
            {selected.booking && (
              <div className="space-y-3">
                <p className="text-sm">
                  {selected.booking.spots}{" "}
                  {selected.booking.spots === 1 ? "spot" : "spots"} ·{" "}
                  {usd.format(selected.booking.feeCents / 100)}
                </p>
                <Button
                  nativeButton={false}
                  variant="outline"
                  render={
                    <Link
                      href={`/events/${selected.event.id}/vendors/${selected.vendor.id}/edit`}
                    />
                  }
                >
                  Edit booking
                </Button>
              </div>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">
            {rows.length
              ? "Select an application to review."
              : "No applications yet."}
          </p>
        )}
      </section>
    </div>
  );
}
