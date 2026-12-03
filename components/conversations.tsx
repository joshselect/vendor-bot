import { getConversation, getConversationInbox } from "@/actions/conversations";
import { getVendorHistory } from "@/actions/vendors";
import { ConversationReply } from "@/components/conversation-reply";
import { ConversationInbox } from "@/components/conversation-inbox";
import { ConversationVendorMatch } from "@/components/conversation-vendor-match";
import { ConversationPaymentClaim } from "@/components/conversation-payment-claim";
import { ConversationFollowUp } from "@/components/conversation-follow-up";
import { H2 } from "@/components/typography";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ChecksIcon,
  ClockIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import { cn, usd } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import type { WhatsappBusinessMessageContent } from "@photon-ai/api";

function MessageBody({
  content,
  chatId,
  messageId,
}: {
  content: WhatsappBusinessMessageContent;
  chatId: string;
  messageId: string;
}) {
  if (content.type === "group")
    return (
      <div className="space-y-2">
        {content.parts.map((part, index) => (
          <MessageBody
            key={index}
            content={part}
            chatId={chatId}
            messageId={messageId}
          />
        ))}
      </div>
    );
  if (content.type === "text" || content.type === "text.update")
    return (
      <p className="whitespace-pre-wrap wrap-break-word">{content.text}</p>
    );
  if (content.type === "attachment" || content.type === "voice")
    return (
      <a
        className="underline"
        href={`/api/conversations/${chatId}/messages/${messageId}/attachments/${content.attachmentId}`}
        download
      >
        {content.type === "voice"
          ? "Download voice message"
          : "Download attachment"}
      </a>
    );
  return (
    <p>
      {content.type === "message.delete"
        ? "Message deleted"
        : "Conversation activity"}
    </p>
  );
}

