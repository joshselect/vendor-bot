"use client";

import { getBookingPayments, recordBookingPayment } from "@/actions/payments";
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
import { usd, paymentLabels, paymentOptions } from "@/lib/utils";
import { useActionState, useState } from "react";

export function BookingPayments({
  bookingId,
  ledger,
  timezone,
}: {
  bookingId: string;
  ledger: Awaited<ReturnType<typeof getBookingPayments>>;
  timezone: string;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(
    recordBookingPayment.bind(null, bookingId),
    { error: "" },
  );
  return (
    <section id="payments" className="max-w-3xl space-y-5 border-t pt-7">
      <h2 className="text-xl font-semibold">Payments</h2>
      <ol className="divide-y">
        {ledger.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-wrap justify-between gap-3 py-4"
          >
            <div>
              <p className="text-sm capitalize">
                {entry.kind} · {paymentLabels[entry.method]}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {entry.occurredAt.toLocaleString("en-US", {
                  timeZone: timezone,
                })}{" "}
                · {entry.recordedBy}
              </p>
            </div>
            <p className="font-medium">
              {entry.kind === "refund" && "−"}
              {usd.format(entry.amountCents / 100)}
            </p>
          </li>
        ))}
      </ol>
      <form action={action} className="space-y-5" aria-busy={pending}>
        <input type="hidden" name="requestId" value={requestId} />
        <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="payment-kind">Record</FieldLabel>
            <Select
              name="kind"
              defaultValue="payment"
              items={[
                { value: "payment", label: "Payment received" },
                { value: "refund", label: "Refund sent" },
              ]}
            >
              <SelectTrigger id="payment-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="payment">Payment received</SelectItem>
                <SelectItem value="refund">Refund sent</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="ledger-method">Method</FieldLabel>
            <Select name="method" required items={paymentOptions}>
              <SelectTrigger id="ledger-method">
                <SelectValue placeholder="Choose method" />
              </SelectTrigger>
              <SelectContent>
                {paymentOptions.map(({ value, label }) => (
                  <SelectItem value={value} key={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="ledger-amount">Amount (USD)</FieldLabel>
            <Input
              name="amount"
              id="ledger-amount"
              inputMode="decimal"
              required
            />
          </Field>
        </fieldset>
        {state.error && <FieldError>{state.error}</FieldError>}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Record transaction"}
        </Button>
      </form>
    </section>
  );
}
