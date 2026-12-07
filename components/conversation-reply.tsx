"use client";

import { replyToConversation } from "@/actions/conversations";
import {
  InputGroup,
  InputGroupTextarea,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import { PaperPlaneTiltIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { useActionState, useState } from "react";
import type { ConversationMessage, ReplyState } from "@/lib/conversation";

export function ConversationReply({
  chatId,
  onMessage,
  onSent,
}: {
  chatId: string;
  onMessage: (message: ConversationMessage) => void;
  onSent: () => void;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [draft, setDraft] = useState("");
  const [state, action, pending] = useActionState(
    async (previous: ReplyState, form: FormData): Promise<ReplyState> => {
      const text = String(form.get("message") ?? "").trim();
      const attemptId =
        previous.text && previous.text !== text
          ? crypto.randomUUID()
          : previous.requestId;
      form.set("requestId", attemptId);
      const optimistic: ConversationMessage = {
        id: attemptId,
        externalId: null,
        requestKey: attemptId,
        direction: "outbound",
        content: { type: "text", format: "plain", text },
        status: "queued",
        error: null,
        createdAt: new Date().toISOString(),
      };
      onMessage(optimistic);
      try {
        const result = await replyToConversation(chatId, previous, form);
        onMessage(
          result.message ?? {
            ...optimistic,
            status: "failed",
            error: result.error,
          },
        );
        if (!result.error) {
          setDraft("");
          onSent();
        }
        return result;
      } catch {
        const error =
          "Sending wasn't confirmed. Check the conversation before sending again.";
        onMessage({ ...optimistic, status: "unknown", error });
        return {
          ...previous,
          requestId: attemptId,
          error,
          text,
          message: null,
        };
      }
    },
    { error: "", text: "", requestId, message: null },
  );
  return (
    <form
      action={action}
      className="shrink-0 space-y-3 border-t bg-background px-6 py-4"
      aria-busy={pending}
    >
      <input type="hidden" name="requestId" value={state.requestId} />
      <Field>
        <FieldLabel htmlFor="message" className="sr-only">
          Reply
        </FieldLabel>
        <InputGroup className="rounded-lg bg-background">
          <InputGroupTextarea
            id="message"
            name="message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            required
            maxLength={4096}
            disabled={pending}
            placeholder="Write a message"
            className="max-h-36 min-h-12 text-sm"
          />
          <InputGroupAddon align="inline-end" className="self-end pb-2">
            <InputGroupButton
              type="submit"
              variant="default"
              size="icon-sm"
              disabled={pending}
              aria-label={pending ? "Sending message" : "Send message"}
              title="Send message"
            >
              {pending ? (
                <SpinnerGapIcon className="animate-spin" />
              ) : (
                <PaperPlaneTiltIcon />
              )}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </Field>
      {state.error && <FieldError>{state.error}</FieldError>}
    </form>
  );
}
