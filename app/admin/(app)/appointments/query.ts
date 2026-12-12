import { and, asc, eq, gte, inArray, lt, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { StaffSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { appointmentScope } from "@/lib/crm/scope";

const { appointments, branches, doctors, treatments, patients, waitlist } = schema;

export type ApptRow = Awaited<ReturnType<typeof listAppointments>>[number];

export async function listAppointments(s: StaffSession, o: { from: Date; to: Date; branchId?: number | null; doctorId?: number | null; status?: string[] }) {
  const where: (SQL | undefined)[] = [appointmentScope(s), gte(appointments.startsAt, o.from), lt(appointments.startsAt, o.to)];
  if (o.branchId) where.push(eq(appointments.branchId, o.branchId));
  if (o.doctorId) where.push(eq(appointments.doctorId, o.doctorId));
  if (o.status?.length) where.push(inArray(appointments.status, o.status as ["booked"]));
  return db().select({
    id: appointments.id, name: appointments.name, phone: appointments.phone, patientId: appointments.patientId, leadId: appointments.leadId,
    code: patients.code, branchId: appointments.branchId, branch: branches.name, doctorId: appointments.doctorId, doctor: doctors.name,
    treatment: treatments.name, reason: appointments.reason, startsAt: appointments.startsAt, endsAt: appointments.endsAt,
    status: appointments.status, kind: appointments.kind, source: appointments.source, arrivedAt: appointments.arrivedAt, seatedAt: appointments.seatedAt, chair: appointments.chair,
  }).from(appointments).innerJoin(branches, eq(branches.id, appointments.branchId))
    .leftJoin(doctors, eq(doctors.id, appointments.doctorId)).leftJoin(treatments, eq(treatments.id, appointments.treatmentId))
    .leftJoin(patients, eq(patients.id, appointments.patientId))
    .where(and(...where)).orderBy(asc(appointments.startsAt)).limit(500);
}

/** Branches, doctors and treatments for filters and forms, limited to what this person may book into. */
export async function bookingOptions(s: StaffSession) {
  const [b, d, t] = await Promise.all([
    db().select({ id: branches.id, name: branches.name }).from(branches).where(eq(branches.active, true)).orderBy(asc(branches.sort), asc(branches.name)),
    db().select({ id: doctors.id, name: doctors.name, branchIds: doctors.branchIds, userId: doctors.userId }).from(doctors).where(eq(doctors.active, true)).orderBy(asc(doctors.name)),
    db().select({ id: treatments.id, name: treatments.name }).from(treatments).where(eq(treatments.active, true)).orderBy(asc(treatments.sort), asc(treatments.name)),
  ]);
  const all = can(s.role, "patients.all");
  const branchList = all || s.role === "doctor" ? b : b.filter((x) => s.branchIds.includes(x.id));
  const doctorList = s.role === "doctor" ? d.filter((x) => x.userId === s.userId) : d;
  return { branches: branchList, doctors: doctorList.map(({ id, name, branchIds }) => ({ id, name, branchIds })), treatments: t };
}

export async function pendingCounts(s: StaffSession) {
  const [[req], [wait]] = await Promise.all([
    db().select({ n: sql<number>`count(*)::int` }).from(appointments).where(and(appointmentScope(s), eq(appointments.status, "requested"))),
    can(s.role, "patients.all") ? db().select({ n: sql<number>`count(*)::int` }).from(waitlist).where(eq(waitlist.status, "waiting")) : Promise.resolve([{ n: 0 }]),
  ]);
  return { requests: req.n, waitlist: wait.n };
}
