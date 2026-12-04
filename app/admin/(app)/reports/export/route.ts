import { gte, sql } from "drizzle-orm";
import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { db, schema } from "@/lib/db";
import { sourceLabel } from "@/lib/crm/format";
import { tableResponse, type Column } from "@/lib/crm/table-export";

type Row = { source: string; n: number; won: number; replied: number; collectedPaise: number };
const COLUMNS: Column<Row>[] = [
  { header: "Source", value: (r) => sourceLabel(r.source) },
  { header: "Leads", value: (r) => r.n },
  { header: "Became patients", value: (r) => r.won },
  { header: "Conversion %", value: (r) => (r.n ? Math.round((r.won / r.n) * 100) : 0) },
  { header: "Replied to", value: (r) => r.replied },
  { header: "Collected (INR)", value: (r) => (r.collectedPaise / 100).toFixed(2) },
];

/** Leads by source for the chosen range, as CSV or XLSX. Totals only, no personal data. */
export async function GET(req: Request) {
  const s = await getStaff();
  if (!s) return new Response("Please sign in.", { status: 401 });
  if (!can(s.role, "reports.view")) return new Response("Permission denied.", { status: 403 });
  const sp = new URL(req.url).searchParams;
  const days = [30, 90, 365].includes(Number(sp.get("days"))) ? Number(sp.get("days")) : 90;
  const { leads, invoices } = schema;
  const money = can(s.role, "invoices.view");
  const rows = await db().select({
    source: leads.source, n: sql<number>`count(*)::int`,
    won: sql<number>`count(*) filter (where ${leads.stage} = 'won')::int`,
    replied: sql<number>`count(${leads.firstResponseAt})::int`,
    collectedPaise: money
      ? sql<number>`coalesce((select sum(${invoices.paidPaise}) from ${invoices} where ${invoices.patientId} = any(array_agg("leads"."patient_id")) and ${invoices.status} <> 'void'), 0)::int`
      : sql<number>`0`,
  }).from(leads).where(gte(leads.createdAt, new Date(Date.now() - days * 864e5))).groupBy(leads.source).orderBy(sql`count(*) desc`);
  const format = sp.get("format") === "xlsx" ? "xlsx" : "csv";
  await audit(s, "report.export", "report", undefined, { days, format });
  return tableResponse(rows, COLUMNS, `leads-by-source-${days}d`, format);
}
