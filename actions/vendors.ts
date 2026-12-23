"use server";

import { db } from "@/db/drizzle";
import {
  applications,
  bookings,
  conversations,
  events,
  vendors,
  vendorNotes,
} from "@/db/schema";
import { and, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function getVendors() {
  return db
    .select()
    .from(vendors)
    .orderBy(vendors.shopName, vendors.lastName, vendors.firstName);
}

export async function getVendorEventHistory() {
  return db
    .select({
      vendorId: applications.vendorId,
      eventId: events.id,
      name: events.name,
      startsAt: events.startsAt,
      timezone: events.timezone,
      booked: sql<boolean>`coalesce(${bookings.status} = 'confirmed', false)`,
      attended: sql<boolean>`${bookings.attendedAt} is not null`,
    })
    .from(events)
    .leftJoin(applications, eq(applications.eventId, events.id))
    .leftJoin(bookings, eq(bookings.applicationId, applications.id))
    .where(
      and(
        inArray(events.status, ["open", "closed", "completed"]),
        or(
          eq(events.status, "completed"),
          lt(sql`coalesce(${events.endsAt}, ${events.startsAt})`, sql`now()`),
        ),
      ),
    )
    .orderBy(desc(events.startsAt), events.name);
}

export async function getVendor(vendorId: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      vendorId,
    )
  )
    return undefined;
  const [vendor] = await db
    .select()
    .from(vendors)
    .where(eq(vendors.id, vendorId))
    .limit(1);
  return vendor;
}

export async function getVendorHistory(vendorId: string) {
  return db
    .select({
      eventId: events.id,
      eventStatus: events.status,
      name: events.name,
      startsAt: events.startsAt,
      timezone: events.timezone,
      applicationStatus: applications.status,
      bookingStatus: sql<
        typeof bookings.$inferSelect.status | null
      >`case when ${bookings.status} = 'held' and ${bookings.holdExpiresAt} <= now() then 'expired' else ${bookings.status} end`,
      spots: bookings.spots,
      feeCents: bookings.feeCents,
      attendedAt: bookings.attendedAt,
      bookingId: bookings.id,
      paidCents: sql<number>`coalesce((select sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end) from payments p where p."bookingId" = ${bookings.id}), 0)::integer`,
    })
    .from(applications)
    .innerJoin(events, eq(applications.eventId, events.id))
    .leftJoin(bookings, eq(bookings.applicationId, applications.id))
    .where(eq(applications.vendorId, vendorId))
    .orderBy(desc(events.startsAt));
}

export async function getVendorNotes(vendorId: string) {
  return db
    .select()
    .from(vendorNotes)
    .where(eq(vendorNotes.vendorId, vendorId))
    .orderBy(desc(vendorNotes.createdAt));
}

export async function addVendorNote(
  vendorId: string,
  _previous: { error: string },
  form: FormData,
) {
  const body = String(form.get("body") ?? "").trim();
  if (!body || body.length > 4000)
    return { error: "Enter a note with 1 to 4,000 characters." };
  if (!(await getVendor(vendorId))) return { error: "Vendor not found." };
  await db
    .insert(vendorNotes)
    .values({ vendorId, body, createdBy: "SELECT team" });
  revalidatePath(`/vendors/${vendorId}`);
  return { error: "" };
}

export async function getVendorConversations(vendorId: string) {
  return db
    .select()
    .from(conversations)
    .where(eq(conversations.vendorId, vendorId))
    .orderBy(desc(conversations.lastInboundAt));
}

export async function saveVendor(
  vendorId: string | null,
  _previous: { error: string; values: Record<string, string> },
  formData: FormData,
) {
  const values = Object.fromEntries(
    [
      "firstName",
      "lastName",
      "shopName",
      "instagram",
      "email",
      "phone",
      "city",
      "region",
      "categories",
      "goodsDescription",
      "equipmentRequests",
    ].map((key) => {
      const value = formData.get(key);
      return [key, typeof value === "string" ? value.trim() : ""];
    }),
  );
  if (!values.firstName || !values.lastName)
    return { error: "Enter the vendor's first and last name.", values };
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))
    return { error: "Enter a valid email address.", values };
  values.instagram = values.instagram.replace(/^@/, "");
  if (values.instagram && !/^[a-zA-Z0-9._]{1,30}$/.test(values.instagram))
    return { error: "Enter an Instagram username, such as @shopname.", values };
  const vendorData = {
    firstName: values.firstName,
    lastName: values.lastName,
    shopName: values.shopName || null,
    instagram: values.instagram || null,
    email: values.email || null,
    phone: values.phone || null,
    city: values.city || null,
    region: values.region || null,
    categories: [
      ...new Set(
        values.categories
          .split(",")
          .map((category) => category.trim())
          .filter(Boolean),
      ),
    ],
    goodsDescription: values.goodsDescription || null,
    equipmentRequests: values.equipmentRequests || null,
  };
  let savedId: string;
  if (vendorId) {
    if (!(await getVendor(vendorId)))
      return { error: "This vendor no longer exists.", values };
    const [saved] = await db
      .update(vendors)
      .set(vendorData)
      .where(eq(vendors.id, vendorId))
      .returning({ id: vendors.id });
    if (!saved) return { error: "This vendor no longer exists.", values };
    savedId = saved.id;
  } else {
    const [saved] = await db
      .insert(vendors)
      .values(vendorData)
      .returning({ id: vendors.id });
    savedId = saved.id;
  }
  revalidatePath("/vendors");
  revalidatePath("/follow-ups");
  revalidatePath(`/vendors/${savedId}`);
  revalidatePath(`/vendors/${savedId}/edit`);
  revalidatePath("/events/[eventId]", "page");
  revalidatePath("/applications");
  revalidatePath("/events/[eventId]/applications", "page");
  redirect(`/vendors/${savedId}`);
}
