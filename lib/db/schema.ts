import {
  bigint, pgTable, text, integer, boolean, timestamp, jsonb, primaryKey, uniqueIndex, index, pgEnum, serial,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["writer", "reviewer", "editor", "admin", "owner", "receptionist", "doctor", "marketing", "manager", "assistant", "support", "patient"]);
export const postStatusEnum = pgEnum("post_status", [
  "draft", "in_review", "approved", "scheduled", "published", "archived",
]);
export const schemaTypeEnum = pgEnum("schema_type", ["Article", "MedicalWebPage"]);

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: roleEnum("role").notNull().default("writer"),
  twoFactorEnabled: boolean("two_factor_enabled").default(false),
  active: boolean("active").notNull().default(true),
  phone: text("phone").unique(),
  branchIds: jsonb("branch_ids").$type<number[]>().notNull().default([]),
  prefs: jsonb("prefs").$type<{ theme?: "light" | "dark" | "system"; language?: string; notify?: Record<string, boolean> }>().notNull().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const twoFactor = pgTable("two_factor", {
  id: text("id").primaryKey(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  verified: boolean("verified").default(true),
  failedVerificationCount: integer("failed_verification_count").default(0),
  lockedUntil: timestamp("locked_until"),
});

export const authors = pgTable("authors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  credentials: text("credentials"),
  speciality: text("speciality"),
  registrationNo: text("registration_no"),
  years: integer("years"),
  bio: text("bio"),
  photo: text("photo"),
  socials: jsonb("socials").$type<Record<string, string>>().default({}),
  sameAs: jsonb("same_as").$type<string[]>().default([]),
  isSample: boolean("is_sample").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  eyebrow: text("eyebrow"),
  description: text("description"),
  intro: text("intro"),
  seoTitle: text("seo_title"),
  metaDescription: text("meta_description"),
  tint: text("tint").default("#9ED6C8"),
  sort: integer("sort").notNull().default(0),
});

export const tags = pgTable("tags", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
});

export type FaqItem = { q: string; a: string };
export type SourceItem = { title: string; url: string };

export const posts = pgTable("posts", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  eyebrow: text("eyebrow"),
  deck: text("deck"),
  bodyJson: jsonb("body_json"),
  bodyHtml: text("body_html").notNull().default(""),
  excerpt: text("excerpt"),
  coverImage: text("cover_image"),
  coverAlt: text("cover_alt"),
  coverGlyph: text("cover_glyph"),
  categoryId: integer("category_id").references(() => categories.id),
  authorId: integer("author_id").references(() => authors.id),
  reviewerId: integer("reviewer_id").references(() => authors.id),
  createdBy: text("created_by").references(() => user.id),
  status: postStatusEnum("status").notNull().default("draft"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  seoTitle: text("seo_title"),
  metaDescription: text("meta_description"),
  focusKeyword: text("focus_keyword"),
  canonical: text("canonical"),
  robots: text("robots").default("index,follow"),
  ogImage: text("og_image"),
  schemaType: schemaTypeEnum("schema_type").notNull().default("MedicalWebPage"),
  faq: jsonb("faq").$type<FaqItem[]>().default([]),
  sources: jsonb("sources").$type<SourceItem[]>().default([]),
  readTime: integer("read_time").notNull().default(1),
  wordCount: integer("word_count").notNull().default(0),
  seoScore: integer("seo_score").notNull().default(0),
  reviewChecklist: jsonb("review_checklist").$type<Record<string, boolean>>().default({}),
  isSample: boolean("is_sample").notNull().default(false),
}, (t) => [
  uniqueIndex("posts_slug_idx").on(t.slug),
  index("posts_status_idx").on(t.status),
]);

