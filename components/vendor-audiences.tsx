"use client";

import {
  getVendorAudiences,
  saveVendorAudience,
  deleteVendorAudience,
} from "@/actions/audiences";
import type { VendorAudienceFilters } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { useState, useTransition } from "react";

export function VendorAudiences({
  audiences: initial,
  filters,
  onApply,
}: {
  audiences: Awaited<ReturnType<typeof getVendorAudiences>>;
  filters: VendorAudienceFilters;
  onApply: (filters: VendorAudienceFilters) => void;
}) {
  const [audiences, setAudiences] = useState(initial);
  const [id, setId] = useState("");
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, startSaving] = useTransition();
  const selected = audiences.find((audience) => audience.id === id);
  const edited =
    selected &&
    Object.entries(filters).some(
      ([key, value]) =>
        selected.filters[key as keyof VendorAudienceFilters] !== value,
    );

  function save(asNew: boolean) {
    setError("");
    startSaving(async () => {
      try {
        const result = await saveVendorAudience(
          asNew ? null : (selected?.id ?? null),
          name,
          filters,
        );
        if (result.error || !result.audience) {
          setError(result.error);
          return;
        }
        const saved = result.audience;
        setAudiences((current) =>
          [
            ...current.filter((audience) => audience.id !== saved.id),
            saved,
          ].sort((a, b) => a.name.localeCompare(b.name)),
        );
        setId(saved.id);
        setOpen(false);
      } catch {
        setError("Audience couldn't be saved. Try again.");
      }
    });
  }

  return (
    <>
      <Select
        value={id || "custom"}
        onValueChange={(value) => {
          setId(value === "custom" ? "" : (value ?? ""));
          const audience = audiences.find((audience) => audience.id === value);
          if (audience) onApply(audience.filters);
        }}
        items={[
          { value: "custom", label: "Current filters" },
          ...audiences.map((audience) => ({
            value: audience.id,
            label: audience.name,
          })),
        ]}
      >
        <SelectTrigger aria-label="Saved audience">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="custom">Current filters</SelectItem>
          {audiences.map((audience) => (
            <SelectItem key={audience.id} value={audience.id}>
              {audience.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {edited && (
        <span className="self-center text-xs text-muted-foreground">
          Unsaved changes
        </span>
      )}
      <Sheet
        open={open}
        onOpenChange={(value) => {
          if (!pending) setOpen(value);
        }}
      >
        <Button
          variant="outline"
          onClick={() => {
            setName(selected?.name ?? "");
            setError("");
            setOpen(true);
          }}
        >
          {selected ? "Manage audience" : "Save audience"}
        </Button>
        <SheetContent showCloseButton={!pending}>
          <SheetHeader>
            <SheetTitle>
              {selected ? "Manage audience" : "Save audience"}
            </SheetTitle>
            <SheetDescription>
              Save the current filters. The matching vendor list updates as
              vendor and event records change.
            </SheetDescription>
          </SheetHeader>
          <form
            className="flex min-h-0 flex-1 flex-col gap-5 p-6"
            onSubmit={(e) => {
              e.preventDefault();
              save(false);
            }}
          >
            <Field>
              <FieldLabel htmlFor="audience-name">Audience name</FieldLabel>
              <Input
                id="audience-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={80}
                disabled={pending}
              />
            </Field>
            {error && <FieldError>{error}</FieldError>}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={pending}>
                {pending
                  ? "Saving…"
                  : selected
                    ? "Save changes"
                    : "Save audience"}
              </Button>
              {selected && (
                <Button
                  variant="outline"
                  type="button"
                  disabled={pending || !name.trim()}
                  onClick={() => save(true)}
                >
                  Save as new
                </Button>
              )}
            </div>
            {selected && (
              <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                <AlertDialogTrigger
                  render={
                    <Button
                      type="button"
                      variant="destructive"
                      className="mt-auto"
                      disabled={pending}
                    />
                  }
                >
                  Delete audience
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete {selected.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This removes the saved audience. Vendor records and
                      messages are kept.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  {error && <FieldError>{error}</FieldError>}
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>
                      Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                      type="button"
                      variant="destructive"
                      disabled={pending}
                      onClick={() => {
                        setError("");
                        startSaving(async () => {
                          try {
                            const result = await deleteVendorAudience(
                              selected.id,
                            );
                            if (result.error) {
                              setError(result.error);
                              return;
                            }
                            setAudiences((current) =>
                              current.filter(
                                (audience) => audience.id !== selected.id,
                              ),
                            );
                            setId("");
                            setConfirmDelete(false);
                            setOpen(false);
                          } catch {
                            setError(
                              "Audience couldn't be deleted. Try again.",
                            );
                          }
                        });
                      }}
                    >
                      {pending ? "Deleting…" : "Delete audience"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
