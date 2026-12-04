import { timingSafeEqual } from "node:crypto";
import { and, eq, gt, inArray, isNull, lt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { emit } from "@/lib/crm/events";
import { invoiceShareUrl } from "@/lib/crm/payments";
import { rupees } from "@/lib/crm/format";
import { istDayKey } from "@/lib/admin/ist";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") || "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

const REMIND_ON_DAY = new Set([1, 7, 14, 30]);

/**
 * Daily CRM job. Raises invoice.overdue on days 1, 7, 14 and 30 past due, and lead.untouched for new
 * leads nobody has answered yet.
 * ponytail: Vercel Hobby runs crons once a day, so "untouched after N hours" is checked daily; move to hourly on Pro.
 */
export async function GET(req: Request) {
  if (!authorised(req)) return Response.json({ error: "Unauthorised" }, { status: 401 });
  const { invoices, patients, leads } = schema;
  const today = istDayKey(new Date());
  const due = await db().select({ i: invoices, name: patients.name }).from(invoices).innerJoin(patients, eq(patients.id, invoices.patientId))
    .where(and(inArray(invoices.status, ["issued", "partially_paid"]), lt(invoices.dueDate, today)));
  let overdue = 0;
  for (const { i, name } of due) {
    const days = Math.round((Date.parse(today) - Date.parse(i.dueDate!)) / 864e5);
    if (!REMIND_ON_DAY.has(days)) continue;
    overdue++;
    const balancePaise = i.totalPaise - i.paidPaise;
    await emit("invoice.overdue", { id: i.id, number: i.number, patientId: i.patientId, name, daysOverdue: days, balancePaise, balance: rupees(balancePaise), dueDate: i.dueDate, pdfUrl: invoiceShareUrl(i.shareToken) });
  }
  const week = new Date(Date.now() - 7 * 864e5), hour = new Date(Date.now() - 36e5);
  const waiting = await db().select().from(leads)
    .where(and(eq(leads.stage, "new"), isNull(leads.firstResponseAt), lt(leads.createdAt, hour), gt(leads.createdAt, week)));
  for (const l of waiting) {
    await emit("lead.untouched", { id: l.id, name: l.name, phone: l.phone, source: l.source, service: l.service, hoursWaiting: Math.round((Date.now() - l.createdAt.getTime()) / 36e5) });
  }
  return Response.json({ ok: true, overdue, untouched: waiting.length, at: new Date().toISOString() });
}
