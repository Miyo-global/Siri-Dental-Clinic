import { and, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/lib/db";

const { patients, doctors } = schema;

export type PatientFilter = { q?: string; doctor?: string; status?: string; tag?: string; page?: string };

export function patientWhere(f: PatientFilter): SQL | undefined {
  const conds: SQL[] = [];
  const q = f.q?.trim().replace(/[%_\\]/g, "").slice(0, 80);
  if (q) {
    const like = `%${q}%`;
    const digits = q.replace(/\D/g, "");
    const any = [ilike(patients.name, like), ilike(patients.code, like), ilike(patients.email, like)];
    if (digits.length >= 3) any.push(ilike(patients.phone, `%${digits}%`));
    conds.push(or(...any)!);
  }
  if (f.doctor === "none") conds.push(isNull(patients.doctorId));
  else if (Number(f.doctor) > 0) conds.push(eq(patients.doctorId, Number(f.doctor)));
  if (f.status === "active" || f.status === "inactive") conds.push(eq(patients.status, f.status));
  const tag = f.tag?.trim().toLowerCase();
  if (tag) conds.push(sql`${patients.tags} @> ${JSON.stringify([tag])}::jsonb`);
  return conds.length ? and(...conds) : undefined;
}

/** Directory rows with derived money columns. `clinical` decides whether note bodies other than general notes are shown. */
export function patientRows(where: SQL | undefined, opts: { limit: number; offset?: number; clinical: boolean }) {
  const noteText = opts.clinical
    ? sql`left(n.body, 90)`
    : sql`case when n.kind = 'general' then left(n.body, 90) else 'Restricted to clinicians' end`;
  return db().select({
    id: patients.id, code: patients.code, name: patients.name, phone: patients.phone, email: patients.email,
    dob: patients.dob, gender: patients.gender, status: patients.status, tags: patients.tags, source: patients.source,
    whatsappConsent: patients.whatsappConsent, createdAt: patients.createdAt, doctor: doctors.name,
    lastPlan: sql<string | null>`(select pi.title from plan_items pi where pi.patient_id = ${patients.id} order by pi.updated_at desc limit 1)`,
    lastNote: sql<string | null>`(select ${noteText} from patient_notes n where n.patient_id = ${patients.id} order by n.created_at desc limit 1)`,
    openPlanPaise: sql<number>`(select coalesce(sum(pi.price_paise), 0)::int from plan_items pi where pi.patient_id = ${patients.id} and pi.status in ('proposed', 'accepted', 'in_progress'))`,
    balancePaise: sql<number>`(select coalesce(sum(i.total_paise - i.paid_paise), 0)::int from invoices i where i.patient_id = ${patients.id} and i.status in ('issued', 'partially_paid'))`,
  }).from(patients).leftJoin(doctors, eq(doctors.id, patients.doctorId))
    .where(where).orderBy(desc(patients.updatedAt)).limit(opts.limit).offset(opts.offset ?? 0);
}

export const filterQuery = (f: PatientFilter) =>
  new URLSearchParams(Object.entries(f).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
