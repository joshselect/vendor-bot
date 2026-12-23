"use server";
import { db } from "@/db/drizzle";
import { applications, bookings, events, vendors } from "@/db/schema";
import { and, eq, getTableColumns, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { resolveAddress } from "@/actions/addresses";
import { getVendor } from "@/actions/vendors";
import { NeonDbError } from "@neondatabase/serverless";
import { parseMoney } from "@/lib/vendor-answers";

export const getEvents = async () => {
  const occupancy = db
    .select({
      eventId: applications.eventId,
      confirmedSpots:
        sql<number>`coalesce(sum(${bookings.spots}) filter (where ${bookings.status} = 'confirmed'), 0)::integer`.as(
          "confirmed_spots",
        ),
      heldSpots:
        sql<number>`coalesce(sum(${bookings.spots}) filter (where ${bookings.status} = 'held' and (${bookings.holdExpiresAt} is null or ${bookings.holdExpiresAt} > now())), 0)::integer`.as(
          "held_spots",
        ),
    })
    .from(bookings)
    .innerJoin(applications, eq(bookings.applicationId, applications.id))
    .groupBy(applications.eventId)
    .as("occupancy");

  const data = await db
    .select({
      ...getTableColumns(events),
      confirmedSpots: sql<number>`coalesce(${occupancy.confirmedSpots}, 0)::integer`,
      heldSpots: sql<number>`coalesce(${occupancy.heldSpots}, 0)::integer`,
      openSpots: sql<
        number | null
      >`${events.totalSpots} - coalesce(${occupancy.confirmedSpots}, 0) - coalesce(${occupancy.heldSpots}, 0)`,
    })
    .from(events)
    .leftJoin(occupancy, eq(events.id, occupancy.eventId));
  return data;
};

export type EventFormState = {
  error: string;
  values: Record<string, string>;
};

export async function saveEventVendor(
  eventId: string,
  vendorId: string | null,
  _previous: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  const values = Object.fromEntries(
    ["vendorId", "spots", "fee", "status"].map((key) => {
      const value = formData.get(key);
      return [key, typeof value === "string" ? value.trim() : ""];
    }),
  );
  if (vendorId) values.vendorId = vendorId;
  if (
    !/^\d+$/.test(values.spots) ||
    Number(values.spots) < 1 ||
    Number(values.spots) > 2147483647
  ) {
    return { error: "Enter a positive whole number of spots.", values };
  }
  if (!/^\d+(\.\d{1,2})?$/.test(values.fee)) {
    return {
      error: "Enter a fee of $0 or more with up to two decimal places.",
      values,
    };
  }
  const feeCents = parseMoney(values.fee);
  if (feeCents === null)
    return { error: "Fee must be $21,474,836.47 or less.", values };
  if (
    values.status !== "held" &&
    values.status !== "confirmed" &&
    !(vendorId && values.status === "canceled")
  )
    return { error: "Choose a booking state.", values };
  const event = await getEvent(eventId);
  if (!event) return { error: "This event no longer exists.", values };
  if (event.status !== "open" && !(vendorId && event.status === "closed"))
    return {
      error: vendorId
        ? "Bookings can only be edited for open or closed events."
        : "Open the event before adding vendors.",
      values,
    };
  if (event.totalSpots === null)
    return {
      error: "Set the event's total spots before adding vendors.",
      values,
    };
  if (!(await getVendor(values.vendorId)))
    return { error: "Select a vendor.", values };

  let added: boolean;
  if (vendorId) {
    const [, updated] = await db.$client.transaction(
      (tx) => [
        tx`select id from events where id = ${eventId} for update`,
        tx`update bookings b set status = ${values.status}::booking_status,
        spots = ${Number(values.spots)}, "feeCents" = ${feeCents},
        "confirmedAt" = case when ${values.status} = 'confirmed' then coalesce(b."confirmedAt", now()) else null end,
        "holdExpiresAt" = case when ${values.status} = 'held' and (b.status <> 'held' or b."holdExpiresAt" <= now()) then null else b."holdExpiresAt" end
        from applications a, events e
        where b."applicationId" = a.id and a."eventId" = e.id
          and e.id = ${eventId} and a."vendorId" = ${vendorId}
          and e.status in ('open', 'closed') and (${values.status} = 'canceled' or e."totalSpots" >= ${Number(values.spots)} + (
            select coalesce(sum(other.spots), 0) from bookings other
            join applications app on app.id = other."applicationId"
            where app."eventId" = e.id and other.id <> b.id
              and (other.status = 'confirmed' or (other.status = 'held'
                and (other."holdExpiresAt" is null or other."holdExpiresAt" > now())))
          )) returning b.id`,
      ],
      { isolationLevel: "ReadCommitted" },
    );
    if (updated.length === 0)
      return {
        error:
          "Check that the event is open and has enough spots for this booking.",
        values,
      };
  } else {
    try {
      const [, rows] = await db.$client.transaction(
        (tx) => [
          tx`select id from events where id = ${eventId} for update`,
          tx`with available as (
        select e.id from events e
        where e.id = ${eventId} and e.status = 'open'
          and e."totalSpots" >= ${Number(values.spots)} + (
            select coalesce(sum(b.spots), 0) from bookings b
            join applications a on a.id = b."applicationId"
            where a."eventId" = e.id and (b.status = 'confirmed'
              or (b.status = 'held' and (b."holdExpiresAt" is null or b."holdExpiresAt" > now())))
          )
      ), enrolled as (
        insert into applications ("vendorId", "eventId", status, answers, "reviewedAt")
        select v.id, available.id, 'approved',
          jsonb_build_object('firstName', v."firstName", 'lastName', v."lastName",
            'shopName', v."shopName", 'instagram', v.instagram, 'email', v.email,
            'phone', v.phone, 'city', v.city, 'region', v.region, 'categories', v.categories,
            'goodsDescription', v."goodsDescription", 'equipmentRequests', v."equipmentRequests"), now()
        from vendors v cross join available where v.id = ${values.vendorId}
        on conflict ("vendorId", "eventId") do update set status = 'approved', "reviewedAt" = now()
          where not exists (select 1 from bookings where "applicationId" = applications.id)
        returning id
      )
      insert into bookings ("applicationId", status, spots, "feeCents", "confirmedAt")
      select id, ${values.status}::booking_status, ${Number(values.spots)}, ${feeCents},
        case when ${values.status} = 'confirmed' then now() else null end
      from enrolled returning id`,
        ],
        { isolationLevel: "ReadCommitted" },
      );
      added = rows.length > 0;
    } catch (error) {
      if (error instanceof NeonDbError && error.code === "23505")
        return {
          error: "This vendor already has a booking for this event.",
          values,
        };
      throw error;
    }
    if (!added)
      return {
        error:
          "Booking couldn't be saved. Check the event status, available spots, and existing bookings.",
        values,
      };
  }
  revalidatePath("/");
  revalidatePath("/events");
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/applications");
  revalidatePath(`/events/${eventId}/applications`);
  revalidatePath(`/events/${eventId}/vendors/${values.vendorId}/edit`);
  revalidatePath(`/vendors/${values.vendorId}`);
  revalidatePath("/vendors");
  revalidatePath("/follow-ups");
  redirect(`/events/${eventId}`);
}

export async function getEventRoster(eventId: string) {
  return db
    .select({
      vendorId: vendors.id,
      vendorCode: vendors.vendorCode,
      applicationId: applications.id,
      bookingId: bookings.id,
      firstName: vendors.firstName,
      lastName: vendors.lastName,
      shopName: vendors.shopName,
      instagram: vendors.instagram,
      categories: vendors.categories,
      applicationStatus: applications.status,
      bookingStatus: sql<typeof bookings.$inferSelect.status | null>`case
      when ${bookings.status} = 'held' and ${bookings.holdExpiresAt} <= now()
      then 'expired' else ${bookings.status} end`,
      spots: bookings.spots,
      feeCents: bookings.feeCents,
      paidCents: sql<number>`coalesce((select sum(case when p.kind = 'payment' then p."amountCents" else -p."amountCents" end) from payments p where p."bookingId" = ${bookings.id}), 0)::integer`,
      chatId: sql<
        string | null
      >`(select c."externalConversationId" from conversations c where c."vendorId" = ${vendors.id} order by c."lastInboundAt" desc nulls last limit 1)`,
      attendedAt: bookings.attendedAt,
    })
    .from(applications)
    .innerJoin(vendors, eq(applications.vendorId, vendors.id))
    .leftJoin(bookings, eq(bookings.applicationId, applications.id))
    .where(eq(applications.eventId, eventId))
    .orderBy(vendors.shopName, vendors.lastName, vendors.firstName);
}

export async function getEvent(eventId: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      eventId,
    )
  ) {
    return undefined;
  }
  const [event] = await db
    .select({
      ...getTableColumns(events),
      date: sql<
        string | null
      >`to_char(${events.startsAt} at time zone ${events.timezone}, 'YYYY-MM-DD')`,
      startTime: sql<
        string | null
      >`to_char(${events.startsAt} at time zone ${events.timezone}, 'HH24:MI')`,
      endTime: sql<
        string | null
      >`to_char(${events.endsAt} at time zone ${events.timezone}, 'HH24:MI')`,
      paymentDeadlineDate: sql<
        string | null
      >`to_char(${events.paymentDeadline} at time zone ${events.timezone}, 'YYYY-MM-DD')`,
    })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  return event;
}

