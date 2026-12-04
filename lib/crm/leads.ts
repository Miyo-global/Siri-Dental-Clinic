import { z } from "zod";
import { and, eq, gte, ilike, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { leads } from "@/lib/db/schema";
import type { Utm } from "@/lib/db/schema";
import { normalizePhone, SOURCE_IDS, LEAD_STAGES, type LeadSource } from "./format";
import { istLocalToUtc } from "@/lib/admin/ist";

export type LeadInput = { name: string; phone?: string | null; email?: string | null; source: string; service?: string | null; message?: string | null; utm?: Utm };
export type IntakeResult = { leadId: number; created: boolean };

const UTM_KEYS = ["source", "medium", "campaign", "term", "content", "gclid", "fbclid", "landing", "referrer"] as const;
const short = z.string().trim().max(300).optional().nullable().transform((v) => v || undefined);
const utmSchema = z.object(Object.fromEntries(UTM_KEYS.map((k) => [k, short])) as Record<(typeof UTM_KEYS)[number], typeof short>)
  .transform((u) => Object.fromEntries(Object.entries(u).filter(([, v]) => v)) as Utm);

const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);

export const leadInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(120, "Name is too long."),
  phone: z.string().trim().max(40).optional().nullable().transform((v, ctx) => {
    if (!v) return null;
    const p = normalizePhone(v);
    if (!p) { ctx.addIssue({ code: "custom", message: "Enter a valid phone number." }); return z.NEVER; }
    return p;
  }),
  email: z.string().trim().max(254).optional().nullable().transform((v, ctx) => {
    if (!v) return null;
    if (!z.email().safeParse(v).success) { ctx.addIssue({ code: "custom", message: "Enter a valid email." }); return z.NEVER; }
    return v.toLowerCase();
  }),
  source: z.string().trim().optional().nullable().transform((v): LeadSource => (!v ? "website" : (SOURCE_IDS as readonly string[]).includes(v) ? (v as LeadSource) : "other")),
  service: optText(200),
  message: optText(2000),
  utm: utmSchema.optional().default({}),
}).refine((d) => d.phone || d.email, { message: "Enter a phone number or an email.", path: ["phone"] });

export type ParsedLead = z.output<typeof leadInputSchema>;

/** Stable key for "same person": phone wins, then email. */
export function dedupeKey(phone?: string | null, email?: string | null): string | null {
  const p = normalizePhone(phone);
  if (p) return `p:${p}`;
  const e = email?.trim().toLowerCase();
  return e ? `e:${e}` : null;
}

const cut = (v: string | null | undefined) => (v ? v.trim().slice(0, 300) || undefined : undefined);

function sourceFromUtm(utm: Utm): LeadSource | null {
  if (utm.gclid) return "google_ads";
  if (utm.fbclid) return "facebook";
  const s = (utm.source || "").toLowerCase();
  const paid = /cpc|ppc|paid|ads?$/.test((utm.medium || "").toLowerCase());
  if (s) {
    if (/instagram|^ig$/.test(s)) return "instagram";
    if (/facebook|^fb$|^meta$/.test(s)) return "facebook";
    if (/youtube|^yt$/.test(s)) return "youtube";
    if (/whatsapp|^wa$/.test(s)) return paid ? "whatsapp_ads" : "whatsapp";
    if (/practo/.test(s)) return "practo";
    if (/justdial/.test(s)) return "justdial";
    if (/google/.test(s)) return paid ? "google_ads" : "google_search";
    return "campaign";
  }
  const r = (utm.referrer || "").toLowerCase();
  if (/(^|\.)google\./.test(r)) return "google_search";
  if (/instagram\.com$/.test(r)) return "instagram";
  if (/facebook\.com$|fb\.com$/.test(r)) return "facebook";
  if (/youtube\.com$|youtu\.be$/.test(r)) return "youtube";
  if (/practo\.com$/.test(r)) return "practo";
  if (/justdial\.com$/.test(r)) return "justdial";
  return null;
}

/** Reads UTM tags, click ids, landing path and referrer host from a URL or its query, and guesses the source. */
export function parseUtm(urlOrSearchParams: string | URL | URLSearchParams, referrer?: string | null): { utm: Utm; source: LeadSource | null } {
  let sp: URLSearchParams;
  let landing: string | undefined;
  if (urlOrSearchParams instanceof URLSearchParams) sp = urlOrSearchParams;
  else {
    const raw = String(urlOrSearchParams);
    try {
      const u = new URL(raw, "https://siridental.clinic");
      sp = u.searchParams;
      if (/^(https?:\/\/|\/)/.test(raw)) landing = u.pathname;
    } catch { sp = new URLSearchParams(raw.replace(/^\?/, "")); }
  }
  let refHost: string | undefined;
  if (referrer) { try { refHost = new URL(referrer).hostname.replace(/^www\./, ""); } catch { /* not a URL */ } }
  const utm: Utm = {
    source: cut(sp.get("utm_source")), medium: cut(sp.get("utm_medium")), campaign: cut(sp.get("utm_campaign")),
    term: cut(sp.get("utm_term")), content: cut(sp.get("utm_content")), gclid: cut(sp.get("gclid")), fbclid: cut(sp.get("fbclid")),
    landing: cut(landing), referrer: cut(refHost),
  };
  for (const k of UTM_KEYS) if (!utm[k]) delete utm[k];
  return { utm, source: sourceFromUtm(utm) };
}

