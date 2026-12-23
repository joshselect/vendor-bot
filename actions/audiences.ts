"use server";

import { db } from "@/db/drizzle";
import { vendorAudiences, type VendorAudienceFilters } from "@/db/schema";
import { eq } from "drizzle-orm";
import { NeonDbError } from "@neondatabase/serverless";
import { revalidatePath } from "next/cache";

export async function getVendorAudiences() {
  return db.select().from(vendorAudiences).orderBy(vendorAudiences.name);
}

export async function saveVendorAudience(
  id: string | null,
  name: string,
  filters: VendorAudienceFilters,
) {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80)
    return { error: "Enter an audience name with 1 to 80 characters." };
  if (
    !filters ||
    typeof filters.search !== "string" ||
    filters.search.length > 500 ||
    (filters.category !== null &&
      (typeof filters.category !== "string" ||
        filters.category.length > 500)) ||
    (filters.eventId !== null &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        filters.eventId,
      )) ||
    !["booked", "attended"].includes(filters.participation)
  )
    return { error: "Choose valid vendor filters before saving." };
  if (
    id &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    return { error: "Audience not found." };
  const values = {
    name: name.trim(),
    filters: {
      search: filters.search.trim(),
      category: filters.category,
      eventId: filters.eventId,
      participation: filters.participation,
    },
  };
  try {
    const [audience] = id
      ? await db
          .update(vendorAudiences)
          .set(values)
          .where(eq(vendorAudiences.id, id))
          .returning()
      : await db.insert(vendorAudiences).values(values).returning();
    if (!audience) return { error: "This audience no longer exists." };
    revalidatePath("/vendors");
    return { error: "", audience };
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    if (cause instanceof NeonDbError && cause.code === "23505")
      return { error: "An audience with this name already exists." };
    throw error;
  }
}

export async function deleteVendorAudience(id: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    return { error: "Audience not found." };
  await db.delete(vendorAudiences).where(eq(vendorAudiences.id, id));
  revalidatePath("/vendors");
  return { error: "" };
}
