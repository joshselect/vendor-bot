"use client";

import {
  getConversationMessages,
  deleteFailedMessage,
} from "@/actions/conversations";
import type { getConversation } from "@/actions/conversations";
import type { getVendorHistory } from "@/actions/vendors";
import type { ConversationMessage } from "@/lib/conversation";
import { ConversationReply } from "@/components/conversation-reply";
import { ConversationDetails } from "@/components/conversation-details";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
} from "@/components/ui/context-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  CheckIcon,
  ChecksIcon,
  ClockIcon,
  SidebarSimpleIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { WhatsappBusinessMessageContent } from "@photon-ai/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import Link from "next/link";
import { cn } from "@/lib/utils";

function mergeMessages(
  current: ConversationMessage[],
  incoming: ConversationMessage[],
) {
  const ids = new Set(incoming.map((message) => message.id));
  const externalIds = new Set(
    incoming.map((message) => message.externalId).filter(Boolean),
  );
  const requestKeys = new Set(
    incoming.map((message) => message.requestKey).filter(Boolean),
  );
  return [
    ...current.filter(
      (message) =>
        !ids.has(message.id) &&
        !(message.externalId && externalIds.has(message.externalId)) &&
        !(message.requestKey && requestKeys.has(message.requestKey)),
    ),
    ...incoming,
  ].sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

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
      <p className="w-fit max-w-full whitespace-pre-wrap wrap-anywhere">
        {content.text.trim()}
      </p>
    );
  if (content.type === "attachment" || content.type === "voice")
    return (
      <a
        className="underline underline-offset-4"
        href={`/api/conversations/${chatId}/messages/${messageId}/attachments/${content.attachmentId}`}
        download
      >
        {content.type === "voice"
          ? "Download voice message"
          : "Download attachment"}
      </a>
    );
  return <p>Conversation activity</p>;
}

type HistoryContext = {
  loadingOlder: boolean;
  olderError: string;
  pageToken?: string;
  loadOlder: () => Promise<void>;
};

function HistoryHeader({ context }: { context?: HistoryContext }) {
  if (!context) return null;
  const { loadingOlder, olderError, pageToken, loadOlder } = context;
  return (
    <div className="flex min-h-12 items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
      {loadingOlder ? (
        <>
          <SpinnerGapIcon className="animate-spin" />
          Loading older messages…
        </>
      ) : olderError ? (
        <>
          <span role="alert">{olderError}</span>
          <Button variant="link" size="sm" onClick={() => void loadOlder()}>
            Try again
          </Button>
        </>
      ) : pageToken ? (
        <Button variant="link" size="sm" onClick={() => void loadOlder()}>
          Load older messages
        </Button>
      ) : (
        "Beginning of conversation"
      )}
    </div>
  );
}