/** Message channel for a lead source, used when the intake caller does not say. */
export function channelForSource(source: string): string {
  if (source === "whatsapp" || source === "whatsapp_ads") return "whatsapp";
  if (source === "voice_agent" || source === "phone") return "voice";
  if (source === "instagram" || source === "facebook") return source;
  if (source === "website" || source === "booking_widget" || source === "chatbot") return "web";
  return "note";
}

export const OPEN_STAGES = LEAD_STAGES.map((s) => s.id).filter((s) => s !== "won" && s !== "lost");

/** Table and export filters from search params. */
export type LeadFilter = { q?: string; source?: string; stage?: string; assignee?: string; from?: string; to?: string; campaign?: string };
export function leadWhere(f: LeadFilter): SQL | undefined {
  const c: (SQL | undefined)[] = [];
  const like = (v: string) => `%${v.replace(/[%_\\]/g, "")}%`;
  if (f.q) c.push(or(ilike(leads.name, like(f.q)), ilike(leads.phone, like(f.q.replace(/\s/g, ""))), ilike(leads.email, like(f.q))));
  if (f.source && (SOURCE_IDS as readonly string[]).includes(f.source)) c.push(eq(leads.source, f.source));
  if (f.stage && LEAD_STAGES.some((s) => s.id === f.stage)) c.push(eq(leads.stage, f.stage as "new"));
  if (f.assignee === "none") c.push(isNull(leads.assignedTo));
  else if (f.assignee) c.push(eq(leads.assignedTo, f.assignee));
  const day = (d: string | undefined, add = 0) => {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    try { return new Date(istLocalToUtc(`${d}T00:00`).getTime() + add); } catch { return null; }
  };
  const from = day(f.from), to = day(f.to, 86400000);
  if (from) c.push(gte(leads.createdAt, from));
  if (to) c.push(lt(leads.createdAt, to));
  if (f.campaign) c.push(sql`${leads.utm}->>'campaign' ilike ${like(f.campaign)}`);
  const list = c.filter(Boolean) as SQL[];
  return list.length ? and(...list) : undefined;
}

/**
 * One way in for every lead: site forms, chatbot, partner posts, connectors and staff.
 * Merges into an open lead for the same phone (or email) from the last 90 days instead of making a duplicate.
 */
export async function intakeLead(input: LeadInput, ctx?: { actor?: { userId: string; email: string } | null; channel?: string }): Promise<IntakeResult> {
  const d = leadInputSchema.parse(input);
  const { db, schema } = await import("@/lib/db");
  const { audit } = await import("@/lib/audit");
  const { patients, messages } = schema;
  const now = new Date();

  const match = d.phone ? eq(leads.phone, d.phone) : eq(leads.email, d.email!);
  const [open] = await db().select().from(leads)
    .where(and(match, sql`${leads.stage} not in ('won','lost')`, sql`coalesce(${leads.lastContactAt}, ${leads.createdAt}) > now() - interval '90 days'`))
    .orderBy(sql`${leads.createdAt} desc`).limit(1);

  let patientId: number | null = null;
  if (d.phone) {
    const [p] = await db().select({ id: patients.id }).from(patients).where(eq(patients.phone, d.phone)).limit(1);
    patientId = p?.id ?? null;
  }

  let leadId: number;
  let created: boolean;
  if (open) {
    const msg = d.message ? (open.message ? `${open.message}\n\n${d.message}` : d.message).slice(-8000) : open.message;
    await db().update(leads).set({
      touches: sql`${leads.touches} + 1`, lastContactAt: now, updatedAt: now, message: msg,
      utm: { ...d.utm, ...open.utm },
      phone: open.phone ?? d.phone, email: open.email ?? d.email, service: open.service ?? d.service,
      patientId: open.patientId ?? patientId,
    }).where(eq(leads.id, open.id));
    leadId = open.id;
    created = false;
  } else {
    const [row] = await db().insert(leads).values({
      name: d.name, phone: d.phone, email: d.email, source: d.source, utm: d.utm, service: d.service, message: d.message,
      patientId, lastContactAt: now,
    }).returning({ id: leads.id });
    leadId = row.id;
    created = true;
  }

  const body = d.message || (d.service ? `New enquiry: ${d.service}` : null);
  if (body) {
    await db().insert(messages).values({ leadId, channel: ctx?.channel || channelForSource(d.source), direction: "in", body, status: "received", authorUserId: ctx?.actor?.userId ?? null });
  }

  await audit(ctx?.actor ?? null, created ? "lead.create" : "lead.merge", "lead", leadId, { source: d.source });
  try {
    const { emit } = await import("./events");
    await emit(created ? "lead.created" : "lead.updated", { id: leadId, name: d.name, phone: d.phone, email: d.email, source: d.source, service: d.service, utm: d.utm, patientId });
  } catch (e) { console.error("[intakeLead emit]", e); }
  return { leadId, created };
}

/** "just now", "5m ago", "2h ago", "3d ago", "6w ago". */
export function ago(d: Date | string | null | undefined, now = Date.now()): string {
  if (!d) return "";
  const m = Math.max(0, Math.floor((now - new Date(d).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.floor(m / 60)}h ago`;
  if (m < 10080) return `${Math.floor(m / 1440)}d ago`;
  return `${Math.floor(m / 10080)}w ago`;
}
