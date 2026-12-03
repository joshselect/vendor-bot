"use client";

import { createPaymentClaim } from "@/actions/payments";
import type { getVendorHistory } from "@/actions/vendors";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActionState } from "react";
import Link from "next/link";
import { paymentOptions } from "@/lib/utils";

const claimMethods = paymentOptions.filter(
  ({ value }) => value !== "cash" && value !== "other",
);

export function ConversationPaymentClaim({
  chatId,
  messageId,
  history,
}: {
  chatId: string;
  messageId: string;
  history: Awaited<ReturnType<typeof getVendorHistory>>;
}) {
  const [state, action, pending] = useActionState(
    createPaymentClaim.bind(null, chatId, messageId),
    { error: "", claimId: "" },
  );
  const bookings = history.filter(
    (row) =>
      row.bookingId &&
      row.eventStatus !== "draft" &&
      (row.bookingStatus === "held" || row.bookingStatus === "confirmed"),
  );
  if (state.claimId)
    return (
      <Button
        nativeButton={false}
        render={<Link href={`/payments/${state.claimId}`} />}
      >
        Review payment
      </Button>
    );
  return (
    <section className="space-y-4 border-t pt-5">
      <h3 className="font-semibold">Payment claim</h3>
      <form action={action} className="space-y-4" aria-busy={pending}>
        <fieldset disabled={pending} className="space-y-4">
          <Field>
            <FieldLabel htmlFor="claim-booking">Booking</FieldLabel>
            <Select
              name="bookingId"
              required
              items={bookings.map((row) => ({
                value: row.bookingId!,
                label: row.name,
              }))}
            >
              <SelectTrigger id="claim-booking">
                <SelectValue placeholder="Choose event" />
              </SelectTrigger>
              <SelectContent>
                {bookings.map((row) => (
                  <SelectItem key={row.bookingId} value={row.bookingId!}>
                    {row.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="claim-method">Payment method</FieldLabel>
            <Select name="method" required items={claimMethods}>
              <SelectTrigger id="claim-method">
                <SelectValue placeholder="Choose method" />
              </SelectTrigger>
              <SelectContent>
                {claimMethods.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="claim-amount">Claimed amount (USD)</FieldLabel>
            <Input
              id="claim-amount"
              name="amount"
              inputMode="decimal"
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="payer-name">Payer name</FieldLabel>
            <Input id="payer-name" name="payerName" />
          </Field>
          <Field>
            <FieldLabel htmlFor="payer-handle">Payer handle</FieldLabel>
            <Input id="payer-handle" name="payerHandle" />
          </Field>
        </fieldset>
        {state.error && <FieldError>{state.error}</FieldError>}
        <Button type="submit" disabled={pending || !bookings.length}>
          {pending ? "Saving…" : "Create claim"}
        </Button>
      </form>
    </section>
  );
}
