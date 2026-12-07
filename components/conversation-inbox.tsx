"use client";

import { getConversationInbox } from "@/actions/conversations";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLinkStatus } from "next/link";
import { SpinnerGapIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export function ConversationInbox({
  inbox,
  chatId,
  cursor,
}: {
  inbox: Awaited<ReturnType<typeof getConversationInbox>>;
  chatId?: string;
  cursor?: string;
}) {
  const [search, setSearch] = useState("");
  const [currentInbox, setInbox] = useState(inbox);
  const [previousInbox, setPreviousInbox] = useState(inbox);
  if (previousInbox !== inbox) {
    setPreviousInbox(inbox);
    setInbox(inbox);
  }
  const [refreshError, setRefreshError] = useState("");
  const refreshing = useRef(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.visibilityState !== "visible" || refreshing.current) return;
      refreshing.current = true;
      try {
        const updated = await getConversationInbox(cursor);
        if (!active) return;
        setInbox(updated);
        setRefreshError("");
      } catch {
        if (!active) return;
        setRefreshError(
          "Inbox couldn't refresh. Refresh the page to try again.",
        );
      } finally {
        refreshing.current = false;
      }
    };
    const timer = setInterval(() => void refresh(), 60_000);
    document.addEventListener("visibilitychange", refresh);
    document.addEventListener("conversation-sent", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      document.removeEventListener("conversation-sent", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [cursor, inbox]);

  return (
    <Tabs
      defaultValue="all"
      data-horizontal=""
      className="h-full min-h-0 gap-0"
    >
      <div className="shrink-0 border-b px-5 pt-6">
        <Input
          className="h-11 rounded-lg bg-background"
          type="search"
          placeholder="Search conversations"
          aria-label="Search conversations"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <TabsList
          variant="line"
          className="mt-3 w-full justify-start gap-4 px-0 group-data-horizontal/tabs:h-11"
        >
          <TabsTrigger
            value="all"
            className="flex-none rounded-none px-0 text-xs data-active:font-semibold data-active:text-primary after:bg-primary group-data-horizontal/tabs:after:bottom-0"
          >
            All
          </TabsTrigger>
          <TabsTrigger
            value="reply"
            className="flex-none rounded-none px-0 text-xs data-active:font-semibold data-active:text-primary after:bg-primary group-data-horizontal/tabs:after:bottom-0"
          >
            Needs reply{" "}
            {currentInbox.items.filter((item) => item.needsReply).length}
          </TabsTrigger>
          <TabsTrigger
            value="unmatched"
            className="flex-none rounded-none px-0 text-xs data-active:font-semibold data-active:text-primary after:bg-primary group-data-horizontal/tabs:after:bottom-0"
          >
            Unmatched{" "}
            {currentInbox.items.filter((item) => !item.matched).length}
          </TabsTrigger>
        </TabsList>
      </div>
      {refreshError && (
        <p
          role="status"
          className="border-b px-5 py-3 text-xs text-destructive"
        >
          {refreshError}
        </p>
      )}
      {["all", "reply", "unmatched"].map((filter) => {
        const items = currentInbox.items.filter(
          (item) =>
            `${item.title} ${item.handle} ${item.preview}`
              .toLowerCase()
              .includes(search.trim().toLowerCase()) &&
            (filter !== "reply" || item.needsReply) &&
            (filter !== "unmatched" || !item.matched),
        );
        return (
          <TabsContent
            key={filter}
            value={filter}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            <nav aria-label="Conversations">
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={`/conversations/${item.id}`}
                  aria-current={item.id === chatId ? "page" : undefined}
                  className={cn(
                    "flex gap-3 border-b px-5 py-5 transition-colors hover:bg-sidebar-accent",
                    item.id === chatId && "bg-primary/5",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/5 text-xs text-primary"
                  >
                    {item.title
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join("")
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold">
                        {item.title}
                      </span>
                      <NavigationPending />
                      {item.updatedAt && (
                        <time
                          className="shrink-0 text-[11px] text-muted-foreground"
                          dateTime={item.updatedAt}
                          title={new Date(item.updatedAt).toLocaleString(
                            "en-US",
                            { timeZone: "America/New_York" },
                          )}
                        >
                          {new Date(item.updatedAt).toLocaleTimeString(
                            "en-US",
                            {
                              timeZone: "America/New_York",
                              hour: "numeric",
                              minute: "2-digit",
                            },
                          )}
                        </time>
                      )}
                    </div>
                    <p className="mt-1 truncate text-[13px] leading-5 text-muted-foreground">
                      {item.preview}
                    </p>
                    {(item.needsReply || !item.matched) && (
                      <p className="mt-1.5 text-[11px] text-primary">
                        {item.needsReply ? "Needs reply" : "Unmatched"}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
              {items.length === 0 && (
                <p className="px-5 py-8 text-sm text-muted-foreground">
                  {currentInbox.items.length === 0
                    ? "No conversations yet."
                    : "No conversations match these filters."}
                </p>
              )}
            </nav>
            {currentInbox.nextPageToken && (
              <Button
                nativeButton={false}
                variant="link"
                className="m-3"
                render={
                  <Link
                    href={`/conversations?cursor=${encodeURIComponent(currentInbox.nextPageToken)}`}
                  />
                }
              >
                More conversations
              </Button>
            )}
          </TabsContent>
        );
      })}
    </Tabs>
  );
}

function NavigationPending() {
  const { pending } = useLinkStatus();
  return pending ? (
    <SpinnerGapIcon
      className="size-3.5 shrink-0 animate-spin"
      aria-label="Opening conversation"
    />
  ) : null;
}
