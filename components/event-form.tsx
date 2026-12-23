"use client";

import { saveEvent } from "@/actions/events";
import type { getEvent } from "@/actions/events";
import { H4 } from "@/components/typography";
import { EventAddress } from "@/components/event-address";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Link from "next/link";
import { useActionState } from "react";

export function EventForm({
  event,
  copyFrom,
}: {
  event?: Awaited<ReturnType<typeof getEvent>>;
  copyFrom?: Awaited<ReturnType<typeof getEvent>>;
}) {
  const initial = event ?? copyFrom;
  const isDraft = !event || event.status === "draft";
  const [state, action, pending] = useActionState(
    saveEvent.bind(null, event?.id ?? null),
    {
      error: "",
      values: initial
        ? {
            name: copyFrom ? `${initial.name} (copy)` : initial.name,
            date: copyFrom ? "" : (initial.date ?? ""),
            startTime: initial.startTime ?? "",
            endTime: initial.endTime ?? "",
            timezone: initial.timezone,
            location: initial.location ?? "",
            vendorInstructions: initial.vendorInstructions ?? "",
            totalSpots: initial.totalSpots?.toString() ?? "",
            defaultFee:
              initial.defaultFeeCents === null
                ? ""
                : (initial.defaultFeeCents / 100).toFixed(2),
            spaceDescription: initial.spaceDescription ?? "",
            paymentDeadline: copyFrom
              ? ""
              : (initial.paymentDeadlineDate ?? ""),
            status: copyFrom ? "draft" : initial.status,
          }
        : {},
    },
  );

  return (
    <form
      id="event-form"
      action={action}
      className="flex flex-col gap-7"
      aria-busy={pending}
    >
      {copyFrom && <input type="hidden" name="copyFrom" value={copyFrom.id} />}
      {state.error && <FieldError>{state.error}</FieldError>}
      {!isDraft && (
        <Field className="max-w-sm">
          <FieldLabel htmlFor="event-status">Event status</FieldLabel>
          <Select
            name="status"
            defaultValue={state.values.status}
            disabled={pending}
            items={(event?.status === "completed" ||
            event?.status === "canceled"
              ? [event.status]
              : ["open", "closed", "completed", "canceled"]
            ).map((value) => ({
              value,
              label: value[0].toUpperCase() + value.slice(1),
            }))}
          >
            <SelectTrigger id="event-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(event?.status === "completed" || event?.status === "canceled"
                ? [event.status]
                : ["open", "closed", "completed", "canceled"]
              ).map((value) => (
                <SelectItem value={value} key={value}>
                  {value[0].toUpperCase() + value.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <fieldset
        disabled={pending}
        className="grid min-w-0 gap-9 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]"
      >
        <legend className="sr-only">Event details</legend>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="name">Event name</FieldLabel>
            <Input
              id="name"
              name="name"
              defaultValue={state.values.name}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="date">Date</FieldLabel>
            <Input
              id="date"
              name="date"
              type="date"
              defaultValue={state.values.date}
              required
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="startTime">Start time</FieldLabel>
              <Input
                id="startTime"
                name="startTime"
                type="time"
                defaultValue={state.values.startTime}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="endTime">End time</FieldLabel>
              <Input
                id="endTime"
                name="endTime"
                type="time"
                defaultValue={state.values.endTime}
                required
              />
            </Field>
          </div>
          <EventAddress
            initialLocation={state.values.location ?? ""}
            initialTimezone={state.values.timezone ?? ""}
            initialPlaceId={state.values.locationId ?? ""}
          />
          <Field>
            <FieldLabel htmlFor="vendorInstructions">
              Vendor instructions
            </FieldLabel>
            <Textarea
              id="vendorInstructions"
              name="vendorInstructions"
              defaultValue={state.values.vendorInstructions}
              className="min-h-28"
            />
          </Field>
        </FieldGroup>
        <Card className="self-start bg-sidebar-accent ring-0">
          <CardHeader>
            <H4>Booking defaults</H4>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="totalSpots">Total spots</FieldLabel>
                <Input
                  id="totalSpots"
                  name="totalSpots"
                  type="number"
                  min="1"
                  max="2147483647"
                  step="1"
                  defaultValue={state.values.totalSpots}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="defaultFee">Vendor fee (USD)</FieldLabel>
                <Input
                  id="defaultFee"
                  name="defaultFee"
                  type="number"
                  min="0"
                  max="21474836.47"
                  step="0.01"
                  defaultValue={state.values.defaultFee}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="spaceDescription">
                  Space per spot
                </FieldLabel>
                <Input
                  id="spaceDescription"
                  name="spaceDescription"
                  defaultValue={state.values.spaceDescription}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="paymentDeadline">
                  Payment deadline
                </FieldLabel>
                <Input
                  id="paymentDeadline"
                  name="paymentDeadline"
                  type="date"
                  defaultValue={state.values.paymentDeadline}
                  aria-describedby="deadline-description"
                />
                <FieldDescription id="deadline-description">
                  End of day in the event timezone.
                </FieldDescription>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
      </fieldset>
      <div className="flex flex-wrap justify-end gap-3 border-t pt-6">
        {event?.status === "draft" && (
          <AlertDialog>
            <AlertDialogTrigger
              className="mr-auto"
              disabled={pending}
              render={<Button type="button" variant="destructive" />}
            >
              Delete draft
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete draft?</AlertDialogTitle>
                <AlertDialogDescription>
                  Permanently delete “{event.name}” and its unpaid applications
                  and bookings. This can&apos;t be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {state.error && <FieldError>{state.error}</FieldError>}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  type="submit"
                  form="event-form"
                  name="intent"
                  value="delete"
                  variant="destructive"
                  disabled={pending}
                  formNoValidate
                >
                  {pending ? "Deleting…" : "Delete draft"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <Button
          nativeButton={false}
          variant="ghost"
          disabled={pending}
          render={<Link href="/events" />}
        >
          Cancel
        </Button>
        {isDraft && (
          <Button
            type="submit"
            name="status"
            value="draft"
            variant="outline"
            disabled={pending}
            formNoValidate
          >
            Save draft
          </Button>
        )}
        <Button
          type="submit"
          name={isDraft ? "status" : undefined}
          value={isDraft ? "open" : undefined}
          disabled={pending}
        >
          {pending
            ? "Saving…"
            : !event
              ? "Create event"
              : isDraft
                ? "Open event"
                : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
