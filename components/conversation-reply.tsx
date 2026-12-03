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

export function ConversationReply({ chatId }: { chatId: string }) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(
    replyToConversation.bind(null, chatId),
    { error: "", text: "", requestId },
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
            defaultValue={state.text}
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
