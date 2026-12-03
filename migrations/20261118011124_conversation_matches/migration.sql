CREATE TABLE "conversation_matches" (
	"chatId" text PRIMARY KEY,
	"vendorId" uuid NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversation_matches" ADD CONSTRAINT "conversation_matches_vendorId_vendors_id_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id");