import {
  getConversation,
  getConversationInbox,
  getConversationMessages,
} from "@/actions/conversations";
import { getVendorHistory } from "@/actions/vendors";
import { ConversationInbox } from "@/components/conversation-inbox";
import { ConversationWorkspace } from "@/components/conversation-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { H2 } from "@/components/typography";
import { Suspense } from "react";
import { cn } from "@/lib/utils";

export function ConversationLoading() {
  return (
    <div
      className="flex h-full min-h-80 flex-col gap-6 p-6"
      role="status"
      aria-label="Loading conversation"
    >
      <Skeleton className="h-12 w-48 shrink-0" />
      <div className="flex flex-1 flex-col justify-end gap-5">
        <Skeleton className="h-20 w-2/3 max-w-96" />
        <Skeleton className="h-28 w-2/3 max-w-96 self-end" />
        <Skeleton className="h-16 w-1/2 max-w-80" />
      </div>
      <Skeleton className="h-16 w-full shrink-0" />
      <span className="sr-only">Loading conversation</span>
    </div>
  );
}

async function Inbox({ cursor, chatId }: { cursor?: string; chatId?: string }) {
  return (
    <ConversationInbox
      key={`${cursor ?? ""}:${chatId ?? ""}`}
      inbox={await getConversationInbox(cursor)}
      chatId={chatId}
      cursor={cursor}
    />
  );
}

async function Conversation({
  chatId,
  paymentMessage,
}: {
  chatId: string;
  paymentMessage?: string;
}) {
  const [conversation, page] = await Promise.all([
    getConversation(chatId),
    getConversationMessages(chatId),
  ]);
  const history = conversation.vendor
    ? await getVendorHistory(conversation.vendor.id)
    : [];
  return (
    <ConversationWorkspace
      key={chatId}
      conversation={conversation}
      initialPage={page}
      history={history}
      initialPaymentMessage={paymentMessage}
    />
  );
}

export function Conversations({
  chatId,
  cursor,
  paymentMessage,
}: {
  chatId?: string;
  cursor?: string;
  paymentMessage?: string;
}) {
  return (
    <div className="-m-8 flex h-dvh min-h-0 min-w-0 flex-col overflow-hidden">
      {!chatId && (
        <header className="flex h-25 shrink-0 items-center border-b px-6 lg:px-9">
          <H2>Conversations</H2>
        </header>
      )}
      <div
        className={cn(
          "grid min-h-0 flex-1",
          chatId
            ? "lg:grid-cols-[300px_minmax(0,1fr)]"
            : "lg:grid-cols-[minmax(300px,460px)_minmax(0,1fr)]",
        )}
      >
        <aside
          className={cn(
            "min-h-0 min-w-0 border-r",
            chatId && "hidden lg:block",
          )}
        >
          <Suspense fallback={<ConversationLoading />}>
            <Inbox cursor={cursor} chatId={chatId} />
          </Suspense>
        </aside>
        {chatId ? (
          <Suspense key={chatId} fallback={<ConversationLoading />}>
            <Conversation chatId={chatId} paymentMessage={paymentMessage} />
          </Suspense>
        ) : (
          <section className="hidden place-items-center lg:grid">
            <h2 className="text-xl font-medium">Select a conversation</h2>
          </section>
        )}
      </div>
    </div>
  );
}