export async function Conversations({
  chatId,
  cursor,
  older,
  paymentMessage,
}: {
  chatId?: string;
  cursor?: string;
  older?: string;
  paymentMessage?: string;
}) {
  const [inbox, conversation] = await Promise.all([
    getConversationInbox(cursor),
    chatId ? getConversation(chatId, older) : null,
  ]);
  const history = conversation?.vendor
    ? await getVendorHistory(conversation.vendor.id)
    : [];
  const vendor = conversation?.vendor;
  return (
    <div className="-m-8 flex min-h-dvh min-w-0 flex-col lg:h-dvh lg:min-h-0 lg:overflow-hidden">
      {!conversation && (
        <header className="flex h-25 shrink-0 items-center justify-between border-b px-9">
          <H2>Conversations</H2>
        </header>
      )}
      <div
        className={cn(
          "grid min-h-0 flex-1",
          conversation
            ? paymentMessage
              ? "lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[300px_minmax(0,1fr)_320px]"
              : "lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_300px]"
            : "lg:grid-cols-[minmax(300px,460px)_minmax(0,1fr)]",
        )}
      >
        <aside
          className={cn(
            "min-h-0 min-w-0 border-r",
            conversation &&
              (paymentMessage ? "hidden xl:block" : "hidden lg:block"),
          )}
        >
          <ConversationInbox inbox={inbox} chatId={chatId} />
        </aside>
        {conversation ? (
          <>
            <section
              className="flex h-dvh min-h-0 min-w-0 flex-col lg:h-auto"
              aria-label="Conversation"
            >
              <header className="flex h-22 shrink-0 items-center justify-between gap-3 border-b px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <Link
                    className="lg:hidden"
                    href="/conversations"
                    aria-label="Back to conversations"
                  >
                    <ArrowLeftIcon className="size-5" />
                  </Link>
                  <div className="min-w-0">
                    <h1 className="truncate text-lg font-semibold">
                      {conversation.title}
                    </h1>
                    <p className="mt-1 truncate text-[13px] text-muted-foreground">
                      {conversation.handle}
                    </p>
                  </div>
                </div>
              </header>
              <ol
                className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-6"
                aria-label="Message history"
              >
                {(older || conversation.nextPageToken) && (
                  <li className="flex justify-center gap-4 text-xs text-primary">
                    {older && (
                      <Link
                        className="hover:underline"
                        href={`/conversations/${chatId}`}
                      >
                        Latest messages
                      </Link>
                    )}
                    {conversation.nextPageToken && (
                      <Link
                        className="hover:underline"
                        href={`/conversations/${chatId}?older=${encodeURIComponent(conversation.nextPageToken)}`}
                      >
                        Older messages
                      </Link>
                    )}
                  </li>
                )}
                {conversation.messages.map((message, index) => {
                  const outgoing =
                    message.sentBy.platform === "whatsapp_business" &&
                    message.sentBy.id === conversation.senderId;
                  const deliveryLabel = {
                    received: "Received",
                    dispatched: "Sending",
                    accepted: "Sent",
                    delivered: "Delivered",
                    failed: "Failed",
                  }[message.status];
                  const deleted = conversation.deletedMessageIds.includes(
                    message.id,
                  );
                  const day = new Date(message.createdAt).toLocaleDateString(
                    "en-US",
                    { timeZone: "America/New_York", dateStyle: "medium" },
                  );
                  const previous = conversation.messages[index - 1];
                  const previousDay = previous
                    ? new Date(previous.createdAt).toLocaleDateString("en-US", {
                        timeZone: "America/New_York",
                        dateStyle: "medium",
                      })
                    : null;
                  const bubble = (
                    <div
                      className={cn(
                        "max-w-[min(85%,420px)] rounded-[14px] px-4.5 py-4 text-sm leading-5.5",
                        outgoing
                          ? "rounded-br-[3px] bg-primary/10"
                          : "rounded-bl-[3px] bg-sidebar-accent",
                      )}
                    >
                      {deleted ? (
                        <p className="italic text-muted-foreground">
                          Message deleted
                        </p>
                      ) : (
                        <MessageBody
                          content={message.content}
                          chatId={conversation.id}
                          messageId={message.id}
                        />
                      )}
                      <p
                        className={cn(
                          "mt-2 text-[11px] leading-4 text-muted-foreground",
                          outgoing ? "text-right" : "text-left",
                        )}
                      >
                        {outgoing ? "SELECT" : conversation.title} ·{" "}
                        <time dateTime={message.createdAt}>
                          {new Date(message.createdAt).toLocaleTimeString(
                            "en-US",
                            {
                              timeZone: "America/New_York",
                              hour: "numeric",
                              minute: "2-digit",
                            },
                          )}
                        </time>
                        {outgoing && !deleted && (
                          <span
                            className={cn(
                              "ml-1.5 inline-flex align-middle",
                              message.status === "failed" && "text-destructive",
                            )}
                            role="img"
                            aria-label={deliveryLabel}
                            title={deliveryLabel}
                          >
                            {message.status === "delivered" ? (
                              <ChecksIcon className="size-3.5" />
                            ) : message.status === "accepted" ? (
                              <CheckIcon className="size-3.5" />
                            ) : message.status === "failed" ? (
                              <WarningCircleIcon className="size-3.5" />
                            ) : (
                              <ClockIcon className="size-3.5" />
                            )}
                          </span>
                        )}
                      </p>
                      {!outgoing &&
                        vendor &&
                        (message.content.type === "attachment" ||
                          message.content.type === "group") && (
                          <Link
                            className="mt-2 inline-block text-xs text-primary hover:underline"
                            href={`/conversations/${conversation.id}?payment=${message.id}${older ? `&older=${encodeURIComponent(older)}` : ""}#payment-claim`}
                          >
                            Create payment claim
                          </Link>
                        )}
                    </div>
                  );
                  return (
                    <li key={message.id}>
                      {day !== previousDay && (
                        <p className="mb-5 text-center text-xs text-muted-foreground">
                          {day}
                        </p>
                      )}
                      <div
                        className={cn(
                          "flex",
                          outgoing ? "justify-end" : "justify-start",
                        )}
                      >
                        {bubble}
                      </div>
                    </li>
                  );
                })}
                {conversation.messages.length === 0 && (
                  <li className="text-center text-sm text-muted-foreground">
                    No messages yet.
                  </li>
                )}
              </ol>
              <ConversationReply
                key={conversation.id}
                chatId={conversation.id}
              />
            </section>
            <aside
              className={cn(
                "space-y-6 overflow-y-auto border-l bg-sidebar-accent/50 p-6",
                paymentMessage ? "block" : "hidden xl:block",
              )}
              aria-label="Contact and event details"
            >
              {vendor &&
                paymentMessage &&
                conversation.messages.some(
                  (message) =>
                    message.id === paymentMessage &&
                    message.sentBy.platform === "whatsapp_business" &&
                    message.sentBy.id !== conversation.senderId,
                ) && (
                  <ConversationPaymentClaim
                    key={paymentMessage}
                    chatId={conversation.id}
                    messageId={paymentMessage}
                    history={history}
                  />
                )}
              <div className="space-y-3">
                <span
                  aria-hidden="true"
                  className="flex size-12 items-center justify-center rounded-full bg-primary/5 text-sm text-primary"
                >
                  {conversation.title
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join("")
                    .toUpperCase()}
                </span>
                <h2 className="text-lg font-semibold">{conversation.title}</h2>
                {vendor ? (
                  <>
                    <p className="text-[13px] leading-5 text-muted-foreground">
                      {[
                        vendor.categories.join(", "),
                        [vendor.city, vendor.region].filter(Boolean).join(", "),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={<Link href={`/vendors/${vendor.id}`} />}
                    >
                      View vendor
                      <ArrowRightIcon aria-hidden="true" />
                    </Button>
                  </>
                ) : (
                  <ConversationVendorMatch
                    chatId={conversation.id}
                    vendors={conversation.vendorChoices}
                  />
                )}
              </div>
              <dl className="space-y-3 border-t pt-5 text-[13px]">
                <div>
                  <dt className="text-muted-foreground">Phone</dt>
                  <dd className="mt-1">{conversation.handle}</dd>
                </div>
                {vendor?.email && (
                  <div>
                    <dt className="text-muted-foreground">Email</dt>
                    <dd className="mt-1 break-all">{vendor.email}</dd>
                  </div>
                )}
              </dl>
              {history.map((entry) => (
                <section
                  key={entry.eventId}
                  className="space-y-4 border-t pt-5"
                >
                  <Link
                    className="text-sm font-semibold hover:underline"
                    href={`/events/${entry.eventId}`}
                  >
                    {entry.name}
                  </Link>
                  <dl className="space-y-3 text-[13px]">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Application</dt>
                      <dd className="capitalize">
                        {entry.applicationStatus.replaceAll("_", " ")}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Booking</dt>
                      <dd className="capitalize">
                        {entry.bookingStatus ?? "Not booked"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Spots</dt>
                      <dd>{entry.spots ?? "Not booked"}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Fee</dt>
                      <dd>
                        {entry.feeCents === null
                          ? "Not set"
                          : usd.format(entry.feeCents / 100)}
                      </dd>
                    </div>
                  </dl>
                  {entry.bookingStatus && entry.eventStatus !== "draft" && (
                    <Button
                      nativeButton={false}
                      variant="outline"
                      size="sm"
                      render={
                        <Link
                          href={`/events/${entry.eventId}/vendors/${vendor!.id}/edit`}
                        />
                      }
                    >
                      Edit booking
                      <ArrowRightIcon aria-hidden="true" />
                    </Button>
                  )}
                </section>
              ))}
              {vendor && history.length === 0 && (
                <p className="border-t pt-5 text-[13px] text-muted-foreground">
                  No event history yet.
                </p>
              )}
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
            </aside>
          </>
        ) : (
          <section className="hidden place-items-center lg:grid">
            <h2 className="text-xl font-medium">Select a conversation</h2>
          </section>
        )}
      </div>
    </div>
  );
}
