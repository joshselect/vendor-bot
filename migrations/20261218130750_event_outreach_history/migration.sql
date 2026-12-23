ALTER TABLE "messages" ADD COLUMN "eventId" uuid;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "vendorId" uuid;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "templateName" text;--> statement-breakpoint
CREATE INDEX "message_event_history" ON "messages" ("eventId","createdAt");--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_eventId_events_id_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id");--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_vendorId_vendors_id_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id");