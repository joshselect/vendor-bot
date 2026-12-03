"use client";

import { getPaymentClaims, reviewPayment } from "@/actions/payments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn, usd, paymentLabels } from "@/lib/utils";
import { parseMoney } from "@/lib/vendor-answers";
import { useActionState, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon, ReceiptIcon, XIcon } from "@phosphor-icons/react";

type Claim = Awaited<ReturnType<typeof getPaymentClaims>>[number];

function ReviewForm({ row }: { row: Claim }) {
  const [state, action, pending] = useActionState(
    reviewPayment.bind(null, row.claim.id),
    { error: "" },
  );
  const [rejecting, setRejecting] = useState(false);
  const [amount, setAmount] = useState("");
  const [receivingAccount, setReceivingAccount] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [note, setNote] = useState("");
  const amountCents = parseMoney(amount);
  const balance = Math.max(0, row.booking.feeCents - row.paidCents);
  return (
    <form
      action={action}
      className="space-y-5 border-t pt-5"
      aria-busy={pending}
    >
      {row.claim.status === "pending" && (
        <fieldset disabled={pending}>
          <div className="flex min-h-56 flex-col items-start gap-5">
            {rejecting ? (
              <Field>
                <FieldLabel htmlFor="rejection-reason">
                  Reason sent to vendor
                </FieldLabel>
                <Textarea
                  id="rejection-reason"
                  name="note"
                  maxLength={4000}
                  required
                />
              </Field>
            ) : (
              <>
                <Field>
                  <FieldLabel htmlFor="received-amount">
                    Amount received (USD)
                  </FieldLabel>
                  <Input
                    id="received-amount"
                    name="amount"
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    required
                  />
                </Field>
                <input
                  type="hidden"
                  name="receivingAccount"
                  value={receivingAccount}
                />
                <input
                  type="hidden"
                  name="transactionId"
                  value={transactionId}
                />
                <input type="hidden" name="note" value={note} />
                <Sheet>
                  <SheetTrigger
                    disabled={pending}
                    render={
                      <Button type="button" variant="outline" size="sm" />
                    }
                  >
                    <ReceiptIcon aria-hidden="true" />
                    Add payment details
                  </SheetTrigger>
                  <SheetContent className="overflow-y-auto">
                    <SheetHeader>
                      <SheetTitle>Payment details</SheetTitle>
                    </SheetHeader>
                    <div className="space-y-4 px-6 pb-6">
                      <Field>
                        <FieldLabel htmlFor="receiving-account">
                          Receiving account
                        </FieldLabel>
                        <Input
                          id="receiving-account"
                          value={receivingAccount}
                          onChange={(event) =>
                            setReceivingAccount(event.target.value)
                          }
                        />
                        <FieldDescription>
                          The team account that received this payment.
                        </FieldDescription>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="transaction-id">
                          Transaction ID
                        </FieldLabel>
                        <Input
                          id="transaction-id"
                          value={transactionId}
                          onChange={(event) =>
                            setTransactionId(event.target.value)
                          }
                        />
                        <FieldDescription>
                          Used with the receiving account to catch duplicates.
                        </FieldDescription>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="payment-note">
                          Internal note
                        </FieldLabel>
                        <Textarea
                          id="payment-note"
                          value={note}
                          onChange={(event) => setNote(event.target.value)}
                          maxLength={4000}
                        />
                      </Field>
                      <SheetClose render={<Button type="button" />}>
                        Done
                      </SheetClose>
                    </div>
                  </SheetContent>
                </Sheet>
                <p className="min-h-5 text-sm" aria-live="polite">
                  {amountCents !== null && amountCents > 0 && (
                    <>
                      {row.booking.status === "confirmed"
                        ? "Booking confirmed."
                        : amountCents >= balance
                          ? "Confirms booking."
                          : `${usd.format((balance - amountCents) / 100)} remains due.`}
                    </>
                  )}
                </p>
              </>
            )}
            <div
              key={rejecting ? "reject" : "verify"}
              className="mt-auto flex flex-wrap items-center gap-3"
            >
              {rejecting ? (
                <>
                  <Button
                    type="submit"
                    name="intent"
                    value="reject"
                    variant="destructive"
                  >
                    {pending ? "Rejecting…" : "Reject and notify vendor"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setRejecting(false)}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <Button type="submit" name="intent" value="verify">
                    {pending ? "Saving…" : "Confirm payment received"}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setRejecting(true)}
                  >
                    Reject…
                  </Button>
                </>
              )}
            </div>
          </div>
        </fieldset>
      )}
      {state.error && <FieldError>{state.error}</FieldError>}
      {row.claim.status !== "pending" && (
        <div className="space-y-3 text-sm">
          {row.payment && (
            <>
              <p className="font-medium">
                Recorded {usd.format(row.payment.amountCents / 100)}
              </p>
              {row.payment.receivingAccount && (
                <p>Receiving account: {row.payment.receivingAccount}</p>
              )}
              {row.payment.externalTransactionId && (
                <p>Transaction ID: {row.payment.externalTransactionId}</p>
              )}
            </>
          )}
          <p className="text-muted-foreground">
            Reviewed{" "}
            {row.claim.reviewedAt?.toLocaleString("en-US", {
              timeZone: row.event.timezone,
            })}
            {row.claim.reviewNote && ` · ${row.claim.reviewNote}`}
          </p>
        </div>
      )}
    </form>
  );
}

