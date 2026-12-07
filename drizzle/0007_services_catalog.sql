ALTER TABLE "treatments" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "treatments" ADD COLUMN "hsn_sac" text DEFAULT '999312' NOT NULL;--> statement-breakpoint
ALTER TABLE "treatments" ADD COLUMN "duration_min" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "treatments_code_idx" ON "treatments" USING btree ("code");