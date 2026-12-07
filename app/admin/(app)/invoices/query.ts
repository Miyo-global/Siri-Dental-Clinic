import { and, desc, eq, gte, ilike, lte, or, type SQL } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { INVOICE_STATUS } from "@/lib/crm/invoice";

export type InvoiceFilter = { q?: string; status?: string; from?: string; to?: string; page?: string };
const { invoices, patients } = schema;
const isoDay = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export function invoiceWhere(f: InvoiceFilter): SQL | undefined {
  const c: SQL[] = [];
  if (f.status && f.status in INVOICE_STATUS) c.push(eq(invoices.status, f.status as "draft"));
  if (isoDay(f.from)) c.push(gte(invoices.issueDate, f.from!));
  if (isoDay(f.to)) c.push(lte(invoices.issueDate, f.to!));
  const q = f.q?.trim().replace(/[%_\\]/g, "");
  if (q) {
    const p = `%${q}%`;
    const digits = q.replace(/\D/g, "");
    c.push(or(ilike(invoices.number, p), ilike(patients.name, p), ilike(patients.code, p), ...(digits.length >= 4 ? [ilike(patients.phone, `%${digits}%`)] : []))!);
  }
  return c.length ? and(...c) : undefined;
}

export function invoiceRows(f: InvoiceFilter, limit: number, offset = 0, scope?: SQL) {
  return db().select({
    id: invoices.id, number: invoices.number, issueDate: invoices.issueDate, dueDate: invoices.dueDate, status: invoices.status,
    totalPaise: invoices.totalPaise, paidPaise: invoices.paidPaise, taxPaise: invoices.taxPaise,
    patientId: patients.id, patientName: patients.name, patientCode: patients.code, patientPhone: patients.phone,
  }).from(invoices).innerJoin(patients, eq(patients.id, invoices.patientId))
    .where(and(invoiceWhere(f), scope)).orderBy(desc(invoices.issueDate), desc(invoices.id)).limit(limit).offset(offset);
}

/** Patients for the editor select: search matches (code, phone, name) or the 50 most recent, plus the chosen one. */
export async function editorOptions(pq: string | undefined, chosen: number | undefined) {
  const { treatments } = schema;
  const cols = { id: patients.id, name: patients.name, code: patients.code, phone: patients.phone };
  const q = pq?.trim().replace(/[%_\\]/g, "");
  const digits = q?.replace(/\D/g, "") ?? "";
  const [list, picked, cat] = await Promise.all([
    q
      ? db().select(cols).from(patients).where(or(ilike(patients.code, `%${q}%`), ilike(patients.name, `%${q}%`), ...(digits.length >= 4 ? [ilike(patients.phone, `%${digits}%`)] : []))).orderBy(patients.name).limit(50)
      : db().select(cols).from(patients).orderBy(desc(patients.createdAt)).limit(50),
    chosen ? db().select(cols).from(patients).where(eq(patients.id, chosen)) : Promise.resolve([]),
    db().select({ id: treatments.id, name: treatments.name, code: treatments.code, pricePaise: treatments.pricePaise, gstRate: treatments.gstRate, hsnSac: treatments.hsnSac })
      .from(treatments).where(eq(treatments.active, true)).orderBy(treatments.sort, treatments.name),
  ]);
  const seen = new Set(list.map((p) => p.id));
  return { patients: [...picked.filter((p) => !seen.has(p.id)), ...list], treatments: cat };
}