export function PaymentReview({
  rows,
  eventId,
}: {
  rows: Awaited<ReturnType<typeof getPaymentClaims>>;
  eventId?: string;
}) {
  const pathname = usePathname();
  const selected = rows.find((row) => pathname === `/payments/${row.claim.id}`);
  const [tab, setTab] = useState(selected?.claim.status ?? "pending");
  const activeStatus = selected?.claim.status ?? tab;
  const [search, setSearch] = useState("");
  const filtered = rows.filter((row) =>
    `${row.vendor.vendorCode} ${row.vendor.shopName} ${row.vendor.firstName} ${row.vendor.lastName} ${row.claim.payerName ?? ""} ${row.claim.payerHandle ?? ""}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const eventQuery = eventId ? `?event=${eventId}` : "";
  const groups = [
    { value: "pending", label: "Pending" },
    { value: "verified", label: "Verified" },
    { value: "rejected", label: "Rejected" },
  ];
  const attachment = selected?.message?.attachments[0];
  const source =
    selected?.conversation && selected.message?.externalMessageId && attachment
      ? `/api/conversations/${selected.conversation.externalConversationId}/messages/${selected.message.externalMessageId}/attachments/${attachment.fileId}`
      : null;
  return (
    <div className="grid min-h-0 min-w-0 flex-1 lg:grid-cols-[320px_minmax(0,1fr)]">
      <section
        className={cn(
          "min-h-0 min-w-0 flex-col border-r p-6",
          selected ? "hidden lg:flex" : "flex",
        )}
      >
        <Input
          className="mb-5 shrink-0"
          type="search"
          placeholder="Search name or vendor ID"
          aria-label="Search payment claims"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Tabs
          value={activeStatus}
          onValueChange={(value) => {
            setTab(value as Claim["claim"]["status"]);
            if (selected)
              window.history.pushState(null, "", `/payments${eventQuery}`);
          }}
          data-horizontal=""
          className="min-h-0 flex-1"
        >
          <TabsList variant="line" className="mb-3 w-full shrink-0">
            {groups.map((group) => (
              <TabsTrigger
                key={group.value}
                value={group.value}
                className="data-active:font-semibold data-active:text-primary after:bg-primary"
              >
                {group.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {groups.map((group) => (
            <TabsContent
              key={group.value}
              value={group.value}
              className="min-h-0 overflow-y-auto"
            >
              <nav aria-label={`${group.label} payment claims`}>
                {filtered
                  .filter((row) => row.claim.status === group.value)
                  .map((row) => (
                    <Link
                      key={row.claim.id}
                      href={`/payments/${row.claim.id}${eventQuery}`}
                      onNavigate={(event) => {
                        event.preventDefault();
                        setTab(row.claim.status);
                        window.history.pushState(
                          null,
                          "",
                          `/payments/${row.claim.id}${eventQuery}`,
                        );
                      }}
                      aria-current={
                        row.claim.id === selected?.claim.id ? "page" : undefined
                      }
                      className={cn(
                        "block border-b p-5 hover:bg-sidebar-accent",
                        selected?.claim.id === row.claim.id && "bg-primary/5",
                      )}
                    >
                      <p className="font-semibold">
                        {row.vendor.shopName ||
                          `${row.vendor.firstName} ${row.vendor.lastName}`}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {row.event.name}
                      </p>
                      <p className="mt-3 text-sm">
                        {usd.format(row.claim.claimedAmountCents / 100)} ·{" "}
                        {paymentLabels[row.claim.method]}
                      </p>
                    </Link>
                  ))}
                {!filtered.some((row) => row.claim.status === group.value) && (
                  <p className="py-10 text-sm text-muted-foreground">
                    {search.trim()
                      ? "No claims match this search."
                      : `No ${group.label.toLowerCase()} claims.`}
                  </p>
                )}
              </nav>
            </TabsContent>
          ))}
        </Tabs>
      </section>
      <section
        aria-label="Payment claim details"
        className={cn(
          "min-h-0 min-w-0 space-y-6 overflow-y-auto bg-sidebar-accent/50 p-6 lg:p-8",
          !selected && "hidden lg:block",
        )}
      >
        {selected ? (
          <>
            <header className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-xl font-semibold break-words">
                  {selected.vendor.shopName ||
                    `${selected.vendor.firstName} ${selected.vendor.lastName}`}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {selected.event.name} · {selected.booking.spots}{" "}
                  {selected.booking.spots === 1 ? "spot" : "spots"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge
                  variant="secondary"
                  className={cn("capitalize", {
                    "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200":
                      selected.claim.status === "pending",
                    "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200":
                      selected.claim.status === "verified",
                    "bg-destructive/10 text-destructive dark:bg-destructive/20":
                      selected.claim.status === "rejected",
                  })}
                >
                  {selected.claim.status}
                </Badge>
                <Button
                  nativeButton={false}
                  variant="ghost"
                  size="icon"
                  aria-label="Close claim"
                  render={
                    <Link
                      href={`/payments${eventQuery}`}
                      onNavigate={(event) => {
                        event.preventDefault();
                        setTab(selected.claim.status);
                        window.history.pushState(
                          null,
                          "",
                          `/payments${eventQuery}`,
                        );
                      }}
                    />
                  }
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </div>
            </header>
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(200px,1fr)_minmax(280px,1fr)]">
              <div className="flex min-h-72 items-center justify-center rounded-lg bg-sidebar-accent p-4 xl:sticky xl:top-0">
                {source ? (
                  <a href={source} className="block w-full">
                    <Image
                      src={`${source}?preview=1`}
                      alt="Submitted payment screenshot"
                      unoptimized
                      width={400}
                      height={480}
                      className="max-h-[60dvh] w-full object-contain"
                    />
                  </a>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No screenshot attached.
                  </p>
                )}
              </div>
              <div className="min-w-0 space-y-5">
                <dl className="space-y-3 text-sm">
                  {[
                    [
                      "Vendor claims",
                      `${usd.format(selected.claim.claimedAmountCents / 100)} · ${paymentLabels[selected.claim.method]}`,
                    ],
                    [
                      "Booking fee",
                      usd.format(selected.booking.feeCents / 100),
                    ],
                    ["Paid", usd.format(selected.paidCents / 100)],
                    [
                      "Balance due",
                      usd.format(
                        Math.max(
                          0,
                          selected.booking.feeCents - selected.paidCents,
                        ) / 100,
                      ),
                    ],
                    ...(selected.claim.payerName
                      ? [["Payer", selected.claim.payerName]]
                      : []),
                    ...(selected.claim.payerHandle
                      ? [["Payment handle", selected.claim.payerHandle]]
                      : []),
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="min-w-0 text-right font-medium break-words">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <ReviewForm key={selected.claim.id} row={selected} />
                <div className="space-y-3 border-t pt-4 text-sm">
                  <p className="text-muted-foreground">
                    {selected.vendor.vendorCode} · Submitted{" "}
                    {selected.claim.createdAt.toLocaleString("en-US", {
                      timeZone: selected.event.timezone,
                    })}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<Link href={`/vendors/${selected.vendor.id}`} />}
                    >
                      View vendor
                      <ArrowRightIcon aria-hidden="true" />
                    </Button>
                    {selected.conversation && (
                      <Button
                        nativeButton={false}
                        variant="outline"
                        size="sm"
                        render={
                          <Link
                            href={`/conversations/${selected.conversation.externalConversationId}`}
                          />
                        }
                      >
                        Open conversation
                        <ArrowRightIcon aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="grid h-full place-items-center">
            <p className="text-muted-foreground">
              {rows.length
                ? "Select a payment claim to review."
                : "No payment claims yet."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
