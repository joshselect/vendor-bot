CREATE TYPE "claim_status" AS ENUM('pending', 'verified', 'rejected');--> statement-breakpoint
CREATE TYPE "message_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "message_status" AS ENUM('received', 'queued', 'sent', 'delivered', 'read', 'failed', 'unknown');--> statement-breakpoint
CREATE TYPE "payment_kind" AS ENUM('payment', 'refund');--> statement-breakpoint
CREATE TYPE "payment_method" AS ENUM('venmo', 'cash_app', 'paypal', 'zelle', 'cash', 'other');--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"vendorId" uuid,
	"externalConversationId" text NOT NULL UNIQUE,
	"externalContactId" text NOT NULL,
	"senderId" text NOT NULL,
	"phone" text NOT NULL,
	"displayName" text,
	"lastInboundAt" timestamp with time zone,
	"lastReadAt" timestamp with time zone,
	"followUpAt" timestamp with time zone,
	"blockedAt" timestamp with time zone,
	"syncedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"conversationId" uuid NOT NULL,
	"externalMessageId" text UNIQUE,
	"requestKey" text UNIQUE,
	"direction" "message_direction" NOT NULL,
	"body" text,
	"attachments" jsonb DEFAULT '[]' NOT NULL,
	"sentBy" text,
	"status" "message_status" NOT NULL,
	"error" text,
	"externalUpdatedAt" timestamp with time zone,
	"processedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"sentAt" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "payment_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"bookingId" uuid NOT NULL,
	"messageId" uuid UNIQUE,
	"method" "payment_method" NOT NULL,
	"claimedAmountCents" integer NOT NULL,
	"payerName" text,
	"payerHandle" text,
	"status" "claim_status" DEFAULT 'pending'::"claim_status" NOT NULL,
	"reviewedBy" text,
	"reviewedAt" timestamp with time zone,
	"reviewNote" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "claim_amount_positive" CHECK ("claimedAmountCents" > 0)
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"bookingId" uuid NOT NULL,
	"claimId" uuid UNIQUE,
	"method" "payment_method" NOT NULL,
	"kind" "payment_kind" NOT NULL,
	"amountCents" integer NOT NULL,
	"receivingAccount" text,
	"externalTransactionId" text,
	"occurredAt" timestamp with time zone NOT NULL,
	"recordedBy" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_external_transaction" UNIQUE("method","receivingAccount","externalTransactionId"),
	CONSTRAINT "payment_amount_positive" CHECK ("amountCents" > 0)
);
--> statement-breakpoint
CREATE TABLE "registration_sessions" (
	"conversationId" uuid PRIMARY KEY,
	"applicationId" uuid,
	"eventId" uuid,
	"bookingId" uuid,
	"step" text NOT NULL,
	"answers" jsonb DEFAULT '{}' NOT NULL,
	"choices" jsonb DEFAULT '[]' NOT NULL,
	"method" "payment_method",
	"amountCents" integer,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendor_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"vendorId" uuid NOT NULL,
	"body" text NOT NULL,
	"createdBy" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" text PRIMARY KEY,
	"messageId" text NOT NULL,
	"type" text NOT NULL,
	"processedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "conversation_vendor" ON "conversations" ("vendorId");--> statement-breakpoint
CREATE INDEX "message_conversation_history" ON "messages" ("conversationId","createdAt");--> statement-breakpoint
CREATE INDEX "payment_claim_review_queue" ON "payment_claims" ("status","createdAt");--> statement-breakpoint
CREATE INDEX "payment_booking" ON "payments" ("bookingId");--> statement-breakpoint
CREATE INDEX "vendor_note_history" ON "vendor_notes" ("vendorId","createdAt");--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_vendorId_vendors_id_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id");--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversationId_conversations_id_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id");--> statement-breakpoint
ALTER TABLE "payment_claims" ADD CONSTRAINT "payment_claims_bookingId_bookings_id_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id");--> statement-breakpoint
ALTER TABLE "payment_claims" ADD CONSTRAINT "payment_claims_messageId_messages_id_fkey" FOREIGN KEY ("messageId") REFERENCES "messages"("id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_bookingId_bookings_id_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_claimId_payment_claims_id_fkey" FOREIGN KEY ("claimId") REFERENCES "payment_claims"("id");--> statement-breakpoint
ALTER TABLE "registration_sessions" ADD CONSTRAINT "registration_sessions_conversationId_conversations_id_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id");--> statement-breakpoint
ALTER TABLE "registration_sessions" ADD CONSTRAINT "registration_sessions_applicationId_applications_id_fkey" FOREIGN KEY ("applicationId") REFERENCES "applications"("id");--> statement-breakpoint
ALTER TABLE "registration_sessions" ADD CONSTRAINT "registration_sessions_eventId_events_id_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id");--> statement-breakpoint
ALTER TABLE "registration_sessions" ADD CONSTRAINT "registration_sessions_bookingId_bookings_id_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id");--> statement-breakpoint
ALTER TABLE "vendor_notes" ADD CONSTRAINT "vendor_notes_vendorId_vendors_id_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id");