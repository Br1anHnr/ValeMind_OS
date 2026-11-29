ALTER TYPE "public"."meeting_type" ADD VALUE 'comercial';--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "template" text DEFAULT 'em_branco' NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "lead_id" uuid;--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "content" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "external_url" text;--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meetings_lead_id_idx" ON "meetings" USING btree ("lead_id");