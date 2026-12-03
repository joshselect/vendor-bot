"use client";

import { updateConversation } from "@/actions/conversations";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionState } from "react";

export function ConversationFollowUp({
  chatId,
  date,
}: {
  chatId: string;
  date: string;
}) {
  const [state, action, pending] = useActionState(
    updateConversation.bind(null, chatId),
    { error: "" },
  );
  return (
    <form
      action={action}
      className="space-y-3 border-t pt-5"
      aria-busy={pending}
    >
      <Field>
        <FieldLabel htmlFor="follow-up">Follow up</FieldLabel>
        <Input
          id="follow-up"
          name="followUp"
          type="date"
          defaultValue={date}
          disabled={pending}
        />
      </Field>
      {state.error && <FieldError>{state.error}</FieldError>}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Saving…" : "Set follow-up"}
      </Button>
    </form>
  );
}
