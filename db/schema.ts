import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const eventStatus = pgEnum("event_status", [
  "draft",
  "open",
  "closed",
  "completed",
  "canceled",
]);

export const applicationStatus = pgEnum("application_status", [
  "draft",
  "submitted",
  "under_review",
  "approved",
  "waitlisted",
  "declined",
  "withdrawn",
]);

export const bookingStatus = pgEnum("booking_status", [
  "held",
  "confirmed",
  "canceled",
  "expired",
]);

export const claimStatus = pgEnum("claim_status", [
  "pending",
  "verified",
  "rejected",
]);
export const paymentMethod = pgEnum("payment_method", [
  "venmo",
  "cash_app",
  "paypal",
  "zelle",
  "cash",
  "other",
]);
export const paymentKind = pgEnum("payment_kind", ["payment", "refund"]);
export const messageDirection = pgEnum("message_direction", [
  "inbound",
  "outbound",
]);
export const messageStatus = pgEnum("message_status", [
  "received",
  "queued",
  "sent",
  "delivered",
  "read",
  "failed",
  "unknown",
]);

export const vendors = pgTable("vendors", {
  id: uuid().defaultRandom().primaryKey(),
  vendorNumber: integer().generatedAlwaysAsIdentity().unique(),
  vendorCode: text()
    .notNull()
    .unique()
    .default(
      sql`'V-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))`,
    ),
  firstName: text().notNull(),
  lastName: text().notNull(),
  shopName: text(),
  instagram: text(),
  email: text(),
  phone: text(),
  city: text(),
  region: text(),
  categories: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  goodsDescription: text(),
  equipmentRequests: text(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

export const events = pgTable(
  "events",
  {
    id: uuid().defaultRandom().primaryKey(),
    name: text().notNull(),
    status: eventStatus().default("draft").notNull(),

    startsAt: timestamp({ withTimezone: true }),
    endsAt: timestamp({ withTimezone: true }),
    timezone: text().default("America/New_York").notNull(),
    location: text(),
    vendorInstructions: text(),

    totalSpots: integer(),
    defaultFeeCents: integer(),
    spaceDescription: text(),
    paymentDeadline: timestamp({ withTimezone: true }),

    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("event_spots_positive", sql`${t.totalSpots} > 0`),
    check("event_fee_nonnegative", sql`${t.defaultFeeCents} >= 0`),
    check("event_dates_ordered", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const applications = pgTable(
  "applications",
  {
    id: uuid().defaultRandom().primaryKey(),
    vendorId: uuid()
      .notNull()
      .references(() => vendors.id),
    eventId: uuid()
      .notNull()
      .references(() => events.id),
    status: applicationStatus().default("draft").notNull(),
    // Preserve submitted details when the vendor profile changes.
    answers: jsonb().$type<{
      firstName: string;
      lastName: string;
      shopName: string | null;
      instagram: string | null;
      email: string | null;
      phone: string | null;
      city: string | null;
      region: string | null;
      categories: string[];
      goodsDescription: string | null;
      equipmentRequests: string | null;
    }>(),
    submittedAt: timestamp({ withTimezone: true }),
    reviewedAt: timestamp({ withTimezone: true }),
    reviewedBy: text(),
    reviewNote: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique("application_vendor_event").on(t.vendorId, t.eventId),
    index("application_review_queue").on(t.eventId, t.status),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid().defaultRandom().primaryKey(),
    applicationId: uuid()
      .notNull()
      .unique()
      .references(() => applications.id),
    status: bookingStatus().default("held").notNull(),
    spots: integer().default(1).notNull(),
    feeCents: integer().notNull(),
    holdExpiresAt: timestamp({ withTimezone: true }),
    confirmedAt: timestamp({ withTimezone: true }),
    attendedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("booking_spots_positive", sql`${t.spots} > 0`),
    check("booking_fee_nonnegative", sql`${t.feeCents} >= 0`),
  ],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid().defaultRandom().primaryKey(),
    vendorId: uuid().references(() => vendors.id),
    externalConversationId: text().notNull().unique(),
    externalContactId: text().notNull(),
    senderId: text().notNull(),
    phone: text().notNull(),
    displayName: text(),
    lastInboundAt: timestamp({ withTimezone: true }),
    lastReadAt: timestamp({ withTimezone: true }),
    followUpAt: timestamp({ withTimezone: true }),
    blockedAt: timestamp({ withTimezone: true }),
    syncedAt: timestamp({ withTimezone: true }),
    processingMessageId: text(),
    processingUntil: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("conversation_vendor").on(t.vendorId)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid().defaultRandom().primaryKey(),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id),
    externalMessageId: text().unique(),
    requestKey: text().unique(),
    eventId: uuid().references(() => events.id),
    vendorId: uuid().references(() => vendors.id),
    templateName: text(),
    direction: messageDirection().notNull(),
    body: text(),
    attachments: jsonb()
      .$type<Array<{ fileId: string; fileName?: string; mimeType?: string }>>()
      .default([])
      .notNull(),
    sentBy: text(),
    status: messageStatus().notNull(),
    error: text(),
    externalUpdatedAt: timestamp({ withTimezone: true }),
    processedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("message_conversation_history").on(t.conversationId, t.createdAt),
    index("message_event_history").on(t.eventId, t.createdAt),
  ],
);

export const paymentClaims = pgTable(
  "payment_claims",
  {
    id: uuid().defaultRandom().primaryKey(),
    bookingId: uuid()
      .notNull()
      .references(() => bookings.id),
    messageId: uuid()
      .unique()
      .references(() => messages.id),
    method: paymentMethod().notNull(),
    claimedAmountCents: integer().notNull(),
    payerName: text(),
    payerHandle: text(),
    status: claimStatus().default("pending").notNull(),
    reviewedBy: text(),
    reviewedAt: timestamp({ withTimezone: true }),
    reviewNote: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("claim_amount_positive", sql`${t.claimedAmountCents} > 0`),
    index("payment_claim_review_queue").on(t.status, t.createdAt),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid().defaultRandom().primaryKey(),
    bookingId: uuid()
      .notNull()
      .references(() => bookings.id),
    claimId: uuid()
      .unique()
      .references(() => paymentClaims.id),
    method: paymentMethod().notNull(),
    kind: paymentKind().notNull(),
    amountCents: integer().notNull(),
    receivingAccount: text(),
    externalTransactionId: text(),
    occurredAt: timestamp({ withTimezone: true }).notNull(),
    recordedBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("payment_amount_positive", sql`${t.amountCents} > 0`),
    unique("payment_external_transaction").on(
      t.method,
      t.receivingAccount,
      t.externalTransactionId,
    ),
    index("payment_booking").on(t.bookingId),
  ],
);

export type VendorAudienceFilters = {
  search: string;
  category: string | null;
  eventId: string | null;
  participation: "booked" | "attended";
};

export const vendorAudiences = pgTable("vendor_audiences", {
  id: uuid().defaultRandom().primaryKey(),
  name: text().notNull().unique(),
  filters: jsonb().$type<VendorAudienceFilters>().notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

export const vendorNotes = pgTable(
  "vendor_notes",
  {
    id: uuid().defaultRandom().primaryKey(),
    vendorId: uuid()
      .notNull()
      .references(() => vendors.id),
    body: text().notNull(),
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("vendor_note_history").on(t.vendorId, t.createdAt)],
);

export const registrationSessions = pgTable("registration_sessions", {
  conversationId: uuid()
    .primaryKey()
    .references(() => conversations.id),
  applicationId: uuid().references(() => applications.id),
  eventId: uuid().references(() => events.id),
  bookingId: uuid().references(() => bookings.id),
  step: text().notNull(),
  answers: jsonb().$type<Record<string, string>>().default({}).notNull(),
  choices: jsonb().$type<string[]>().default([]).notNull(),
  method: paymentMethod(),
  amountCents: integer(),
  updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

export const webhookEvents = pgTable("webhook_events", {
  id: text().primaryKey(),
  messageId: text().notNull(),
  type: text().notNull(),
  processedAt: timestamp({ withTimezone: true }),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
