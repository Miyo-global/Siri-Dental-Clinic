import {
  bigint, pgTable, text, integer, boolean, timestamp, jsonb, primaryKey, uniqueIndex, index, pgEnum, serial,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["writer", "reviewer", "editor", "admin"]);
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