export async function saveEvent(
  eventId: string | null,
  _previousState: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  const values = Object.fromEntries(
    [
      "name",
      "date",
      "startTime",
      "endTime",
      "timezone",
      "location",
      "locationId",
      "vendorInstructions",
      "totalSpots",
      "defaultFee",
      "spaceDescription",
      "paymentDeadline",
      "status",
    ].map((key) => {
      const value = formData.get(key);
      return [key, typeof value === "string" ? value.trim() : ""];
    }),
  );
  const currentEvent = eventId ? await getEvent(eventId) : undefined;
  if (eventId && !currentEvent) {
    return { error: "This event no longer exists.", values };
  }
  if (formData.get("intent") === "delete") {
    if (!currentEvent || currentEvent.status !== "draft")
      return { error: "Only draft events can be deleted.", values };
    try {
      const [, , , , , deleted] = await db.$client.transaction((tx) => [
        tx`select id from events where id = ${currentEvent.id} for update`,
        tx`update registration_sessions s set "eventId" = null, "applicationId" = null,
          "bookingId" = null, step = 'idle', answers = '{}', choices = '[]', method = null, "amountCents" = null, "updatedAt" = now()
          where exists (select 1 from events where id = ${currentEvent.id} and status = 'draft')
          and (s."eventId" = ${currentEvent.id} or s."applicationId" in (select id from applications where "eventId" = ${currentEvent.id})
            or s."bookingId" in (select b.id from bookings b join applications a on a.id = b."applicationId" where a."eventId" = ${currentEvent.id}))`,
        tx`delete from payment_claims c using bookings b, applications a, events e
          where c."bookingId" = b.id and b."applicationId" = a.id and a."eventId" = e.id
          and e.id = ${currentEvent.id} and e.status = 'draft'`,
        tx`delete from bookings b using applications a, events e
          where b."applicationId" = a.id and a."eventId" = e.id and e.id = ${currentEvent.id} and e.status = 'draft'`,
        tx`delete from applications a using events e
          where a."eventId" = e.id and e.id = ${currentEvent.id} and e.status = 'draft'`,
        tx`delete from events where id = ${currentEvent.id} and status = 'draft' returning id`,
      ]);
      if (!deleted.length)
        return { error: "This event changed. Reload before deleting.", values };
    } catch (error) {
      if (error instanceof NeonDbError && error.code === "23503")
        return {
          error: "This draft has payment history and can't be deleted.",
          values,
        };
      throw error;
    }
    revalidatePath("/events");
    revalidatePath(`/events/${currentEvent.id}`, "layout");
    revalidatePath("/follow-ups");
    revalidatePath("/applications");
    revalidatePath("/payments");
    revalidatePath("/vendors");
    revalidatePath("/vendors/[vendorId]", "page");
    revalidatePath("/conversations", "layout");
    revalidatePath("/");
    redirect("/events");
  }
  if (!values.name) return { error: "Enter an event name.", values };
  const allowedStatuses =
    currentEvent?.status === "completed" || currentEvent?.status === "canceled"
      ? [currentEvent.status]
      : currentEvent && currentEvent.status !== "draft"
        ? ["open", "closed", "completed", "canceled"]
        : ["draft", "open"];
  if (!allowedStatuses.includes(values.status)) {
    return { error: "Choose an event action before saving.", values };
  }
  const copyFromId = String(formData.get("copyFrom") ?? "");
  const sourceEvent =
    currentEvent ?? (copyFromId ? await getEvent(copyFromId) : undefined);
  if (copyFromId && !sourceEvent)
    return { error: "The source event no longer exists.", values };
  values.timezone = sourceEvent?.timezone ?? "America/New_York";
  if (values.location && values.location !== sourceEvent?.location) {
    const result = await resolveAddress(values.locationId);
    if (result.error) return { error: result.error, values };
    const address = result.addresses[0];
    if (!address)
      return { error: "Select an address from the search results.", values };
    values.location = address.label;
    values.timezone = address.timezone;
  }
  if (
    !values.location &&
    (values.date ||
      values.startTime ||
      values.endTime ||
      values.paymentDeadline)
  ) {
    return {
      error: "Select an address before setting event dates and times.",
      values,
    };
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: values.timezone });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return {
      error: "Enter a valid timezone, such as America/New_York.",
      values,
    };
  }
  for (const key of ["date", "paymentDeadline"]) {
    const value = values[key];
    const date = new Date(`${value}T00:00:00Z`);
    if (
      value &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value)
    ) {
      return {
        error:
          key === "date"
            ? "Enter a valid event date."
            : "Enter a valid payment deadline.",
        values,
      };
    }
  }
  for (const key of ["startTime", "endTime"]) {
    if (values[key] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(values[key])) {
      return {
        error:
          key === "startTime"
            ? "Enter a valid start time."
            : "Enter a valid end time.",
        values,
      };
    }
  }
  if (Boolean(values.date) !== Boolean(values.startTime)) {
    return { error: "Enter both the event date and start time.", values };
  }
  if (
    values.endTime &&
    (!values.startTime || values.endTime <= values.startTime)
  ) {
    return {
      error: "End time must be later than start time on the same day.",
      values,
    };
  }
  if (
    values.totalSpots &&
    (!/^\d+$/.test(values.totalSpots) ||
      Number(values.totalSpots) < 1 ||
      Number(values.totalSpots) > 2147483647)
  ) {
    return {
      error: "Enter a whole number from 1 to 2,147,483,647 for total spots.",
      values,
    };
  }
  if (values.defaultFee && !/^\d+(\.\d{1,2})?$/.test(values.defaultFee)) {
    return {
      error: "Enter a vendor fee of $0 or more with up to two decimal places.",
      values,
    };
  }
  const defaultFeeCents = values.defaultFee
    ? parseMoney(values.defaultFee)
    : null;
  if (values.defaultFee && defaultFeeCents === null) {
    return { error: "Vendor fee must be $21,474,836.47 or less.", values };
  }
  if (
    values.status !== "draft" &&
    (!values.date ||
      !values.startTime ||
      !values.endTime ||
      !values.location ||
      !values.totalSpots ||
      !values.defaultFee)
  ) {
    return {
      error:
        "Enter the date, start and end times, location, total spots, and vendor fee.",
      values,
    };
  }

  const status: typeof events.$inferSelect.status =
    values.status as typeof events.$inferSelect.status;
  const eventData = {
    name: values.name,
    status,
    timezone: values.timezone,
    startsAt: values.date
      ? sql`${`${values.date} ${values.startTime}`}::timestamp at time zone ${values.timezone}`
      : null,
    endsAt: values.endTime
      ? sql`${`${values.date} ${values.endTime}`}::timestamp at time zone ${values.timezone}`
      : null,
    location: values.location || null,
    vendorInstructions: values.vendorInstructions || null,
    totalSpots: values.totalSpots ? Number(values.totalSpots) : null,
    defaultFeeCents,
    spaceDescription: values.spaceDescription || null,
    paymentDeadline:
      currentEvent &&
      values.paymentDeadline === (currentEvent.paymentDeadlineDate ?? "") &&
      values.timezone === currentEvent.timezone
        ? currentEvent.paymentDeadline
        : values.paymentDeadline
          ? sql`${`${values.paymentDeadline} 23:59:59`}::timestamp at time zone ${values.timezone}`
          : null,
  };

  if (currentEvent) {
    const reservedSpots = sql`(
      select coalesce(sum(${bookings.spots}), 0)
      from ${bookings}
      inner join ${applications} on ${bookings.applicationId} = ${applications.id}
      where ${applications.eventId} = ${events.id}
        and (${bookings.status} = 'confirmed'
          or (${bookings.status} = 'held'
            and (${bookings.holdExpiresAt} is null or ${bookings.holdExpiresAt} > now())))
    )`;
    const update = db
      .update(events)
      .set(eventData)
      .where(
        and(
          eq(events.id, currentEvent.id),
          eq(events.status, currentEvent.status),
          eventData.totalSpots === null
            ? sql`${reservedSpots} = 0`
            : sql`${eventData.totalSpots} >= ${reservedSpots}`,
        ),
      )
      .returning({ id: events.id })
      .toSQL();
    const [, updated] = await db.$client.transaction(
      (tx) => [
        tx`select id from events where id = ${currentEvent.id} for update`,
        tx.query(update.sql, update.params),
      ],
      { isolationLevel: "ReadCommitted" },
    );
    if (updated.length === 0) {
      return {
        error:
          "Event couldn't be saved. Reload it and check its status and booked spots.",
        values,
      };
    }
    revalidatePath(`/events/${currentEvent.id}`);
    revalidatePath(`/events/${currentEvent.id}/edit`);
  } else {
    await db.insert(events).values(eventData);
  }
  revalidatePath("/");
  revalidatePath("/events");
  revalidatePath("/applications");
  revalidatePath("/events/[eventId]/applications", "page");
  revalidatePath("/vendors");
  revalidatePath("/follow-ups");
  redirect("/events");
}
