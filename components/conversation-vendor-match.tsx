"use client";

import { matchConversationVendor } from "@/actions/conversations";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from "@/components/ui/combobox";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import Link from "next/link";
import { useActionState } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react";

export function ConversationVendorMatch({
  chatId,
  vendors,
}: {
  chatId: string;
  vendors: {
    id: string;
    firstName: string;
    lastName: string;
    shopName: string | null;
  }[];
}) {
  const [state, action, pending] = useActionState(
    matchConversationVendor.bind(null, chatId),
    { error: "" },
  );
  if (vendors.length === 0)
    return (
      <Button
        nativeButton={false}
        variant="outline"
        size="sm"
        render={<Link href="/vendors/new" />}
      >
        Add vendor
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    );
  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <Field>
        <FieldLabel htmlFor="match-vendor">Vendor</FieldLabel>
        <Combobox<(typeof vendors)[number]>
          items={vendors}
          name="vendorId"
          disabled={pending}
          itemToStringValue={(vendor) => vendor.id}
          itemToStringLabel={(vendor) =>
            `${vendor.shopName ? `${vendor.shopName} · ` : ""}${vendor.firstName} ${vendor.lastName}`
          }
        >
          <ComboboxInput
            id="match-vendor"
            placeholder="Search vendors"
            required
          />
          <ComboboxContent>
            <ComboboxEmpty>No vendors found.</ComboboxEmpty>
            <ComboboxList>
              {(vendor) => (
                <ComboboxItem key={vendor.id} value={vendor}>
                  {vendor.shopName ? `${vendor.shopName} · ` : ""}
                  {vendor.firstName} {vendor.lastName}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </Field>
      {state.error && <FieldError>{state.error}</FieldError>}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Matching…" : "Match vendor"}
      </Button>
    </form>
  );
}
