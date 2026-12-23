"use client";

import { getOutreachOptions, sendOutreach } from "@/actions/outreach";
import type { getVendors } from "@/actions/vendors";
import {
  templateFields,
  templateMappings,
  templateValues,
} from "@/lib/template-mappings";
import { templateText } from "@/lib/conversation";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useState, useTransition } from "react";
import Link from "next/link";

type Draft = {
  vendorId: string;
  name: string;
  phone: string;
  values: Record<string, string>;
};

export function VendorOutreach({
  vendors,
}: {
  vendors: Awaited<ReturnType<typeof getVendors>>;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Awaited<
    ReturnType<typeof getOutreachOptions>
  > | null>(null);
  const [loading, startLoading] = useTransition();
  const [eventId, setEventId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [previewId, setPreviewId] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [finished, setFinished] = useState(false);
  const [results, setResults] = useState<
    Record<string, { error: string; chatId?: string; duplicate?: boolean }>
  >({});
  const event = options?.events.find((event) => event.id === eventId);
  const template = options?.templates.find(
    (template) => template.id === templateId,
  );
  const mapping = template ? templateMappings[template.name] : {};
  const defaults = template
    ? templateValues(template, templateFields(vendors[0] ?? null, event))
    : {};
  const preview = drafts.find((draft) => draft.vendorId === previewId);
  const ready = drafts.filter(
    (draft) =>
      /^\+[1-9]\d{6,14}$/.test(draft.phone) &&
      template?.variables.every(
        (variable) =>
          draft.values[variable]?.trim() &&
          draft.values[variable].trim().length <= 1024,
      ),
  );

  function loadOptions() {
    setError("");
    startLoading(async () => {
      try {
        setOptions(
          await getOutreachOptions(vendors.map((vendor) => vendor.id)),
        );
      } catch {
        setError("Outreach couldn't load. Try again.");
      }
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        if (!sending) setOpen(value);
      }}
    >
      <Button
        disabled={loading || !vendors.length || vendors.length > 50}
        onClick={() => {
          setOpen(true);
          setEventId("");
          setTemplateId("");
          setOverrides({});
          setDrafts([]);
          setResults({});
          setFinished(false);
          setOptions(null);
          loadOptions();
        }}
      >
        Send outreach
      </Button>
      <SheetContent
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-5xl"
        showCloseButton={!sending}
      >
        <SheetHeader className="shrink-0 border-b">
          <SheetTitle>Vendor outreach</SheetTitle>
          <SheetDescription>
            {sending
              ? "Keep this page open until sending finishes."
              : `${vendors.length} selected. Review each message before sending.`}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {error && <FieldError className="mb-4">{error}</FieldError>}
          {loading ? (
            <p role="status">Loading events and templates…</p>
          ) : !options ? (
            <Button variant="outline" onClick={loadOptions}>
              Try again
            </Button>
          ) : !drafts.length ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Event</FieldLabel>
                  <Select
                    value={eventId}
                    onValueChange={(value) => {
                      setEventId(value ?? "");
                      setOverrides({});
                    }}
                    items={options.events.map((event) => ({
                      value: event.id,
                      label: event.name,
                    }))}
                  >
                    <SelectTrigger aria-label="Outreach event">
                      <SelectValue placeholder="Choose an event" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.events.map((event) => (
                        <SelectItem key={event.id} value={event.id}>
                          {event.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!options.events.length && (
                    <p className="text-sm text-muted-foreground">
                      Open an event before sending outreach.
                    </p>
                  )}
                </Field>
                <Field>
                  <FieldLabel>Template</FieldLabel>
                  <Select
                    value={templateId}
                    onValueChange={(value) => {
                      setTemplateId(value ?? "");
                      setOverrides({});
                    }}
                    items={options.templates.map((template) => ({
                      value: template.id,
                      label: template.name,
                    }))}
                  >
                    <SelectTrigger aria-label="Outreach template">
                      <SelectValue placeholder="Choose a template" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.templates.map((template) => (
                        <SelectItem key={template.id} value={template.id}>
                          {template.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!options.templates.length && (
                    <p className="text-sm text-muted-foreground">
                      No approved templates with field mappings are available.
                    </p>
                  )}
                </Field>
              </div>
              {template && event && (
                <>
                  {template.variables.some(
                    (variable) =>
                      !mapping[variable].field.startsWith("vendor."),
                  ) && (
                    <p className="text-sm text-muted-foreground">
                      Changes below apply to all selected vendors. Names are
                      filled individually; booking fees are used when available
                      unless you override the fee.
                    </p>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {template.variables
                      .filter(
                        (variable) =>
                          !mapping[variable].field.startsWith("vendor."),
                      )
                      .map((variable) => (
                        <Field key={variable}>
                          <FieldLabel htmlFor={`outreach-${variable}`}>
                            {mapping[variable].label}
                          </FieldLabel>
                          <Textarea
                            id={`outreach-${variable}`}
                            rows={2}
                            maxLength={1024}
                            value={
                              overrides[variable] ?? defaults[variable] ?? ""
                            }
                            onChange={(e) =>
                              setOverrides({
                                ...overrides,
                                [variable]: e.target.value,
                              })
                            }
                          />
                        </Field>
                      ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <p className="text-sm" role="status">
                {finished
                  ? `${Object.keys(results).length} results`
                  : `${ready.length} ready, ${drafts.length - ready.length} need attention`}
              </p>
              {(sending || finished) && (
                <Progress
                  value={(Object.keys(results).length / drafts.length) * 100}
                  aria-label="Outreach progress"
                />
              )}
              <Field>
                <FieldLabel>Recipient</FieldLabel>
                <Select
                  value={previewId}
                  onValueChange={(value) => setPreviewId(value ?? "")}
                  items={drafts.map((draft) => ({
                    value: draft.vendorId,
                    label: draft.name,
                  }))}
                >
                  <SelectTrigger aria-label="Preview recipient">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {drafts.map((draft) => (
                      <SelectItem key={draft.vendorId} value={draft.vendorId}>
                        {draft.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {preview && template && (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      {preview.phone || "No phone number"}
                    </p>
                    {!/^\+[1-9]\d{6,14}$/.test(preview.phone) && (
                      <FieldError>
                        Add a phone number with its country code to this vendor
                        before sending.
                      </FieldError>
                    )}
                    {template.variables.map((variable) => (
                      <Field key={variable}>
                        <FieldLabel htmlFor={`review-${variable}`}>
                          {mapping[variable].label}
                        </FieldLabel>
                        <Textarea
                          rows={2}
                          id={`review-${variable}`}
                          maxLength={1024}
                          value={preview.values[variable] ?? ""}
                          disabled={sending || finished}
                          onChange={(e) =>
                            setDrafts(
                              drafts.map((draft) =>
                                draft.vendorId === preview.vendorId
                                  ? {
                                      ...draft,
                                      values: {
                                        ...draft.values,
                                        [variable]: e.target.value,
                                      },
                                    }
                                  : draft,
                              ),
                            )
                          }
                        />
                      </Field>
                    ))}
                  </div>
                  <div className="space-y-3 lg:sticky lg:top-0 lg:self-start">
                    <p className="text-sm font-medium">Message preview</p>
                    <div className="whitespace-pre-wrap rounded-xl bg-primary/10 p-4 text-sm leading-6">
                      {templateText(template, preview.values)}
                    </div>
                    {template.buttons.map((label, index) => (
                      <p
                        key={index}
                        className="rounded-lg border px-3 py-2 text-center text-sm"
                      >
                        {label}
                      </p>
                    ))}
                    {template.variables.some(
                      (variable) =>
                        !preview.values[variable]?.trim() ||
                        preview.values[variable].trim().length > 1024,
                    ) && (
                      <FieldError>
                        Fill every field with 1 to 1,024 characters.
                      </FieldError>
                    )}
                  </div>
                </div>
              )}
              {Object.keys(results).length > 0 && (
                <ul className="divide-y border-t">
                  {drafts
                    .filter((draft) => results[draft.vendorId])
                    .map((draft) => {
                      const result = results[draft.vendorId];
                      return (
                        <li
                          key={draft.vendorId}
                          className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                        >
                          <div>
                            <p className="font-medium">{draft.name}</p>
                            <p
                              className={
                                result.error
                                  ? "text-destructive"
                                  : "text-muted-foreground"
                              }
                            >
                              {result.error ||
                                (result.duplicate
                                  ? "Already sent"
                                  : "Accepted for delivery")}
                            </p>
                          </div>
                          {result.chatId && (
                            <Link
                              className="underline underline-offset-4"
                              href={`/conversations/${result.chatId}`}
                            >
                              Open conversation
                            </Link>
                          )}
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center justify-end gap-3 border-t p-6">
          {!drafts.length ? (
            <Button
              disabled={loading || !event || !template}
              onClick={() => {
                if (!template || !event) return;
                setDrafts(
                  vendors.map((vendor) => ({
                    vendorId: vendor.id,
                    name:
                      vendor.shopName ||
                      `${vendor.firstName} ${vendor.lastName}`,
                    phone: vendor.phone ?? "",
                    values: {
                      ...templateValues(
                        template,
                        templateFields(
                          vendor,
                          event,
                          options?.fees.find(
                            (fee) =>
                              fee.eventId === event.id &&
                              fee.vendorId === vendor.id,
                          )?.feeCents,
                        ),
                      ),
                      ...overrides,
                    },
                  })),
                );
                setPreviewId(vendors[0].id);
              }}
            >
              Review {vendors.length}{" "}
              {vendors.length === 1 ? "message" : "messages"}
            </Button>
          ) : finished ? (
            <Button onClick={() => setOpen(false)}>Done</Button>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={sending}
                onClick={() => setDrafts([])}
              >
                Back
              </Button>
              <Button
                disabled={sending || !ready.length}
                onClick={async () => {
                  if (!template || !event) return;
                  setSending(true);
                  const initial = Object.fromEntries(
                    drafts
                      .filter((draft) => !ready.includes(draft))
                      .map((draft) => [
                        draft.vendorId,
                        {
                          error:
                            "Not sent: phone number or message fields need attention.",
                        },
                      ]),
                  );
                  setResults(initial);
                  try {
                    for (const draft of ready) {
                      let result: {
                        error: string;
                        chatId?: string;
                        duplicate?: boolean;
                      };
                      try {
                        result = await sendOutreach(
                          draft.vendorId,
                          event.id,
                          template.id,
                          draft.values,
                        );
                      } catch {
                        result = {
                          error:
                            "Send unconfirmed. Check the conversation before trying again.",
                        };
                      }
                      setResults((current) => ({
                        ...current,
                        [draft.vendorId]: result,
                      }));
                    }
                  } finally {
                    setSending(false);
                    setFinished(true);
                  }
                }}
              >
                {sending
                  ? `Sending ${Object.keys(results).length} of ${drafts.length}…`
                  : `Send ${ready.length} ${ready.length === 1 ? "message" : "messages"}`}
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
