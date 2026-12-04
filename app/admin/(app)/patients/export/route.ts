import { getStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { sourceLabel } from "@/lib/crm/format";
import { tableResponse, type Column } from "@/lib/crm/table-export";
import { ageFromDob } from "@/lib/crm/patient-utils";
import { patientRows, patientWhere } from "../query";
import { and, isNull } from "drizzle-orm";
import { schema } from "@/lib/db";
import { patientScope } from "@/lib/crm/scope";


type Row = Awaited<ReturnType<typeof patientRows>>[number];
const rs = (paise: number) => (paise / 100).toFixed(2);

// Contact and money columns only. Allergies, medical notes and clinical notes stay out of exports on purpose.
const COLUMNS: Column<Row>[] = [
  { header: "Code", value: (r) => r.code },
  { header: "Name", value: (r) => r.name },
  { header: "Phone", value: (r) => r.phone },
  { header: "Email", value: (r) => r.email },
  { header: "Date of birth", value: (r) => r.dob },
  { header: "Age", value: (r) => ageFromDob(r.dob) },
  { header: "Gender", value: (r) => r.gender },
  { header: "Doctor", value: (r) => r.doctor },
  { header: "Source", value: (r) => (r.source ? sourceLabel(r.source) : "") },
  { header: "Tags", value: (r) => r.tags.join(", ") },
  { header: "WhatsApp consent", value: (r) => (r.whatsappConsent ? "Yes" : "No") },
  { header: "Open plan (INR)", value: (r) => rs(r.openPlanPaise) },
  { header: "Balance due (INR)", value: (r) => rs(r.balancePaise) },
  { header: "Status", value: (r) => r.status },
  { header: "Created (UTC)", value: (r) => r.createdAt.toISOString() },
];

export async function GET(req: Request) {
  const s = await getStaff();
  if (!s) return new Response("Please sign in.", { status: 401 });
  if (!can(s.role, "patients.view")) return new Response("Permission denied.", { status: 403 });
  const sp = new URL(req.url).searchParams;
  const f = { q: sp.get("q") ?? undefined, doctor: sp.get("doctor") ?? undefined, status: sp.get("status") ?? undefined, tag: sp.get("tag") ?? undefined };
  const format = sp.get("format") === "xlsx" ? "xlsx" : "csv";
  const rows = await patientRows(and(patientWhere(f), patientScope(s), isNull(schema.patients.mergedInto)), { limit: 20000, clinical: false });
  await audit(s, "patient.export", "patient", undefined, { filter: f, format, rows: rows.length });
  return tableResponse(rows, COLUMNS, "patients", format);
}
