"use client";

import type { getVendors, getVendorEventHistory } from "@/actions/vendors";
import { Muted } from "@/components/typography";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { VendorOutreach } from "@/components/vendor-outreach";
import { VendorAudiences } from "@/components/vendor-audiences";
import type { getVendorAudiences } from "@/actions/audiences";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import { useState } from "react";

export function VendorList({
  vendors,
  history,
  audiences,
}: {
  vendors: Awaited<ReturnType<typeof getVendors>>;
  history: Awaited<ReturnType<typeof getVendorEventHistory>>;
  audiences: Awaited<ReturnType<typeof getVendorAudiences>>;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [eventId, setEventId] = useState("all");
  const [participation, setParticipation] = useState<"booked" | "attended">(
    "booked",
  );
  const pastEvents = [
    ...new Map(history.map((entry) => [entry.eventId, entry])).values(),
  ];
  const categories = [
    ...new Set(vendors.flatMap((vendor) => vendor.categories)),
  ].sort();
  const filtered = vendors.filter(
    (vendor) =>
      `${vendor.vendorCode} ${vendor.firstName} ${vendor.lastName} ${vendor.shopName ?? ""} ${vendor.instagram ?? ""} ${vendor.email ?? ""} ${vendor.city ?? ""} ${vendor.region ?? ""}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (category === "all" || vendor.categories.includes(category)) &&
      (eventId === "all" ||
        history.some(
          (entry) =>
            entry.vendorId === vendor.id &&
            entry.eventId === eventId &&
            (participation === "attended" ? entry.attended : entry.booked),
        )),
  );
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <VendorAudiences
          audiences={audiences}
          filters={{
            search: search.trim(),
            category: category === "all" ? null : category,
            eventId: eventId === "all" ? null : eventId,
            participation,
          }}
          onApply={(filters) => {
            setSearch(filters.search);
            setCategory(filters.category ?? "all");
            setEventId(filters.eventId ?? "all");
            setParticipation(filters.participation);
            setSelected([]);
          }}
        />
        <Input
          type="search"
          placeholder="Search vendors"
          aria-label="Search vendors"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-80"
        />
        <Select value={category} onValueChange={(value) => setCategory(value!)}>
          <SelectTrigger aria-label="Vendor category">
            <SelectValue>
              {category === "all" ? "All categories" : category}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={eventId}
          onValueChange={(value) => setEventId(value ?? "all")}
          items={[
            { value: "all", label: "All vendors" },
            ...pastEvents.map((event) => ({
              value: event.eventId,
              label: `${event.name}${event.startsAt ? ` · ${new Intl.DateTimeFormat("en-US", { timeZone: event.timezone, dateStyle: "medium" }).format(event.startsAt)}` : ""}`,
            })),
          ]}
        >
          <SelectTrigger aria-label="Past event">
            <SelectValue>
              {eventId !== "all" &&
              !pastEvents.some((event) => event.eventId === eventId)
                ? "Event unavailable"
                : undefined}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All vendors</SelectItem>
            {pastEvents.map((event) => (
              <SelectItem key={event.eventId} value={event.eventId}>
                {event.name}
                {event.startsAt
                  ? ` · ${new Intl.DateTimeFormat("en-US", { timeZone: event.timezone, dateStyle: "medium" }).format(event.startsAt)}`
                  : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {eventId !== "all" && (
          <Select
            value={participation}
            onValueChange={(value) =>
              setParticipation(value === "attended" ? "attended" : "booked")
            }
          >
            <SelectTrigger aria-label="Event participation">
              <SelectValue>
                {participation === "attended" ? "Attended" : "Booked"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="booked">Booked</SelectItem>
              <SelectItem value="attended">Attended</SelectItem>
            </SelectContent>
          </Select>
        )}
        <div className="ml-auto flex items-center gap-3">
          {selected.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {selected.length} selected
            </p>
          )}
          <VendorOutreach
            vendors={vendors.filter((vendor) => selected.includes(vendor.id))}
          />
        </div>
      </div>
      {selected.length > 50 && (
        <p className="text-sm text-destructive">
          Select up to 50 vendors per outreach.
        </p>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12 pl-6">
              <Checkbox
                aria-label="Select all filtered vendors"
                checked={
                  filtered.length > 0 &&
                  filtered.every((vendor) => selected.includes(vendor.id))
                }
                indeterminate={
                  filtered.some((vendor) => selected.includes(vendor.id)) &&
                  !filtered.every((vendor) => selected.includes(vendor.id))
                }
                onCheckedChange={(checked) =>
                  setSelected((current) =>
                    checked
                      ? [
                          ...new Set([
                            ...current,
                            ...filtered.map((vendor) => vendor.id),
                          ]),
                        ]
                      : current.filter(
                          (id) => !filtered.some((vendor) => vendor.id === id),
                        ),
                  )
                }
              />
            </TableHead>
            <TableHead className="px-6">Vendor</TableHead>
            <TableHead>Categories</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Contact</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map((vendor) => (
            <TableRow key={vendor.id}>
              <TableCell className="pl-6">
                <Checkbox
                  aria-label={`Select ${vendor.shopName || `${vendor.firstName} ${vendor.lastName}`}`}
                  checked={selected.includes(vendor.id)}
                  onCheckedChange={(checked) =>
                    setSelected((current) =>
                      checked
                        ? [...current, vendor.id]
                        : current.filter((id) => id !== vendor.id),
                    )
                  }
                />
              </TableCell>
              <TableCell className="px-6 py-6">
                <Link
                  className="font-medium hover:underline"
                  href={`/vendors/${vendor.id}`}
                >
                  {vendor.shopName || `${vendor.firstName} ${vendor.lastName}`}
                </Link>
                <Muted>
                  {vendor.instagram
                    ? `@${vendor.instagram}`
                    : `${vendor.firstName} ${vendor.lastName}`}
                </Muted>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  {vendor.vendorCode}
                </p>
              </TableCell>
              <TableCell className="whitespace-normal">
                {vendor.categories.join(", ") || "Not set"}
              </TableCell>
              <TableCell>
                {[vendor.city, vendor.region].filter(Boolean).join(", ") ||
                  "Not set"}
              </TableCell>
              <TableCell>
                <div>{vendor.email}</div>
                <Muted>{vendor.phone}</Muted>
                {!vendor.email && !vendor.phone && "Not set"}
              </TableCell>
            </TableRow>
          ))}
          {filtered.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={5}
                className="py-12 text-center text-muted-foreground"
              >
                {vendors.length === 0
                  ? "No vendors yet."
                  : "No vendors match these filters."}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </>
  );
}
