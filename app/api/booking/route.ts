import { verifyTurnstile } from "@/lib/turnstile";
import { after } from "next/server";
import { and, count, eq, gt, gte, lt } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { intakeLead, parseUtm } from "@/lib/crm/leads";
import { rateLimit } from "@/lib/ratelimit";
import { allowedOrigin, clientIp, json, preflight } from "@/lib/public-api";
import { addDays, BOOK_AHEAD_DAYS, istAt, istDayRange, isDay, time12 } from "@/lib/crm/appointments";
import { appointmentEvent, BookingError, guardClash, overbooked, publicSlots } from "@/lib/crm/booking";
import { emit } from "@/lib/crm/events";
import { serviceBySlug } from "@/lib/services";
import { istDayKey } from "@/lib/admin/ist";
import type { Utm } from "@/lib/db/schema";

export const dynamic = "force-dynamic";
const MAX_BODY = 20_000;
// ponytail: flat cap on unconfirmed web requests per branch per day so bots cannot fill the calendar; add Turnstile if it is hit.
const MAX_WEB_REQUESTS_PER_DAY = 20;
const { appointments, leads } = schema;

function dayInRange(day: string): boolean {
  const today = istDayKey(new Date());
  return isDay(day) && day >= today && day <= addDays(today, BOOK_AHEAD_DAYS);
}

export async function OPTIONS(req: Request) {
  return preflight(req, "GET, POST");
}

/** Free start times at a branch on a day. Holds no personal data. */
export async function GET(req: Request) {
  const origin = req.headers.get("origin");
  const q = new URL(req.url).searchParams;
  const branchId = Number(q.get("branch")), day = q.get("day") || "";
  if (!(branchId > 0) || !dayInRange(day)) return json({ ok: false, error: "Pick a branch and a date within the next two months." }, 400, origin);
  if (!(await rateLimit(`slots:${clientIp(req)}`, 60, 600))) return json({ ok: false, error: "Too many tries. Please call us instead." }, 429, origin);
  try {
    return json({ ok: true, slots: await publicSlots(branchId, day) }, 200, origin);
  } catch (e) {
    if (e instanceof BookingError) return json({ ok: false, error: e.message }, 400, origin);
    console.error("[api/booking GET]", e);
    return json({ ok: false, error: "Could not load times. Please call us." }, 500, origin);
  }
}

const bodySchema = z.object({
  branch: z.coerce.number().int().positive("Pick a branch."),
  day: z.string().refine(dayInRange, "Pick a date within the next two months."),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time."),
  name: z.string().trim().min(2, "Please tell us your name.").max(120),
  phone: z.string().trim().min(1, "Please enter your mobile number.").max(40),
  email: z.string().trim().max(254).optional(),
  service: z.string().trim().max(80).optional(),
  message: z.string().trim().max(1000).optional(),
  consent: z.union([z.literal(true), z.literal("on")], { message: "Please tick the box so we can confirm your visit." }),
});

