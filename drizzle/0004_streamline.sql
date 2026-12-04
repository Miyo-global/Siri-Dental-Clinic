ALTER TYPE "public"."role" ADD VALUE IF NOT EXISTS 'manager';--> statement-breakpoint
ALTER TYPE "public"."role" ADD VALUE IF NOT EXISTS 'assistant';--> statement-breakpoint
ALTER TYPE "public"."role" ADD VALUE IF NOT EXISTS 'support';--> statement-breakpoint
ALTER TYPE "public"."role" ADD VALUE IF NOT EXISTS 'patient';--> statement-breakpoint
ALTER TYPE "public"."lead_stage" RENAME VALUE 'booked' TO 'consultation_booked';--> statement-breakpoint
ALTER TYPE "public"."lead_stage" ADD VALUE IF NOT EXISTS 'visited' AFTER 'consultation_booked';--> statement-breakpoint
CREATE TABLE "branches" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "address" text NOT NULL,
  "state" text NOT NULL,
  "pincode" text,
  "phone" text,
  "hours" text DEFAULT '9:30 AM to 9:00 PM, all days' NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "sort" integer DEFAULT 0 NOT NULL
);--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "phone" text UNIQUE;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "branch_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "prefs" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "channel" text DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "doctors" ADD COLUMN "public" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "doctors" ADD COLUMN "branch_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "consent" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "branch_id" integer REFERENCES "branches"("id") ON DELETE set null;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "guardian_id" integer;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "insurer" text;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "insurance_policy" text;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "merged_into" integer;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "branch_id" integer REFERENCES "branches"("id") ON DELETE set null;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "campaign" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "next_follow_up_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "first_response_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "consent" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "meta" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "branch_id" integer REFERENCES "branches"("id") ON DELETE set null;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "doctor_id" integer REFERENCES "doctors"("id") ON DELETE set null;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "kind" text DEFAULT 'payment' NOT NULL;--> statement-breakpoint
ALTER TABLE "webhook_endpoints" ADD COLUMN "version" text DEFAULT '2026-12-01' NOT NULL;--> statement-breakpoint
CREATE TABLE "templates" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "kind" text DEFAULT 'canned' NOT NULL,
  "channel" text DEFAULT 'whatsapp' NOT NULL,
  "subject" text,
  "body" text NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "campaigns" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "channel" text NOT NULL,
  "template_id" integer REFERENCES "templates"("id") ON DELETE set null,
  "audience" jsonb NOT NULL,
  "status" text DEFAULT 'draft' NOT NULL,
  "sent_count" integer DEFAULT 0 NOT NULL,
  "skipped_count" integer DEFAULT 0 NOT NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE set null,
  "sent_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "tasks" (
  "id" serial PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "due_at" timestamp with time zone,
  "assigned_to" text REFERENCES "user"("id") ON DELETE set null,
  "lead_id" integer REFERENCES "leads"("id") ON DELETE cascade,
  "patient_id" integer REFERENCES "patients"("id") ON DELETE cascade,
  "done" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "doctor_leave" (
  "id" serial PRIMARY KEY NOT NULL,
  "doctor_id" integer NOT NULL REFERENCES "doctors"("id") ON DELETE cascade,
  "from_date" text NOT NULL,
  "to_date" text NOT NULL,
  "reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE OR REPLACE FUNCTION audit_log_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$;--> statement-breakpoint
CREATE TRIGGER audit_log_no_change BEFORE UPDATE OR DELETE ON "audit_log" FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();
