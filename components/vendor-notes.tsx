"use client";

import { addVendorNote, getVendorNotes } from "@/actions/vendors";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useActionState } from "react";

export function VendorNotes({
  vendorId,
  notes,
}: {
  vendorId: string;
  notes: Awaited<ReturnType<typeof getVendorNotes>>;
}) {
  const [state, action, pending] = useActionState(
    addVendorNote.bind(null, vendorId),
    { error: "" },
  );
  return (
    <section className="max-w-3xl space-y-5">
      <h2 className="text-xl font-semibold">Notes</h2>
      <form action={action} className="space-y-3" aria-busy={pending}>
        <Field>
          <FieldLabel htmlFor="vendor-note" className="sr-only">
            New note
          </FieldLabel>
          <Textarea
            id="vendor-note"
            name="body"
            required
            maxLength={4000}
            disabled={pending}
          />
        </Field>
        {state.error && <FieldError>{state.error}</FieldError>}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Add note"}
        </Button>
      </form>
      <ol className="divide-y">
        {notes.map((note) => (
          <li key={note.id} className="space-y-2 py-5">
            <p className="whitespace-pre-wrap text-sm leading-6">{note.body}</p>
            <p className="text-xs text-muted-foreground">
              {note.createdBy} ·{" "}
              {note.createdAt.toLocaleString("en-US", {
                timeZone: "America/New_York",
              })}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
