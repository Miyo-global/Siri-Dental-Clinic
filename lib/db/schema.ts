import {
  bigint, pgTable, text, integer, boolean, timestamp, jsonb, primaryKey, uniqueIndex, index, pgEnum, serial,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["writer", "reviewer", "editor", "admin", "owner", "receptionist", "doctor", "marketing"]);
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

export const leadStageEnum = pgEnum("lead_stage", ["new", "contacted", "qualified", "booked", "won", "lost"]);
export const invoiceStatusEnum = pgEnum("invoice_status", ["draft", "issued", "partially_paid", "paid", "void"]);
export const planStatusEnum = pgEnum("plan_status", ["proposed", "accepted", "in_progress", "done", "cancelled"]);

export type Utm = { source?: string; medium?: string; campaign?: string; term?: string; content?: string; gclid?: string; fbclid?: string; landing?: string; referrer?: string };
export type InvoiceItem = { description: string; qty: number; unitPaise: number; discountPaise?: number; gstRate?: number; treatmentId?: number };

export const doctors = pgTable("doctors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  specialty: text("specialty"),
  registrationNo: text("registration_no"),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  nameConfirmed: boolean("name_confirmed").notNull().default(false),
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
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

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

export const planItems = pgTable("plan_items", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  treatmentId: integer("treatment_id").references(() => treatments.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  tooth: text("tooth"),
  doctorId: integer("doctor_id").references(() => doctors.id, { onDelete: "set null" }),
  status: planStatusEnum("status").notNull().default("proposed"),
  pricePaise: integer("price_paise").notNull().default(0),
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
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("invoices_patient_idx").on(t.patientId), index("invoices_status_idx").on(t.status)]);

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  amountPaise: integer("amount_paise").notNull(),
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

export type AutomationCondition = { field: string; op: "eq" | "neq" | "contains" | "in"; value: string };
export type AutomationAction =
  | { type: "assign"; userId: string }
  | { type: "set_stage"; stage: string }
  | { type: "add_tag"; tag: string }
  | { type: "send_whatsapp"; template: string }
  | { type: "send_email"; subject: string; body: string }
  | { type: "send_sms"; body: string }
  | { type: "notify_staff"; message: string }
  | { type: "webhook"; url: string };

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
