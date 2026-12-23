"use client";

import {
  getReplyTemplates,
  replyToConversation,
  type getConversation,
} from "@/actions/conversations";
import {
  InputGroup,
  InputGroupTextarea,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import { PaperPlaneTiltIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActionState, useState, useTransition } from "react";
import {
  templateFields,
  templateMappings,
  templateValues,
} from "@/lib/template-mappings";
import {
  templateText,
  type ConversationTemplate,
  type ConversationMessage,
  type ReplyState,
} from "@/lib/conversation";

export function ConversationReply({
  chatId,
  vendor,
  onMessage,
  onSent,
}: {
  chatId: string;
  vendor: Awaited<ReturnType<typeof getConversation>>["vendor"];
  onMessage: (message: ConversationMessage) => void;
  onSent: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [templates, setTemplates] = useState<ConversationTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [templateError, setTemplateError] = useState("");
  const [loadingTemplates, startLoadingTemplates] = useTransition();
  const [loadedTemplates, setLoadedTemplates] = useState(false);
  const selected = templates.find((template) => template.id === templateId);
  const preview = selected ? templateText(selected, values) : "";
  function loadTemplates() {
    startLoadingTemplates(async () => {
      const result = await getReplyTemplates();
      setTemplates(result.templates);
      setTemplateError(result.error);
      setLoadedTemplates(!result.error);
    });
  }
  const [state, action, pending] = useActionState(
    async (previous: ReplyState, form: FormData): Promise<ReplyState> => {
      const text = selected
        ? preview
        : String(form.get("message") ?? "").trim();
      const attemptId =
        previous.requestId && previous.text === text
          ? previous.requestId
          : crypto.randomUUID();
      form.set("requestId", attemptId);
      const optimistic: ConversationMessage = {
        id: attemptId,
        externalId: null,
        requestKey: selected
          ? `template:${selected.id}:${attemptId}`
          : attemptId,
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
          if (!selected) setDraft("");
          setTemplateId("");
          setValues({});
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
    { error: "", text: "", requestId: "", message: null },
  );
  return (
    <form
      action={action}
      className="shrink-0 space-y-3 border-t bg-background px-6 py-4"
      aria-busy={pending}
    >
      <input type="hidden" name="requestId" value={state.requestId} />
      <input type="hidden" name="templateId" value={templateId} />
      <Field>
        <FieldLabel htmlFor="message" className="sr-only">
          Reply
        </FieldLabel>
        <InputGroup className="rounded-lg bg-background">
          {selected && selected.variables.length > 0 && (
            <InputGroupAddon
              align="block-start"
              className="max-h-32 flex-wrap gap-2 overflow-y-auto border-b pb-3"
            >
              {selected.variables.map((variable) => (
                <Input
                  key={variable}
                  name={`variable.${variable}`}
                  aria-label={
                    templateMappings[selected.name]?.[variable]?.label ??
                    `${variable.startsWith("header:") ? "Header value" : "Value"} ${variable.split(":")[1]}`
                  }
                  placeholder={
                    templateMappings[selected.name]?.[variable]?.label ??
                    `{{${variable.split(":")[1]}}}`
                  }
                  className="h-8 w-40 min-w-0 text-sm"
                  value={values[variable] ?? ""}
                  onChange={(event) =>
                    setValues({ ...values, [variable]: event.target.value })
                  }
                  required
                  maxLength={1024}
                  disabled={pending}
                />
              ))}
            </InputGroupAddon>
          )}
          <InputGroupTextarea
            id="message"
            name="message"
            value={selected ? preview : draft}
            onChange={(event) => setDraft(event.target.value)}
            required={!selected}
            readOnly={Boolean(selected)}
            maxLength={4096}
            disabled={pending}
            placeholder="Write a message"
            className="max-h-36 min-h-12 text-sm"
          />
          {selected && selected.buttons.length > 0 && (
            <div className="flex w-full flex-wrap gap-3 px-3 pb-2 text-xs text-muted-foreground">
              {selected.buttons.map((label, index) => (
                <span key={index}>{label}</span>
              ))}
            </div>
          )}
          <InputGroupAddon align="block-end" className="justify-between">
            <Select
              value={templateId || "message"}
              onValueChange={(value) => {
                setTemplateId(!value || value === "message" ? "" : value);
                const template = templates.find(
                  (template) => template.id === value,
                );
                setValues(
                  template
                    ? templateValues(template, templateFields(vendor))
                    : {},
                );
              }}
              onOpenChange={(open) => {
                if (open && !loadedTemplates && !loadingTemplates)
                  loadTemplates();
              }}
              disabled={pending}
              items={[
                { value: "message", label: "Message" },
                ...templates.map((template) => ({
                  value: template.id,
                  label: template.name,
                })),
              ]}
            >
              <SelectTrigger
                aria-label="Message or template"
                size="sm"
                className="h-8 max-w-full border-0 bg-transparent px-2 text-xs shadow-none"
              >
                <SelectValue>
                  {selected ? selected.name : "Templates"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="message">Message</SelectItem>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.name}
                  </SelectItem>
                ))}
                {loadingTemplates && (
                  <SelectItem value="loading" disabled>
                    Loading templates…
                  </SelectItem>
                )}
                {loadedTemplates && !templates.length && (
                  <SelectItem value="empty" disabled>
                    No approved positional text templates
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            <InputGroupButton
              type="submit"
              variant="default"
              size="icon-sm"
              disabled={pending}
              aria-label={
                pending
                  ? "Sending message"
                  : selected
                    ? "Send template"
                    : "Send message"
              }
              title={selected ? "Send template" : "Send message"}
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
      {templateError && (
        <div className="flex items-center gap-2">
          <FieldError>{templateError}</FieldError>
          <Button
            type="button"
            variant="link"
            size="sm"
            disabled={loadingTemplates}
            onClick={loadTemplates}
          >
            Try again
          </Button>
        </div>
      )}
      {state.error && <FieldError>{state.error}</FieldError>}
    </form>
  );
}
