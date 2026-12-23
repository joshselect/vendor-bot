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

export type ConversationTemplate = {
  id: string;
  accountId: string;
  name: string;
  language: string;
  header: string;
  body: string;
  footer: string;
  buttons: string[];
  variables: string[];
};

export function templateText(
  template: ConversationTemplate,
  values: Record<string, string>,
) {
  return (["header", "body", "footer"] as const)
    .map((part) =>
      template[part].replace(
        /\{\{(\d+)\}\}/g,
        (placeholder, key: string) => values[`${part}:${key}`] || placeholder,
      ),
    )
    .filter(Boolean)
    .join("\n\n");
}

export type ReplyState = {
  error: string;
  text: string;
  requestId: string;
  message: ConversationMessage | null;
};
