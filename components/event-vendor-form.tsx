"use client";

import { saveEventVendor } from "@/actions/events";
import type { getEvent, getEventRoster } from "@/actions/events";
import type { getVendors } from "@/actions/vendors";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxList,
  ComboboxItem,
} from "@/components/ui/combobox";
import {
  Field,
  FieldLabel,
  FieldGroup,
  FieldError,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import Link from "next/link";
import { useActionState } from "react";

export function EventVendorForm({
  event,
  vendors,
  booking,
}: {
  event: NonNullable<Awaited<ReturnType<typeof getEvent>>>;
  vendors: Awaited<ReturnType<typeof getVendors>>;
  booking?: Awaited<ReturnType<typeof getEventRoster>>[number];
}) {
  const [state, action, pending] = useActionState(
    saveEventVendor.bind(null, event.id, booking?.vendorId ?? null),
    {
      error: "",
      values: booking
        ? {
            vendorId: booking.vendorId,
            spots: booking.spots?.toString() ?? "",
            fee:
              booking.feeCents === null
                ? ""
                : (booking.feeCents / 100).toFixed(2),
            status:
              booking.bookingStatus === "held" ||
              booking.bookingStatus === "confirmed"
                ? booking.bookingStatus
                : "",
          }
        : {
            spots: "1",
            fee:
              event.defaultFeeCents === null
                ? ""
                : (event.defaultFeeCents / 100).toFixed(2),
            status: "confirmed",
          },
    },
  );
  return (
    <form
      action={action}
      aria-busy={pending}
      className="flex max-w-xl flex-col gap-7"
    >
      {state.error && <FieldError>{state.error}</FieldError>}
      <fieldset disabled={pending}>
        <legend className="sr-only">Booking details</legend>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="vendorId">Vendor</FieldLabel>
            {booking ? (
              <Input
                id="vendorId"
                readOnly
                value={`${booking.shopName ? `${booking.shopName} · ` : ""}${booking.firstName} ${booking.lastName}`}
              />
            ) : (
              <Combobox
                items={vendors}
                name="vendorId"
                defaultValue={
                  vendors.find(
                    (vendor) => vendor.id === state.values.vendorId,
                  ) ?? null
                }
                itemToStringValue={(vendor) => vendor.id}
                itemToStringLabel={(vendor) =>
                  `${vendor.shopName ? `${vendor.shopName} · ` : ""}${vendor.firstName} ${vendor.lastName}`
                }
              >
                <ComboboxInput
                  id="vendorId"
                  placeholder="Search vendors"
                  required
                />
                <ComboboxContent>
                  <ComboboxEmpty>No vendors found.</ComboboxEmpty>
                  <ComboboxList>
                    {(vendor) => (
                      <ComboboxItem key={vendor.id} value={vendor}>
                        {vendor.shopName ? `${vendor.shopName} · ` : ""}
                        {vendor.firstName} {vendor.lastName}
                      </ComboboxItem>
                    )}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="spots">Spots</FieldLabel>
            <Input
              id="spots"
              name="spots"
              type="number"
              min="1"
              max={event.totalSpots!}
              step="1"
              defaultValue={state.values.spots}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="fee">Booking fee (USD)</FieldLabel>
            <Input
              id="fee"
              name="fee"
              type="number"
              min="0"
              max="21474836.47"
              step="0.01"
              defaultValue={state.values.fee}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="status">Booking state</FieldLabel>
            <Select
              name="status"
              defaultValue={state.values.status || undefined}
              required
              items={[
                { value: "held", label: "Held" },
                { value: "confirmed", label: "Confirmed" },
                ...(booking ? [{ value: "canceled", label: "Canceled" }] : []),
              ]}
            >
              <SelectTrigger id="status">
                <SelectValue placeholder="Choose booking state" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="held">Held</SelectItem>
                <SelectItem value="confirmed">Confirmed</SelectItem>
                {booking && <SelectItem value="canceled">Canceled</SelectItem>}
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
      </fieldset>
      <div className="flex justify-end gap-3 border-t pt-6">
        <Button
          nativeButton={false}
          variant="ghost"
          disabled={pending}
          render={<Link href={`/events/${event.id}`} />}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : booking ? "Save changes" : "Add vendor"}
        </Button>
      </div>
    </form>
  );
}