/**
 * A visit request from the website. Saves the person as a lead (source "booking_widget") and holds the time as a
 * "requested" visit that reception confirms. A person with an open request is asked to call to change it, so
 * nobody can move another person's request by knowing their phone number.
 */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (!allowedOrigin(origin)) return json({ ok: false, error: "Not allowed." }, 403, origin);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "Request is too large." }, 413, origin);
  let body: Record<string, unknown>;
  try { body = z.record(z.string(), z.unknown()).parse(JSON.parse(raw)); } catch { return json({ ok: false, error: "Could not read the form." }, 400, origin); }
  if (typeof body.company === "string" && body.company) return json({ ok: false, error: "Could not send the form." }, 400, origin);
  if (!(await rateLimit(`booking:${clientIp(req)}`, 5, 600))) return json({ ok: false, error: "Too many tries. Please call us instead." }, 429, origin);
  if (!(await verifyTurnstile(body["cf-turnstile-response"], clientIp(req)))) return json({ ok: false, error: "Please complete the quick check above the button, then send again." }, 403, origin);

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return json({ ok: false, error: i?.message || "Please check the form.", field: typeof i?.path[0] === "string" ? i.path[0] : undefined }, 400, origin);
  }
  const d = parsed.data;

  try {
    const free = await publicSlots(d.branch, d.day);
    if (!free.includes(d.time)) return json({ ok: false, error: "That time was just taken. Please pick another.", field: "time" }, 409, origin);
    const { from, to } = istDayRange(d.day);
    const [{ n }] = await db().select({ n: count() }).from(appointments)
      .where(and(eq(appointments.branchId, d.branch), eq(appointments.status, "requested"), eq(appointments.source, "website"), gte(appointments.startsAt, from), lt(appointments.startsAt, to)));
    if (n >= MAX_WEB_REQUESTS_PER_DAY) return json({ ok: false, error: "Online requests for that day are full. Please pick another day, or call us.", field: "day" }, 409, origin);

    const svc = serviceBySlug(d.service);
    const when = `${d.day} at ${time12(d.time)}`;
    const page = typeof body.page === "string" ? body.page : undefined, referrer = typeof body.referrer === "string" ? body.referrer : undefined;
    const fromPage = page ? parseUtm(page, referrer).utm : {};
    const given = body.utm && typeof body.utm === "object" ? (body.utm as Utm) : {};
    const lead = await intakeLead({
      name: d.name, phone: d.phone, email: d.email || null, source: "booking_widget", service: svc?.leadService ?? null,
      message: `Asked for a visit on ${when}${d.message ? `\n${d.message}` : ""}`, utm: { ...fromPage, ...given },
    }, { actor: null, channel: "web" });

    const [l] = await db().select({ id: leads.id, name: leads.name, phone: leads.phone, patientId: leads.patientId, consent: leads.consent }).from(leads).where(eq(leads.id, lead.leadId));
    await db().update(leads).set({
      branchId: d.branch, updatedAt: new Date(),
      // Ticking the box gives consent; it never overrides an earlier "no" (false).
      consent: l!.consent?.whatsapp === undefined ? { ...l!.consent, whatsapp: true, updatedAt: new Date().toISOString(), by: "website booking form" } : l!.consent,
    }).where(eq(leads.id, lead.leadId));

    const start = istAt(d.day, d.time), end = new Date(start.getTime() + 30 * 60000);
    const [open] = await db().select({ id: appointments.id }).from(appointments)
      .where(and(eq(appointments.leadId, lead.leadId), eq(appointments.status, "requested"), gt(appointments.startsAt, new Date()))).limit(1);
    if (open) return json({ ok: false, error: "You already have a visit request with us. We will call you to confirm it; to change it, please call or message us." }, 409, origin);
    const [row] = await guardClash(() => db().insert(appointments).values({
      leadId: lead.leadId, patientId: l!.patientId, name: l!.name, phone: l!.phone, branchId: d.branch, reason: svc?.name ?? null,
      notes: d.message || null, startsAt: start, endsAt: end, status: "requested", kind: "booked", source: "website",
    }).returning({ id: appointments.id }));
    // Requests with no doctor are not covered by the database constraint: if two took the last place at once, undo this one.
    if (await overbooked(d.branch, d.day, { start, end })) {
      await db().delete(appointments).where(eq(appointments.id, row.id));
      return json({ ok: false, error: "That time was just taken. Please pick another.", field: "time" }, 409, origin);
    }
    const id = row.id;
    after(async () => emit("appointment.requested", await appointmentEvent(id)));
    const pretty = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(start);
    return json({ ok: true, id, message: `Thank you. We have your request for ${pretty} at ${time12(d.time)}. Our team will confirm it by call or WhatsApp.` }, 200, origin);
  } catch (e) {
    if (e instanceof BookingError) return json({ ok: false, error: e.message, field: e.field }, 400, origin);
    console.error("[api/booking POST]", e);
    return json({ ok: false, error: "Something went wrong. Please call us." }, 500, origin);
  }
}
