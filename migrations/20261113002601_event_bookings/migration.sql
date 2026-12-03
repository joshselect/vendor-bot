CREATE TYPE "application_status" AS ENUM('draft', 'submitted', 'under_review', 'approved', 'waitlisted', 'declined', 'withdrawn');--> statement-breakpoint
CREATE TYPE "booking_status" AS ENUM('held', 'confirmed', 'canceled', 'expired');--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"vendorId" uuid NOT NULL,
	"eventId" uuid NOT NULL,
	"status" "application_status" DEFAULT 'draft'::"application_status" NOT NULL,
	"answers" jsonb,
	"submittedAt" timestamp with time zone,
	"reviewedAt" timestamp with time zone,
	"reviewedBy" text,
	"reviewNote" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_vendor_event" UNIQUE("vendorId","eventId")
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"applicationId" uuid NOT NULL UNIQUE,
	"status" "booking_status" DEFAULT 'held'::"booking_status" NOT NULL,
	"spots" integer DEFAULT 1 NOT NULL,
	"feeCents" integer NOT NULL,
	"holdExpiresAt" timestamp with time zone,
	"confirmedAt" timestamp with time zone,
	"attendedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_spots_positive" CHECK ("spots" > 0),
	CONSTRAINT "booking_fee_nonnegative" CHECK ("feeCents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"vendorNumber" integer UNIQUE GENERATED ALWAYS AS IDENTITY (sequence name "vendors_vendorNumber_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"firstName" text NOT NULL,
	"lastName" text NOT NULL,
	"shopName" text,
	"instagram" text,
	"email" text,
	"phone" text,
	"city" text,
	"region" text,
	"categories" text[] DEFAULT '{}'::text[] NOT NULL,
	"goodsDescription" text,
	"equipmentRequests" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" RENAME COLUMN "vendorFeeCents" TO "defaultFeeCents";--> statement-breakpoint
ALTER TABLE "events" RENAME COLUMN "spacePerSpot" TO "spaceDescription";--> statement-breakpoint
CREATE INDEX "application_review_queue" ON "applications" ("eventId","status");--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_vendorId_vendors_id_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id");--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_eventId_events_id_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_applicationId_applications_id_fkey" FOREIGN KEY ("applicationId") REFERENCES "applications"("id");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "event_spots_positive" CHECK ("totalSpots" > 0);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "event_fee_nonnegative" CHECK ("defaultFeeCents" >= 0);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "event_dates_ordered" CHECK ("endsAt" > "startsAt");