export const postTags = pgTable("post_tags", {
  postId: integer("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  tagId: integer("tag_id").notNull().references(() => tags.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.postId, t.tagId] })]);

export const media = pgTable("media", {
  id: serial("id").primaryKey(),
  r2Key: text("r2_key").notNull().unique(),
  url: text("url").notNull(),
  alt: text("alt").notNull(),
  caption: text("caption"),
  credit: text("credit"),
  width: integer("width"),
  height: integer("height"),
  size: integer("size"),
  mime: text("mime"),
  consentConfirmed: boolean("consent_confirmed").notNull().default(false),
  uploadedBy: text("uploaded_by").references(() => user.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const revisions = pgTable("revisions", {
  id: serial("id").primaryKey(),
  postId: integer("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  bodyJson: jsonb("body_json"),
  bodyHtml: text("body_html").notNull(),
  snapshot: jsonb("snapshot"),
  authorUserId: text("author_user_id").references(() => user.id),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const comments = pgTable("comments", {
  id: serial("id").primaryKey(),
  postId: integer("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => user.id),
  body: text("body").notNull(),
  resolved: boolean("resolved").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const redirects = pgTable("redirects", {
  id: serial("id").primaryKey(),
  from: text("from_path").notNull().unique(),
  to: text("to_path").notNull(),
  code: integer("code").notNull().default(301),
  auto: boolean("auto").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: text("user_id"),
  userEmail: text("user_email"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  detail: jsonb("detail"),
  ip: text("ip"),
  channel: text("channel").notNull().default("web"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("audit_created_idx").on(t.createdAt)]);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const feedback = pgTable("feedback", {
  id: serial("id").primaryKey(),
  page: text("page").notNull(),
  message: text("message").notNull(),
  email: text("email"),
  userAgent: text("user_agent"),
  status: text("status").notNull().default("new"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const notifySignups = pgTable("notify_signups", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  consent: boolean("consent").notNull(),
  source: text("source").default("coming_soon"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const authRateLimit = pgTable("auth_rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start").notNull().defaultNow(),
});

/* ------------------------------------------------------------------ CRM */

export const leadStageEnum = pgEnum("lead_stage", ["new", "contacted", "qualified", "consultation_booked", "visited", "won", "lost"]);
export const invoiceStatusEnum = pgEnum("invoice_status", ["draft", "issued", "partially_paid", "paid", "void"]);
export const planStatusEnum = pgEnum("plan_status", ["proposed", "accepted", "in_progress", "done", "cancelled"]);

export type Utm = { source?: string; medium?: string; campaign?: string; term?: string; content?: string; gclid?: string; fbclid?: string; landing?: string; referrer?: string };
export type InvoiceItem = { description: string; qty: number; unitPaise: number; discountPaise?: number; gstRate?: number; treatmentId?: number; hsnSac?: string };

export type Consent = { whatsapp?: boolean; sms?: boolean; email?: boolean; marketing?: boolean; treatment?: boolean; updatedAt?: string; by?: string };

export const branches = pgTable("branches", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  address: text("address").notNull(),
  state: text("state").notNull(),
  pincode: text("pincode"),
  phone: text("phone"),
  hours: text("hours").notNull().default("9:30 AM to 9:00 PM, all days"),
  chairs: integer("chairs").notNull().default(3),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const doctors = pgTable("doctors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  specialty: text("specialty"),
  registrationNo: text("registration_no"),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  nameConfirmed: boolean("name_confirmed").notNull().default(false),
  public: boolean("public").notNull().default(false),
  branchIds: jsonb("branch_ids").$type<number[]>().notNull().default([]),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const treatments = pgTable("treatments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  category: text("category").notNull(),
  pricePaise: integer("price_paise").notNull().default(0),
  gstRate: integer("gst_rate").notNull().default(0),
  code: text("code"),
  hsnSac: text("hsn_sac").notNull().default("999312"),
  durationMin: integer("duration_min").notNull().default(30),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
}, (t) => [uniqueIndex("treatments_code_idx").on(t.code)]);

export const patients = pgTable("patients", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  dob: text("dob"),
  gender: text("gender"),
  address: text("address"),
  allergies: text("allergies"),
  medicalNotes: text("medical_notes"),
  doctorId: integer("doctor_id").references(() => doctors.id, { onDelete: "set null" }),
  source: text("source"),
  referredBy: text("referred_by"),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  whatsappConsent: boolean("whatsapp_consent").notNull().default(false),
  consent: jsonb("consent").$type<Consent>().notNull().default({}),
  branchId: integer("branch_id").references(() => branches.id, { onDelete: "set null" }),
  guardianId: integer("guardian_id"),
  insurer: text("insurer"),
  insurancePolicy: text("insurance_policy"),
  mergedInto: integer("merged_into"),
  status: text("status").notNull().default("active"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("patients_phone_idx").on(t.phone), index("patients_name_idx").on(t.name)]);

export const patientNotes = pgTable("patient_notes", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("clinical"),
  body: text("body").notNull(),
  teeth: text("teeth"),
  authorUserId: text("author_user_id").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("patient_notes_patient_idx").on(t.patientId)]);

/** X-rays, photos and scanned documents. Files live in R2 under a private key; staff open them through /api/admin/patient-files. */
export const patientFiles = pgTable("patient_files", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("xray"),
  r2Key: text("r2_key").notNull().unique(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  width: integer("width"),
  height: integer("height"),
  takenOn: text("taken_on"),
  teeth: text("teeth"),
  note: text("note"),
  uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("patient_files_patient_idx").on(t.patientId)]);

export const planItems = pgTable("plan_items", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  treatmentId: integer("treatment_id").references(() => treatments.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  tooth: text("tooth"),
  doctorId: integer("doctor_id").references(() => doctors.id, { onDelete: "set null" }),
  status: planStatusEnum("status").notNull().default("proposed"),
  pricePaise: integer("price_paise").notNull().default(0),
  phase: integer("phase").notNull().default(1),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("plan_items_patient_idx").on(t.patientId)]);

export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  source: text("source").notNull().default("website"),
  utm: jsonb("utm").$type<Utm>().notNull().default({}),
  service: text("service"),
  message: text("message"),
  stage: leadStageEnum("stage").notNull().default("new"),
  assignedTo: text("assigned_to").references(() => user.id, { onDelete: "set null" }),
  patientId: integer("patient_id").references(() => patients.id, { onDelete: "set null" }),
  lostReason: text("lost_reason"),
  valuePaise: integer("value_paise").notNull().default(0),
  touches: integer("touches").notNull().default(1),
  lastContactAt: timestamp("last_contact_at", { withTimezone: true }),
  branchId: integer("branch_id").references(() => branches.id, { onDelete: "set null" }),
  campaign: text("campaign"),
  nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
  firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
  consent: jsonb("consent").$type<Consent>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("leads_stage_idx").on(t.stage), index("leads_phone_idx").on(t.phone), index("leads_created_idx").on(t.createdAt)]);

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  leadId: integer("lead_id").references(() => leads.id, { onDelete: "cascade" }),
  patientId: integer("patient_id").references(() => patients.id, { onDelete: "cascade" }),
  channel: text("channel").notNull(),
  direction: text("direction").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("logged"),
  externalId: text("external_id"),
  authorUserId: text("author_user_id").references(() => user.id, { onDelete: "set null" }),
  readAt: timestamp("read_at", { withTimezone: true }),
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("messages_lead_idx").on(t.leadId), index("messages_patient_idx").on(t.patientId), uniqueIndex("messages_external_idx").on(t.channel, t.externalId)]);

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "restrict" }),
  issueDate: text("issue_date").notNull(),
  dueDate: text("due_date"),
  status: invoiceStatusEnum("status").notNull().default("draft"),
  items: jsonb("items").$type<InvoiceItem[]>().notNull().default([]),
  subtotalPaise: integer("subtotal_paise").notNull().default(0),
  discountPaise: integer("discount_paise").notNull().default(0),
  taxPaise: integer("tax_paise").notNull().default(0),
  totalPaise: integer("total_paise").notNull().default(0),
  paidPaise: integer("paid_paise").notNull().default(0),
  notes: text("notes"),
  shareToken: text("share_token").unique(),
  branchId: integer("branch_id").references(() => branches.id, { onDelete: "set null" }),
  doctorId: integer("doctor_id").references(() => doctors.id, { onDelete: "set null" }),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("invoices_patient_idx").on(t.patientId), index("invoices_status_idx").on(t.status)]);

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  amountPaise: integer("amount_paise").notNull(),
  kind: text("kind").notNull().default("payment"),
  method: text("method").notNull(),
  reference: text("reference"),
  paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
  recordedBy: text("recorded_by").references(() => user.id, { onDelete: "set null" }),
}, (t) => [uniqueIndex("payments_ref_idx").on(t.method, t.reference)]);

export const webhookEndpoints = pgTable("webhook_endpoints", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  secret: text("secret").notNull(),
  events: jsonb("events").$type<string[]>().notNull().default([]),
  version: text("version").notNull().default("2026-12-01"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const webhookDeliveries = pgTable("webhook_deliveries", {
  id: serial("id").primaryKey(),
  endpointId: integer("endpoint_id").references(() => webhookEndpoints.id, { onDelete: "cascade" }),
  direction: text("direction").notNull().default("out"),
  provider: text("provider"),
  event: text("event").notNull(),
  payload: jsonb("payload"),
  status: text("status").notNull(),
  responseCode: integer("response_code"),
  error: text("error"),
  attempts: integer("attempts").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("webhook_deliveries_created_idx").on(t.createdAt)]);

export type AutomationCondition = { field: string; op: "eq" | "neq" | "contains" | "in" | "gte"; value: string };
export type AutomationAction =
  | { type: "assign"; userId: string }
  | { type: "set_stage"; stage: string }
  | { type: "add_tag"; tag: string }
  | { type: "send_whatsapp"; template: string }
  | { type: "send_email"; subject: string; body: string }
  | { type: "send_sms"; body: string }
  | { type: "notify_staff"; message: string }
  | { type: "webhook"; url: string }
  | { type: "book_appointment" };

export const automations = pgTable("automations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  trigger: text("trigger").notNull(),
  conditions: jsonb("conditions").$type<AutomationCondition[]>().notNull().default([]),
  actions: jsonb("actions").$type<AutomationAction[]>().notNull().default([]),
  active: boolean("active").notNull().default(true),
  runCount: integer("run_count").notNull().default(0),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const automationRuns = pgTable("automation_runs", {
  id: serial("id").primaryKey(),
  automationId: integer("automation_id").notNull().references(() => automations.id, { onDelete: "cascade" }),
  event: text("event").notNull(),
  entityId: text("entity_id"),
  status: text("status").notNull(),
  log: jsonb("log").$type<{ action: string; result: string; detail?: string }[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("automation_runs_created_idx").on(t.createdAt)]);

export const templates = pgTable("templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("canned"),
  channel: text("channel").notNull().default("whatsapp"),
  subject: text("subject"),
  body: text("body").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const campaigns = pgTable("campaigns", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  channel: text("channel").notNull(),
  templateId: integer("template_id").references(() => templates.id, { onDelete: "set null" }),
  audience: jsonb("audience").$type<{ kind: "leads" | "patients"; stage?: string; source?: string; branchId?: number }>().notNull(),
  status: text("status").notNull().default("draft"),
  sentCount: integer("sent_count").notNull().default(0),
  skippedCount: integer("skipped_count").notNull().default(0),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  dueAt: timestamp("due_at", { withTimezone: true }),
  assignedTo: text("assigned_to").references(() => user.id, { onDelete: "set null" }),
  leadId: integer("lead_id").references(() => leads.id, { onDelete: "cascade" }),
  patientId: integer("patient_id").references(() => patients.id, { onDelete: "cascade" }),
  done: boolean("done").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* --------------------------------------------------------- Appointments */

export const appointmentStatusEnum = pgEnum("appointment_status", ["requested", "booked", "arrived", "in_chair", "completed", "cancelled", "no_show"]);

/**
 * One visit. `kind` is "booked" (holds a time with a doctor) or "walk_in" (queued, may overlap).
 * A database exclusion constraint (0005) stops two booked visits overlapping for one doctor.
 */
export const appointments = pgTable("appointments", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").references(() => patients.id, { onDelete: "cascade" }),
  leadId: integer("lead_id").references(() => leads.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  phone: text("phone"),
  branchId: integer("branch_id").notNull().references(() => branches.id, { onDelete: "restrict" }),
  doctorId: integer("doctor_id").references(() => doctors.id, { onDelete: "set null" }),
  treatmentId: integer("treatment_id").references(() => treatments.id, { onDelete: "set null" }),
  reason: text("reason"),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: appointmentStatusEnum("status").notNull().default("booked"),
  kind: text("kind").notNull().default("booked"),
  chair: integer("chair"),
  source: text("source").notNull().default("staff"),
  notes: text("notes"),
  arrivedAt: timestamp("arrived_at", { withTimezone: true }),
  seatedAt: timestamp("seated_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  cancelReason: text("cancel_reason"),
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("appointments_starts_idx").on(t.startsAt),
  index("appointments_doctor_idx").on(t.doctorId, t.startsAt),
  index("appointments_branch_idx").on(t.branchId, t.startsAt),
  index("appointments_patient_idx").on(t.patientId),
]);

export const waitlist = pgTable("waitlist", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").references(() => patients.id, { onDelete: "cascade" }),
  leadId: integer("lead_id").references(() => leads.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  phone: text("phone"),
  branchId: integer("branch_id").references(() => branches.id, { onDelete: "set null" }),
  doctorId: integer("doctor_id").references(() => doctors.id, { onDelete: "set null" }),
  treatmentId: integer("treatment_id").references(() => treatments.id, { onDelete: "set null" }),
  earliest: text("earliest"),
  latest: text("latest"),
  preferred: text("preferred").notNull().default("any"),
  note: text("note"),
  status: text("status").notNull().default("waiting"),
  appointmentId: integer("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("waitlist_status_idx").on(t.status)]);

export const doctorLeave = pgTable("doctor_leave", {
  id: serial("id").primaryKey(),
  doctorId: integer("doctor_id").notNull().references(() => doctors.id, { onDelete: "cascade" }),
  fromDate: text("from_date").notNull(),
  toDate: text("to_date").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* --------------------------------------------------------- Clinical and clinic operations (0008) */

const created = () => ({
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One finding on one tooth. The chart shows the latest finding per tooth; older rows are history. */
export const toothConditions = pgTable("tooth_conditions", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  tooth: integer("tooth").notNull(),
  condition: text("condition").notNull(),
  surfaces: text("surfaces"),
  note: text("note"),
  ...created(),
}, (t) => [index("tooth_conditions_patient_idx").on(t.patientId)]);

export type RxLine = { drug: string; dose?: string; freq?: string; days?: number; note?: string };
export const prescriptions = pgTable("prescriptions", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  doctorId: integer("doctor_id").references(() => doctors.id, { onDelete: "set null" }),
  items: jsonb("items").$type<RxLine[]>().notNull().default([]),
  advice: text("advice"),
  ...created(),
}, (t) => [index("prescriptions_patient_idx").on(t.patientId)]);

export const formTemplates = pgTable("form_templates", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull().default("consent"),
  title: text("title").notNull(),
  body: text("body").notNull(),
  active: boolean("active").notNull().default(true),
  ...created(),
});

/** A signed copy. Title and body are copied so later template edits never change what the patient signed. */
export const formResponses = pgTable("form_responses", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  templateId: integer("template_id").references(() => formTemplates.id, { onDelete: "set null" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  answers: jsonb("answers").$type<Record<string, string>>().notNull().default({}),
  signedName: text("signed_name").notNull(),
  signature: text("signature"),
  ...created(),
}, (t) => [index("form_responses_patient_idx").on(t.patientId)]);

export const recalls = pgTable("recalls", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  dueOn: text("due_on").notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("due"),
  note: text("note"),
  ...created(),
}, (t) => [index("recalls_due_idx").on(t.status, t.dueOn)]);

export const labOrders = pgTable("lab_orders", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  lab: text("lab").notNull(),
  work: text("work").notNull(),
  teeth: text("teeth"),
  shade: text("shade"),
  sentOn: text("sent_on").notNull(),
  dueOn: text("due_on"),
  status: text("status").notNull().default("sent"),
  costPaise: integer("cost_paise").notNull().default(0),
  note: text("note"),
  ...created(),
}, (t) => [index("lab_orders_status_idx").on(t.status)]);

export const inventoryItems = pgTable("inventory_items", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  unit: text("unit").notNull().default("pcs"),
  qty: integer("qty").notNull().default(0),
  minQty: integer("min_qty").notNull().default(0),
  costPaise: integer("cost_paise").notNull().default(0),
  active: boolean("active").notNull().default(true),
  ...created(),
});

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  spentOn: text("spent_on").notNull(),
  category: text("category").notNull(),
  vendor: text("vendor"),
  amountPaise: integer("amount_paise").notNull(),
  note: text("note"),
  ...created(),
}, (t) => [index("expenses_spent_idx").on(t.spentOn)]);

export const reviews = pgTable("reviews", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").references(() => patients.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  rating: integer("rating").notNull(),
  source: text("source").notNull().default("google"),
  body: text("body"),
  status: text("status").notNull().default("new"),
  ...created(),
});

export const membershipPlans = pgTable("membership_plans", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  pricePaise: integer("price_paise").notNull(),
  months: integer("months").notNull().default(12),
  benefits: text("benefits"),
  active: boolean("active").notNull().default(true),
  ...created(),
});

export const memberships = pgTable("memberships", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  planId: integer("plan_id").notNull().references(() => membershipPlans.id, { onDelete: "restrict" }),
  startsOn: text("starts_on").notNull(),
  endsOn: text("ends_on").notNull(),
  status: text("status").notNull().default("active"),
  ...created(),
}, (t) => [index("memberships_patient_idx").on(t.patientId)]);

/** Failed staff sign-ins per email, for the lockout. */
export const signinFailures = pgTable("signin_failures", {
  email: text("email").primaryKey(),
  count: integer("count").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
