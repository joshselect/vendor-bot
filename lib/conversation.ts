import type { WhatsappBusinessMessageContent } from "@photon-ai/api";

export type ConversationMessage = {
  id: string;
  externalId: string | null;
  requestKey: string | null;
  direction: "inbound" | "outbound";
  content: WhatsappBusinessMessageContent;
  status:
    | "received"
    | "queued"
    | "sent"
    | "delivered"
    | "read"
    | "failed"
    | "unknown";
  error: string | null;
  createdAt: string;
};

export type ReplyState = {
  error: string;
  text: string;
  requestId: string;
  message: ConversationMessage | null;
};
