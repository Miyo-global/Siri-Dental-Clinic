import { getStaff } from "@/lib/auth";
import { patientScope } from "@/lib/crm/scope";

import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { tableResponse, type Column } from "@/lib/crm/table-export";
import { balance, INVOICE_STATUS, type InvoiceStatus } from "@/lib/crm/invoice";
import { invoiceRows } from "../query";

type Row = Awaited<ReturnType<typeof invoiceRows>>[number];
const rs = (p: number) => Math.round(p) / 100;

const COLS: Column<Row>[] = [
  { header: "Number", value: (r) => (r.status === "draft" ? `Draft #${r.id}` : r.number) },
  { header: "Issue date", value: (r) => r.issueDate },
  { header: "Due date", value: (r) => r.dueDate },
  { header: "Patient", value: (r) => r.patientName },
  { header: "Patient ID", value: (r) => r.patientCode },
  { header: "Phone", value: (r) => r.patientPhone },
  { header: "GST (INR)", value: (r) => rs(r.taxPaise) },
  { header: "Total (INR)", value: (r) => rs(r.totalPaise) },
  { header: "Paid (INR)", value: (r) => rs(r.paidPaise) },
  { header: "Balance (INR)", value: (r) => (r.status === "void" || r.status === "draft" ? "" : rs(balance(r.totalPaise, r.paidPaise))) },
  { header: "Status", value: (r) => INVOICE_STATUS[r.status as InvoiceStatus]?.label ?? r.status },
];

export async function GET(req: Request) {
  const s = await getStaff();
  if (!s) return new Response("Please sign in.", { status: 401 });
  if (!can(s.role, "invoices.view")) return new Response("Permission denied.", { status: 403 });
  const f = Object.fromEntries(new URL(req.url).searchParams);
  const format = f.format === "xlsx" ? "xlsx" : "csv";
  const rows = await invoiceRows(f, 20000, 0, patientScope(s));
  await audit(s, "invoice.export", "invoice", undefined, { filter: f, rows: rows.length, format });
  return tableResponse(rows, COLS, "invoices", format);
}
