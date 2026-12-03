CREATE TYPE "event_status" AS ENUM('draft', 'open', 'closed', 'completed', 'canceled');--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"status" "event_status" DEFAULT 'draft'::"event_status" NOT NULL,
	"startsAt" timestamp with time zone,
	"endsAt" timestamp with time zone,
	"timezone" text DEFAULT 'America/New_York' NOT NULL,
	"location" text,
	"vendorInstructions" text,
	"totalSpots" integer,
	"vendorFeeCents" integer,
	"spacePerSpot" text,
	"paymentDeadline" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
