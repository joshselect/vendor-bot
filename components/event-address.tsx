"use client";

import type { searchAddresses } from "@/actions/addresses";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from "@/components/ui/combobox";
import {
  Field,
  FieldLabel,
  FieldDescription,
  FieldError,
} from "@/components/ui/field";
import { useEffect, useState } from "react";

export function EventAddress({
  initialLocation,
  initialTimezone,
  initialPlaceId,
}: {
  initialLocation: string;
  initialTimezone: string;
  initialPlaceId: string;
}) {
  const [query, setQuery] = useState(initialLocation);
  const [selected, setSelected] = useState(
    initialLocation
      ? {
          label: initialLocation,
          timezone: initialTimezone,
          placeId: initialPlaceId,
        }
      : null,
  );
  const [result, setResult] = useState<
    Awaited<ReturnType<typeof searchAddresses>>
  >({ addresses: [], error: "" });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (query.trim().length < 3 || query === selected?.label) return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(
          `/api/addresses?${new URLSearchParams({ text: query })}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("Address search failed");
        const next: Awaited<ReturnType<typeof searchAddresses>> =
          await response.json();
        if (active) setResult(next);
      } catch {
        if (active)
          setResult({
            addresses: [],
            error: "Address search is unavailable. Try again.",
          });
      } finally {
        if (active) setLoading(false);
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, selected]);

  return (
    <Field>
      <FieldLabel htmlFor="location">Address</FieldLabel>
      <input type="hidden" name="location" value={selected?.label ?? ""} />
      <input type="hidden" name="locationId" value={selected?.placeId ?? ""} />
      <Combobox
        items={result.addresses}
        value={selected}
        inputValue={query}
        filter={null}
        itemToStringLabel={(item) => item.label}
        isItemEqualToValue={(a, b) => a.label === b.label}
        onInputValueChange={(value, details) => {
          if (
            details.reason === "input-change" ||
            details.reason === "input-clear"
          ) {
            setQuery(value);
            if (value !== selected?.label) setSelected(null);
            setResult({ addresses: [], error: "" });
            setLoading(false);
          }
        }}
        onValueChange={(value) => {
          setSelected(value);
          if (value) setQuery(value.label);
          setLoading(false);
        }}
      >
        <ComboboxInput
          id="location"
          showTrigger={false}
          autoComplete="off"
          placeholder="Search for an address"
        />
        <ComboboxContent>
          <ComboboxEmpty>
            {loading
              ? "Searching…"
              : query.length < 3
                ? "Enter at least three characters."
                : result.error || "No addresses found."}
          </ComboboxEmpty>
          <ComboboxList>
            {(item) => (
              <ComboboxItem key={item.label} value={item}>
                {item.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {selected && (
        <FieldDescription>Timezone: {selected.timezone}</FieldDescription>
      )}
      {result.error && <FieldError>{result.error}</FieldError>}
    </Field>
  );
}