export function ConversationWorkspace({
  conversation,
  initialPage,
  history,
  initialPaymentMessage,
}: {
  conversation: Awaited<ReturnType<typeof getConversation>>;
  initialPage: Awaited<ReturnType<typeof getConversationMessages>>;
  history: Awaited<ReturnType<typeof getVendorHistory>>;
  initialPaymentMessage?: string;
}) {
  const [messages, setMessages] = useState(initialPage.messages);
  const [deletingMessage, setDeletingMessage] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deletions, setDeletions] = useState(initialPage.deletedMessageIds);
  const [pageToken, setPageToken] = useState(initialPage.nextPageToken);
  const [firstItemIndex, setFirstItemIndex] = useState(1_000_000);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [atBottom, setAtBottom] = useState(true);
  const [hasNew, setHasNew] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(
    Boolean(initialPaymentMessage),
  );
  const [paymentMessage, setPaymentMessage] = useState(initialPaymentMessage);
  const virtuoso = useRef<VirtuosoHandle>(null);
  const refreshing = useRef(false);
  const latestSend = useRef<ConversationMessage | null>(null);
  const loading = useRef(false);
  const bottom = useRef(true);
  const knownIds = useRef(
    new Set(initialPage.messages.map((message) => message.id)),
  );
  const syncedIds = useRef(new Set(initialPage.remoteMessageIds));
  const chatId = conversation.id;

  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    const attempt = latestSend.current;
    if (attempt?.status === "queued" && attempt.id === attempt.requestKey)
      return;
    refreshing.current = true;
    try {
      const page = await getConversationMessages(chatId);
      let nextPage = page;
      while (
        syncedIds.current.size &&
        nextPage.nextPageToken &&
        !nextPage.remoteMessageIds.some((id) => syncedIds.current.has(id))
      ) {
        nextPage = await getConversationMessages(
          chatId,
          nextPage.nextPageToken,
        );
        page.messages = mergeMessages(nextPage.messages, page.messages);
        page.remoteMessageIds.push(...nextPage.remoteMessageIds);
      }
      if (latestSend.current !== attempt) return;
      if (!syncedIds.current.size) setPageToken(nextPage.nextPageToken);
      for (const id of page.remoteMessageIds) syncedIds.current.add(id);
      if (
        !bottom.current &&
        page.messages.some((message) => !knownIds.current.has(message.id))
      )
        setHasNew(true);
      for (const message of page.messages) knownIds.current.add(message.id);
      setMessages((current) => mergeMessages(current, page.messages));
      setDeletions(page.deletedMessageIds);
      setRefreshError("");
    } catch {
      setRefreshError("Messages couldn't refresh.");
    } finally {
      refreshing.current = false;
    }
  }, [chatId]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(onFocus, 60_000);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  async function loadOlder() {
    if (!pageToken || loading.current) return;
    loading.current = true;
    setLoadingOlder(true);
    setOlderError("");
    try {
      const page = await getConversationMessages(chatId, pageToken);
      const added = page.messages.filter(
        (message) => !knownIds.current.has(message.id),
      );
      for (const message of page.messages) knownIds.current.add(message.id);
      setFirstItemIndex((index) => index - added.length);
      setMessages((current) => mergeMessages(current, page.messages));
      setPageToken(page.nextPageToken);
    } catch {
      setOlderError("Older messages couldn't load.");
    } finally {
      loading.current = false;
      setLoadingOlder(false);
    }
  }

  return (
    <section
      className="flex min-h-0 min-w-0 flex-col"
      aria-label="Conversation"
    >
      <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
        <header className="flex h-22 shrink-0 items-center justify-between gap-3 border-b px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              nativeButton={false}
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              render={<Link href="/conversations" />}
              aria-label="Back to conversations"
            >
              <ArrowLeftIcon />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold">
                {conversation.title}
              </h1>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {conversation.handle}
              </p>
            </div>
          </div>
          <SheetTrigger render={<Button variant="outline" size="sm" />}>
            <SidebarSimpleIcon />
            Details
          </SheetTrigger>
        </header>
        <SheetContent
          className="w-full! sm:max-w-md!"
          aria-describedby={undefined}
        >
          <SheetHeader className="border-b pr-14">
            <SheetTitle>Vendor details</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <ConversationDetails
              conversation={conversation}
              history={history}
              paymentMessage={paymentMessage}
            />
          </div>
        </SheetContent>
      </Sheet>
      {refreshError && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 border-b px-6 py-2 text-xs text-destructive"
        >
          {refreshError}
          <Button variant="link" size="sm" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      )}
      {deleteError && (
        <p role="alert" className="border-b px-6 py-2 text-xs text-destructive">
          {deleteError}
        </p>
      )}
      <div className="relative min-h-0 flex-1">
        {messages.length ? (
          <Virtuoso<ConversationMessage, HistoryContext>
            ref={virtuoso}
            className="h-full!"
            aria-label="Message history"
            data={messages}
            firstItemIndex={firstItemIndex}
            initialTopMostItemIndex={{
              index: messages.length - 1,
              align: "end",
            }}
            alignToBottom
            computeItemKey={(_, message) => message.requestKey ?? message.id}
            followOutput={(isAtBottom) => (isAtBottom ? "auto" : false)}
            atBottomThreshold={80}
            atBottomStateChange={(value) => {
              bottom.current = value;
              setAtBottom(value);
              if (value) setHasNew(false);
            }}
            startReached={() => {
              if (!olderError) void loadOlder();
            }}
            context={{ loadingOlder, olderError, pageToken, loadOlder }}
            components={{ Header: HistoryHeader }}
            itemContent={(index, message) => {
              const previous = messages[index - firstItemIndex - 1];
              const day = new Date(message.createdAt).toLocaleDateString(
                "en-US",
                { timeZone: "America/New_York", dateStyle: "medium" },
              );
              const previousDay =
                previous &&
                new Date(previous.createdAt).toLocaleDateString("en-US", {
                  timeZone: "America/New_York",
                  dateStyle: "medium",
                });
              const outgoing = message.direction === "outbound";
              const deleted = Boolean(
                message.externalId && deletions.includes(message.externalId),
              );
              const status = {
                received: "Received",
                queued: message.externalId?.startsWith("wamid.")
                  ? "Accepted"
                  : "Sending",
                sent: "Sent",
                delivered: "Delivered",
                read: "Read",
                failed: "Failed",
                unknown: "Send unconfirmed",
              }[message.status];
              const canDelete =
                outgoing && !message.externalId &&
                (message.status === "failed" || message.status === "unknown");
              const bubble = (
                <div
                  className={cn(
                    "max-w-[min(88%,560px)] rounded-[14px] px-4 py-3 text-sm leading-6",
                    outgoing
                      ? "rounded-br-sm bg-primary/10"
                      : "rounded-bl-sm bg-sidebar-accent",
                  )}
                >
                  {deleted ? (
                    <p className="italic text-muted-foreground">
                      Message deleted
                    </p>
                  ) : (
                    <MessageBody
                      content={message.content}
                      chatId={chatId}
                      messageId={message.externalId ?? message.id}
                    />
                  )}
                  <div
                    className={cn(
                      "mt-1 flex items-center gap-1.5 text-[11px] leading-4 text-muted-foreground",
                      outgoing && "justify-end",
                    )}
                  >
                    <time dateTime={message.createdAt}>
                      {new Date(message.createdAt).toLocaleTimeString("en-US", {
                        timeZone: "America/New_York",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </time>
                    {outgoing && !deleted && (
                      <span
                        role="img"
                        aria-label={status}
                        title={status}
                        className={cn(
                          (message.status === "failed" ||
                            message.status === "unknown") && "text-destructive",
                        )}
                      >
                        {message.status === "delivered" ||
                        message.status === "read" ? (
                          <ChecksIcon
                            className={cn(
                              "size-3.5",
                              message.status === "read" && "text-primary",
                            )}
                          />
                        ) : message.status === "sent" ? (
                          <CheckIcon className="size-3.5" />
                        ) : message.status === "failed" ||
                          message.status === "unknown" ? (
                          <WarningCircleIcon className="size-3.5" />
                        ) : (
                          <ClockIcon className="size-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                  {!deleted && message.error && (
                    <p className="mt-2 text-xs text-destructive">
                      {message.error}
                    </p>
                  )}
                  {!outgoing &&
                    !deleted &&
                    conversation.vendor &&
                    message.externalId &&
                    (message.content.type === "attachment" ||
                      message.content.type === "group") && (
                      <button
                        type="button"
                        className="mt-2 text-xs text-primary underline-offset-4 hover:underline"
                        onClick={() => {
                          setPaymentMessage(message.externalId!);
                          setDetailsOpen(true);
                        }}
                      >
                        Create payment claim
                      </button>
                    )}
                </div>
              );
              return (
                <div className="px-4 pb-4 sm:px-6">
                  {day !== previousDay && (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      {day}
                    </p>
                  )}
                  <div className={cn("flex", outgoing && "justify-end")}>
                    {canDelete ? (
                      <ContextMenu>
                        <ContextMenuTrigger
                          render={bubble}
                          className="select-text"
                          tabIndex={0}
                          aria-label="Failed message actions"
                        />
                        <ContextMenuContent>
                          <ContextMenuItem
                            variant="destructive"
                            disabled={Boolean(deletingMessage)}
                            onClick={async () => {
                              setDeletingMessage(message.id);
                              setDeleteError("");
                              try {
                                const result = await deleteFailedMessage(
                                  chatId,
                                  message.id,
                                );
                                if (result.error) {
                                  setDeleteError(result.error);
                                  return;
                                }
                                setMessages((current) =>
                                  current.filter((entry) => entry.id !== message.id),
                                );
                              } catch {
                                setDeleteError("Message couldn't be deleted. Try again.");
                              } finally {
                                setDeletingMessage(null);
                              }
                            }}
                          >
                            {deletingMessage === message.id ? "Deleting…" : "Delete"}
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    ) : (
                      bubble
                    )}
                  </div>
                </div>
              );
            }}
          />
        ) : (
          <p className="grid h-full place-items-center text-sm text-muted-foreground">
            No messages yet.
          </p>
        )}
        {!atBottom && (
          <Button
            className="absolute right-6 bottom-4 shadow-sm"
            size="sm"
            onClick={() => {
              virtuoso.current?.scrollToIndex({
                index: "LAST",
                align: "end",
                behavior: "auto",
              });
              setHasNew(false);
            }}
          >
            <ArrowDownIcon />
            {hasNew ? "New messages" : "Latest messages"}
          </Button>
        )}
      </div>
      <ConversationReply
        chatId={chatId}
        vendor={conversation.vendor}
        onMessage={(message) => {
          latestSend.current = message;
          knownIds.current.add(message.id);
          setMessages((current) => mergeMessages(current, [message]));
          if (!bottom.current) setHasNew(true);
        }}
        onSent={() => document.dispatchEvent(new Event("conversation-sent"))}
      />
    </section>
  );
}
