"use client";

import type { getVendors } from "@/actions/vendors";
import { Muted } from "@/components/typography";
import { Input } from "@/components/ui/input";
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
}: {
  vendors: Awaited<ReturnType<typeof getVendors>>;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const categories = [
    ...new Set(vendors.flatMap((vendor) => vendor.categories)),
  ].sort();
  const filtered = vendors.filter(
    (vendor) =>
      `${vendor.vendorCode} ${vendor.firstName} ${vendor.lastName} ${vendor.shopName ?? ""} ${vendor.instagram ?? ""} ${vendor.email ?? ""} ${vendor.city ?? ""} ${vendor.region ?? ""}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (category === "all" || vendor.categories.includes(category)),
  );
  return (
    <>
      <div className="flex flex-wrap gap-3">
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
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-6">Vendor</TableHead>
            <TableHead>Categories</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Contact</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map((vendor) => (
            <TableRow key={vendor.id}>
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
                colSpan={4}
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
