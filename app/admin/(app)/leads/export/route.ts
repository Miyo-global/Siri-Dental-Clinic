import { desc, eq } from "drizzle-orm";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { db, schema } from "@/lib/db";
import { leadWhere } from "@/lib/crm/leads";
import { sourceLabel, stageLabel } from "@/lib/crm/format";
import { tableResponse, type Column } from "@/lib/crm/table-export";

const { leads, user } = schema;

export async function GET(req: Request) {
  const s = await getStaff();
  if (!s) return new Response("Please sign in.", { status: 401 });
  if (!can(s.role, "leads.view")) return new Response("Permission denied.", { status: 403 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const rows = await db().select({ l: leads, assignee: user.name }).from(leads).leftJoin(user, eq(user.id, leads.assignedTo))
    .where(leadWhere(sp)).orderBy(desc(leads.createdAt)).limit(20000);
  type R = (typeof rows)[number];
  const cols: Column<R>[] = [
    { header: "ID", value: (r) => r.l.id },
    { header: "Name", value: (r) => r.l.name },
    { header: "Phone", value: (r) => r.l.phone },
    { header: "Email", value: (r) => r.l.email },
    { header: "Source", value: (r) => sourceLabel(r.l.source) },
    { header: "Service", value: (r) => r.l.service },
    { header: "Stage", value: (r) => stageLabel(r.l.stage) },
    { header: "Assigned to", value: (r) => r.assignee },
    { header: "Value (INR)", value: (r) => r.l.valuePaise / 100 },
    { header: "Touches", value: (r) => r.l.touches },
    { header: "Lost reason", value: (r) => r.l.lostReason },
    { header: "Patient ID", value: (r) => r.l.patientId },
    { header: "UTM source", value: (r) => r.l.utm.source },
    { header: "UTM medium", value: (r) => r.l.utm.medium },
    { header: "UTM campaign", value: (r) => r.l.utm.campaign },
    { header: "UTM term", value: (r) => r.l.utm.term },
    { header: "UTM content", value: (r) => r.l.utm.content },
    { header: "gclid", value: (r) => r.l.utm.gclid },
    { header: "fbclid", value: (r) => r.l.utm.fbclid },
    { header: "Landing page", value: (r) => r.l.utm.landing },
    { header: "Referrer", value: (r) => r.l.utm.referrer },
    { header: "Created (UTC)", value: (r) => r.l.createdAt.toISOString() },
    { header: "Last contact (UTC)", value: (r) => r.l.lastContactAt?.toISOString() },
  ];
  const format = sp.format === "xlsx" ? "xlsx" : "csv";
  await audit(s, "lead.export", "lead", undefined, { filter: sp, rows: rows.length, format });
  return tableResponse(rows, cols, "leads", format);
}
