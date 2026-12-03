ALTER TABLE "conversations" ADD COLUMN "processingMessageId" text;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "processingUntil" timestamp with time zone;