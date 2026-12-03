"use client";

import { saveVendor } from "@/actions/vendors";
import type { getVendor } from "@/actions/vendors";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldLabel,
  FieldGroup,
  FieldError,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import Link from "next/link";
import { useActionState } from "react";

export function VendorForm({
  vendor,
}: {
  vendor?: Awaited<ReturnType<typeof getVendor>>;
}) {
  const [state, action, pending] = useActionState(
    saveVendor.bind(null, vendor?.id ?? null),
    {
      error: "",
      values: vendor
        ? {
            firstName: vendor.firstName,
            lastName: vendor.lastName,
            shopName: vendor.shopName ?? "",
            instagram: vendor.instagram ?? "",
            email: vendor.email ?? "",
            phone: vendor.phone ?? "",
            city: vendor.city ?? "",
            region: vendor.region ?? "",
            categories: vendor.categories.join(", "),
            goodsDescription: vendor.goodsDescription ?? "",
            equipmentRequests: vendor.equipmentRequests ?? "",
          }
        : {},
    },
  );
  return (
    <form
      action={action}
      aria-busy={pending}
      className="flex max-w-4xl flex-col gap-7"
    >
      {state.error && <FieldError>{state.error}</FieldError>}
      <fieldset disabled={pending}>
        <legend className="sr-only">Vendor details</legend>
        <FieldGroup className="grid gap-6 sm:grid-cols-2">
          {[
            {
              name: "firstName",
              label: "First name",
              required: true,
              autoComplete: "given-name",
            },
            {
              name: "lastName",
              label: "Last name",
              required: true,
              autoComplete: "family-name",
            },
            {
              name: "shopName",
              label: "Shop name",
              autoComplete: "organization",
            },
            {
              name: "instagram",
              label: "Instagram username",
              placeholder: "@shopname",
            },
            {
              name: "email",
              label: "Email",
              type: "email",
              autoComplete: "email",
            },
            { name: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
            { name: "city", label: "City", autoComplete: "address-level2" },
            {
              name: "region",
              label: "State",
              autoComplete: "address-level1",
            },
          ].map(({ name, label, ...props }) => (
            <Field key={name}>
              <FieldLabel htmlFor={name}>{label}</FieldLabel>
              <Input
                id={name}
                name={name}
                defaultValue={state.values[name]}
                {...props}
              />
            </Field>
          ))}
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="categories">Categories</FieldLabel>
            <Input
              id="categories"
              name="categories"
              placeholder="Clothing, jewelry"
              defaultValue={state.values.categories}
            />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="goodsDescription">What they sell</FieldLabel>
            <Textarea
              id="goodsDescription"
              name="goodsDescription"
              defaultValue={state.values.goodsDescription}
            />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="equipmentRequests">
              Equipment requests
            </FieldLabel>
            <Textarea
              id="equipmentRequests"
              name="equipmentRequests"
              defaultValue={state.values.equipmentRequests}
            />
          </Field>
        </FieldGroup>
      </fieldset>
      <div className="flex justify-end gap-3 border-t pt-6">
        <Button
          nativeButton={false}
          variant="ghost"
          render={<Link href={vendor ? `/vendors/${vendor.id}` : "/vendors"} />}
          disabled={pending}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : vendor ? "Save changes" : "Add vendor"}
        </Button>
      </div>
    </form>
  );
}
