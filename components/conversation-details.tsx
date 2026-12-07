import type { getConversation } from "@/actions/conversations";
import type { getVendorHistory } from "@/actions/vendors";
import { ConversationVendorMatch } from "@/components/conversation-vendor-match";
import { ConversationPaymentClaim } from "@/components/conversation-payment-claim";
import { ConversationFollowUp } from "@/components/conversation-follow-up";
import { Button } from "@/components/ui/button";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { usd } from "@/lib/utils";
import Link from "next/link";

export function ConversationDetails({
  conversation,
  history,
  paymentMessage,
}: {
  conversation: Awaited<ReturnType<typeof getConversation>>;
  history: Awaited<ReturnType<typeof getVendorHistory>>;
  paymentMessage?: string;
}) {
  const vendor = conversation.vendor;
  const current = history.filter(
    (entry) =>
      entry.applicationStatus === "approved" &&
      entry.eventStatus !== "completed" &&
      entry.eventStatus !== "canceled",
  );
  const previous = history.filter((entry) => !current.includes(entry));
  return (
    <div className="space-y-7">
      {vendor ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">{conversation.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {vendor.firstName} {vendor.lastName} · {vendor.vendorCode}
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            {[
              vendor.categories.join(", "),
              [vendor.city, vendor.region].filter(Boolean).join(", "),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Phone</dt>
              <dd className="mt-1">
                <a href={`tel:${conversation.handle}`}>{conversation.handle}</a>
              </dd>
            </div>
            {vendor.email && (
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="mt-1 wrap-anywhere">
                  <a href={`mailto:${vendor.email}`}>{vendor.email}</a>
                </dd>
              </div>
            )}
            {vendor.instagram && (
              <div>
                <dt className="text-xs text-muted-foreground">Instagram</dt>
                <dd className="mt-1">
                  <a
                    href={`https://www.instagram.com/${vendor.instagram.replace(/^@/, "")}/`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    @{vendor.instagram.replace(/^@/, "")}
                  </a>
                </dd>
              </div>
            )}
          </dl>
          <Button
            nativeButton={false}
            variant="outline"
            size="sm"
            render={<Link href={`/vendors/${vendor.id}`} />}
          >
            View vendor
            <ArrowRightIcon />
          </Button>
        </section>
      ) : (
        <section className="space-y-4">
          <p className="text-sm">{conversation.handle}</p>
          <ConversationVendorMatch
            chatId={conversation.id}
            vendors={conversation.vendorChoices}
          />
        </section>
      )}
      {vendor && paymentMessage && (
        <ConversationPaymentClaim
          key={paymentMessage}
          chatId={conversation.id}
          messageId={paymentMessage}
          history={history}
        />
      )}
      {vendor && (
        <section className="space-y-4 border-t pt-6">
          <h2 className="font-semibold">Current approvals</h2>
          {!current.length && (
            <p className="text-sm text-muted-foreground">
              No current approved events.
            </p>
          )}
          {current.map((entry) => (
            <EventDetails
              key={entry.eventId}
              entry={entry}
              vendorId={vendor.id}
            />
          ))}
        </section>
      )}
      {vendor && previous.length > 0 && (
        <details className="border-t pt-6">
          <summary className="cursor-pointer text-sm font-semibold">
            Event history ({previous.length})
          </summary>
          <div className="mt-5 space-y-6">
            {previous.map((entry) => (
              <EventDetails
                key={entry.eventId}
                entry={entry}
                vendorId={vendor.id}
              />
            ))}
          </div>
        </details>
      )}
      <div>
        <ConversationFollowUp
          chatId={conversation.id}
          date={
            conversation.followUpAt
              ? new Intl.DateTimeFormat("en-CA", {
                  timeZone: "America/New_York",
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }).format(conversation.followUpAt)
              : ""
          }
        />
      </div>
    </div>
  );
}

function EventDetails({
  entry,
  vendorId,
}: {
  entry: Awaited<ReturnType<typeof getVendorHistory>>[number];
  vendorId: string;
}) {
  return (
    <section className="space-y-3 border-b pb-5 last:border-0 last:pb-0">
      <div>
        <Link
          className="font-semibold hover:underline"
          href={`/events/${entry.eventId}`}
        >
          {entry.name}
        </Link>
        <p className="mt-1 text-xs text-muted-foreground">
          {entry.startsAt
            ? `${new Intl.DateTimeFormat("en-US", { timeZone: entry.timezone, dateStyle: "medium", timeStyle: "short" }).format(entry.startsAt)} (${entry.timezone})`
            : "Date not set"}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Application</dt>
          <dd className="mt-1 capitalize">
            {entry.applicationStatus.replaceAll("_", " ")}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Booking</dt>
          <dd className="mt-1 capitalize">
            {entry.bookingStatus ?? "Not booked"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Spots</dt>
          <dd className="mt-1">{entry.spots ?? "Not booked"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Fee</dt>
          <dd className="mt-1 tabular-nums">
            {entry.feeCents === null
              ? "Not set"
              : usd.format(entry.feeCents / 100)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Paid</dt>
          <dd className="mt-1 tabular-nums">
            {usd.format(entry.paidCents / 100)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Balance due</dt>
          <dd className="mt-1 font-semibold tabular-nums">
            {entry.feeCents === null
              ? "Not set"
              : usd.format(Math.max(0, entry.feeCents - entry.paidCents) / 100)}
          </dd>
        </div>
      </dl>
      {entry.bookingStatus && entry.eventStatus !== "draft" && (
        <Button
          nativeButton={false}
          variant="outline"
          size="sm"
          render={
            <Link href={`/events/${entry.eventId}/vendors/${vendorId}/edit`} />
          }
        >
          Edit booking
          <ArrowRightIcon />
        </Button>
      )}
    </section>
  );
}
