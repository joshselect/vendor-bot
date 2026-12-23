import "server-only";

import { createClient, WhatsAppError } from "@photon-ai/whatsapp-business";
import { db } from "@/db/drizzle";
import { messages } from "@/db/schema";
import { ensureConversation } from "@/lib/messages";
import { templateText, type ConversationTemplate } from "@/lib/conversation";
import { and, eq } from "drizzle-orm";

async function spectrumRequest<T>(path: string, method = "GET"): Promise<T> {
  const projectId = process.env.SPECTRUM_PROJECT_ID;
  const secret = process.env.SPECTRUM_PROJECT_SECRET;
  if (!projectId || !secret)
    throw new Error(
      "Configure SPECTRUM_PROJECT_ID and SPECTRUM_PROJECT_SECRET.",
    );
  const response = await fetch(
    `https://spectrum.photon.codes/projects/${projectId}${path}`,
    {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${projectId}:${secret}`).toString("base64")}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok)
    throw new Error(`Photon v1 request failed (${response.status}).`);
  const result: { data: T } = await response.json();
  return result.data;
}

export async function getConversationTemplates() {
  const { accounts } = await spectrumRequest<{
    accounts: { accountId: string }[];
  }>("/whatsapp-business/accounts");
  const templates: ConversationTemplate[] = [];
  for (const account of accounts) {
    let cursor: string | null = null;
    do {
      const query = new URLSearchParams({ limit: "100", status: "APPROVED" });
      if (cursor) query.set("after", cursor);
      const page = await spectrumRequest<{
        templates: {
          id: string;
          name: string;
          status: string;
          language: string;
          parameterFormat?: string;
          components: {
            type: string;
            format?: string;
            text?: string;
            buttons?: { type: string; text: string; url?: string }[];
          }[];
        }[];
        paging: { nextCursor: string | null };
      }>(
        `/whatsapp-business/accounts/${account.accountId}/templates/?${query}`,
      );
      for (const item of page.templates) {
        if (
          item.status !== "APPROVED" ||
          item.parameterFormat === "NAMED" ||
          item.components.some(
            (part) =>
              !["HEADER", "BODY", "FOOTER", "BUTTONS"].includes(part.type) ||
              (part.type === "HEADER" && part.format !== "TEXT") ||
              part.buttons?.some(
                (button) =>
                  !["QUICK_REPLY", "URL", "PHONE_NUMBER"].includes(
                    button.type,
                  ) || button.url?.includes("{{"),
              ),
          )
        )
          continue;
        const header =
          item.components.find((part) => part.type === "HEADER")?.text ?? "";
        const body =
          item.components.find((part) => part.type === "BODY")?.text ?? "";
        const footer =
          item.components.find((part) => part.type === "FOOTER")?.text ?? "";
        const variables = (["header", "body"] as const).flatMap((part) => [
          ...new Set(
            [
              ...(part === "header" ? header : body).matchAll(/\{\{(\d+)\}\}/g),
            ].map((match) => `${part}:${match[1]}`),
          ),
        ]);
        templates.push({
          id: item.id,
          accountId: account.accountId,
          name: item.name,
          language: item.language,
          header,
          body,
          footer,
          buttons: item.components.flatMap(
            (part) => part.buttons?.map((button) => button.text) ?? [],
          ),
          variables,
        });
      }
      cursor = page.templates.length ? page.paging.nextCursor : null;
    } while (cursor);
  }
  return templates;
}

export async function sendConversationTemplate(
  chatId: string,
  selected: ConversationTemplate,
  values: Record<string, string>,
  requestId: string,
  outreach?: { eventId: string; vendorId: string },
) {
  const conversation = await ensureConversation(chatId);
  if (conversation.blockedAt) return { error: "This conversation is blocked." };
  const tokens = await spectrumRequest<{
    auth: Record<string, string>;
    numbers: Record<string, string | null>;
  }>("/whatsapp-business/tokens", "POST");
  const phoneNumberId = Object.keys(tokens.numbers).find(
    (id) =>
      tokens.numbers[id]?.replace(/\D/g, "") ===
      conversation.senderPhone.replace(/\D/g, ""),
  );
  if (!phoneNumberId)
    return {
      error: "The template account does not match this chat's sending number.",
    };
  const body = templateText(selected, values);
  const requestKey = `template:${selected.id}:${requestId}`;
  const [queued] = await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      requestKey,
      eventId: outreach?.eventId,
      vendorId: outreach?.vendorId,
      templateName: selected.name,
      direction: "outbound",
      body,
      sentBy: "SELECT",
      status: "queued",
    })
    .onConflictDoNothing({ target: messages.requestKey })
    .returning();
  if (!queued) {
    const [prior] = await db
      .select()
      .from(messages)
      .where(eq(messages.requestKey, requestKey));
    if (prior.conversationId !== conversation.id || prior.body !== body)
      return {
        error:
          "This send attempt contains a different message. Reload before sending.",
      };
    return {
      duplicate: true,
      error:
        prior.error ||
        (prior.status === "failed"
          ? "The template could not be sent."
          : (prior.status === "queued" && !prior.externalMessageId) ||
              prior.status === "unknown"
            ? "Sending wasn't confirmed. Check the conversation before sending again."
            : ""),
    };
  }
  const client = createClient({
    phoneNumberId,
    accessToken: tokens.auth[phoneNumberId],
    appSecret: "",
    retry: false,
    timeout: 15000,
  });
  try {
    const sent = await client.messages.send({
      to: conversation.phone,
      bizOpaqueCallbackData: requestKey,
      template: {
        name: selected.name,
        languageCode: selected.language,
        components: (["header", "body"] as const).flatMap((type) => {
          const keys = [
            ...new Set(
              [...selected[type].matchAll(/\{\{(\d+)\}\}/g)].map(
                (match) => match[1],
              ),
            ),
          ].sort((a, b) => Number(a) - Number(b));
          return keys.length
            ? [
                {
                  type,
                  parameters: keys.map((key) => ({
                    type: "text" as const,
                    text: values[`${type}:${key}`],
                  })),
                },
              ]
            : [];
        }),
      },
    });
    await db
      .update(messages)
      .set({
        externalMessageId: sent.messageId,
        sentAt: new Date(),
      })
      .where(eq(messages.id, queued.id));
    return { error: "" };
  } catch (error) {
    const detail =
      error instanceof WhatsAppError
        ? error.message
        : "Sending wasn't confirmed. Check the conversation before sending again.";
    await db
      .update(messages)
      .set({ status: "unknown", error: detail })
      .where(and(eq(messages.id, queued.id), eq(messages.status, "queued")));
    return { error: detail };
  } finally {
    await client.close();
  }
}
