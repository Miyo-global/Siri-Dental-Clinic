import { and, eq, gt, inArray, lt, lte, gte, ne, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ACTIVE, BEFORE_BOOKED, BEFORE_VISITED, HOLDS_TIME, freeSlots, istDayRange, istParts, parseHours, time12, type Interval } from "./appointments";

const { appointments, branches, doctors, doctorLeave, treatments, leads } = schema;

export class BookingError extends Error {
  constructor(message: string, readonly field?: string) { super(message); }
}

export async function getBranch(id: number) {
  const [b] = await db().select({ id: branches.id, name: branches.name, slug: branches.slug, hours: branches.hours, chairs: branches.chairs, active: branches.active }).from(branches).where(eq(branches.id, id));
  if (!b || !b.active) throw new BookingError("Pick an open branch.", "branchId");
  return { ...b, ...parseHours(b.hours) };
}

export async function getDoctor(id: number) {
  const [d] = await db().select({ id: doctors.id, name: doctors.name, active: doctors.active, branchIds: doctors.branchIds, userId: doctors.userId }).from(doctors).where(eq(doctors.id, id));
  if (!d || !d.active) throw new BookingError("Pick an active doctor.", "doctorId");
  return d;
}

/** A doctor with no branches set works at every branch. */
export function assertWorksAt(doc: { branchIds: number[] }, branchId: number) {
  if (doc.branchIds.length && !doc.branchIds.includes(branchId)) throw new BookingError("That doctor does not work at this branch.", "doctorId");
}

export async function onLeave(doctorId: number, day: string): Promise<boolean> {
  const [r] = await db().select({ id: doctorLeave.id }).from(doctorLeave)
    .where(and(eq(doctorLeave.doctorId, doctorId), lte(doctorLeave.fromDate, day), gte(doctorLeave.toDate, day))).limit(1);
  return !!r;
}

/** A friendly clash check before writing. The exclusion constraint is the real guard against races. */
export async function assertFree(o: { doctorId: number | null; patientId: number | null; slot: Interval; excludeId?: number }) {
  const overlap = and(lt(appointments.startsAt, o.slot.end), gt(appointments.endsAt, o.slot.start), o.excludeId ? ne(appointments.id, o.excludeId) : undefined);
  if (o.doctorId) {
    const [c] = await db().select({ name: appointments.name, startsAt: appointments.startsAt }).from(appointments)
      .where(and(overlap, eq(appointments.doctorId, o.doctorId), eq(appointments.kind, "booked"), inArray(appointments.status, [...HOLDS_TIME]))).limit(1);
    if (c) throw new BookingError(`The doctor already has ${c.name} at ${time12(istParts(c.startsAt).time)}. Pick another time or doctor.`, "time");
  }
  if (o.patientId) {
    const [c] = await db().select({ startsAt: appointments.startsAt }).from(appointments)
      .where(and(overlap, eq(appointments.patientId, o.patientId), inArray(appointments.status, [...ACTIVE]))).limit(1);
    if (c) throw new BookingError(`This patient already has a visit at ${time12(istParts(c.startsAt).time)} that day.`, "time");
  }
}

const pgCode = (e: unknown) => (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;

/** Runs a write and turns the double-booking constraint into a message for the person. */
export async function guardClash<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (pgCode(e) === "23P01") throw new BookingError("Someone just booked that doctor at this time. Pick another time.", "time");
    throw e;
  }
}

/** Doctors who work at a branch (no branches set means every branch). */
export async function branchDoctors(branchId: number) {
  const rows = await db().select({ id: doctors.id, name: doctors.name, branchIds: doctors.branchIds }).from(doctors).where(eq(doctors.active, true)).orderBy(doctors.name);
  return rows.filter((d) => !d.branchIds.length || d.branchIds.includes(branchId));
}

/** How many visits a branch can hold at once on a day: doctors there not on leave (1 if it has no doctors yet). */
export async function branchCapacity(branchId: number, day: string): Promise<number> {
  const docs = await branchDoctors(branchId);
  if (!docs.length) return 1;
  const leave = await Promise.all(docs.map((d) => onLeave(d.id, day)));
  return leave.filter((l) => !l).length;
}

/** Active visits at a branch that overlap a time range. */
const branchBusy = (branchId: number, from: Date, to: Date, excludeId?: number) =>
  db().select({ start: appointments.startsAt, end: appointments.endsAt }).from(appointments)
    .where(and(eq(appointments.branchId, branchId), inArray(appointments.status, [...ACTIVE]), lt(appointments.startsAt, to), gt(appointments.endsAt, from), excludeId ? ne(appointments.id, excludeId) : undefined));

/** Open start times for the public booking form. A request with no doctor uses one place. */
export async function publicSlots(branchId: number, day: string, duration = 30): Promise<string[]> {
  const b = await getBranch(branchId);
  const { from, to } = istDayRange(day);
  const [capacity, busy] = await Promise.all([branchCapacity(branchId, day), branchBusy(branchId, from, to)]);
  // ponytail: one hour of notice for web requests; make it a branch setting if the clinic asks.
  return freeSlots({ day, open: b.open, close: b.close, duration, busy, capacity, leadMinutes: 60 });
}

/** True when more active visits overlap this slot than the branch can hold (used to undo a racing web request). */
export async function overbooked(branchId: number, day: string, slot: Interval): Promise<boolean> {
  const [capacity, busy] = await Promise.all([branchCapacity(branchId, day), branchBusy(branchId, slot.start, slot.end)]);
  return busy.length > capacity;
}

const whenFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** Event payload: flat fields that automations and webhooks can use in conditions and message templates. */
export async function appointmentEvent(id: number): Promise<Record<string, unknown>> {
  const [r] = await db().select({ a: appointments, branch: branches.name, doctor: doctors.name, treatment: treatments.name })
    .from(appointments).innerJoin(branches, eq(branches.id, appointments.branchId))
    .leftJoin(doctors, eq(doctors.id, appointments.doctorId)).leftJoin(treatments, eq(treatments.id, appointments.treatmentId))
    .where(eq(appointments.id, id));
  if (!r) return { id };
  const { day, time } = istParts(r.a.startsAt);
  return {
    id, patientId: r.a.patientId, leadId: r.a.leadId, name: r.a.name, phone: r.a.phone, status: r.a.status, kind: r.a.kind, bookedBy: r.a.source,
    branch: r.branch, doctor: r.doctor ?? "", treatment: r.treatment ?? r.a.reason ?? "", reason: r.a.reason ?? "",
    date: day, time: time12(time), when: `${whenFmt.format(r.a.startsAt)} at ${time12(time)}`, startsAt: r.a.startsAt.toISOString(),
    cancelReason: r.a.cancelReason ?? undefined,
  };
}

/** Moves a lead forward to "consultation_booked" or "visited", never backwards. Returns the change for an event. */
export async function advanceLead(leadId: number | null, to: "consultation_booked" | "visited"): Promise<{ id: number; name: string; from: string; to: string } | null> {
  if (!leadId) return null;
  const before = (to === "visited" ? BEFORE_VISITED : BEFORE_BOOKED) as readonly string[];
  const [l] = await db().select({ id: leads.id, name: leads.name, stage: leads.stage }).from(leads).where(eq(leads.id, leadId));
  if (!l || !before.includes(l.stage)) return null;
  // The stage check in the WHERE keeps two racing moves from sending the lead backwards.
  const moved = await db().update(leads).set({ stage: to, updatedAt: new Date(), firstResponseAt: sql`coalesce(${leads.firstResponseAt}, now())` })
    .where(and(eq(leads.id, leadId), eq(leads.stage, l.stage))).returning({ id: leads.id });
  return moved.length ? { id: l.id, name: l.name, from: l.stage, to } : null;
}

/** Open start times for staff: one doctor's free times, or the branch's when no doctor is picked. */
export async function staffSlots(o: { branchId: number; doctorId: number | null; day: string; duration: number; excludeId?: number }): Promise<string[]> {
  if (!o.doctorId) {
    const b = await getBranch(o.branchId);
    const { from, to } = istDayRange(o.day);
    const [capacity, busy] = await Promise.all([branchCapacity(o.branchId, o.day), branchBusy(o.branchId, from, to, o.excludeId)]);
    return freeSlots({ day: o.day, open: b.open, close: b.close, duration: o.duration, busy, capacity });
  }
  const [b, leave] = await Promise.all([getBranch(o.branchId), onLeave(o.doctorId, o.day)]);
  if (leave) return [];
  const { from, to } = istDayRange(o.day);
  const busy = await db().select({ start: appointments.startsAt, end: appointments.endsAt }).from(appointments)
    .where(and(eq(appointments.doctorId, o.doctorId), eq(appointments.kind, "booked"), inArray(appointments.status, [...HOLDS_TIME]),
      lt(appointments.startsAt, to), gt(appointments.endsAt, from), o.excludeId ? ne(appointments.id, o.excludeId) : undefined));
  return freeSlots({ day: o.day, open: b.open, close: b.close, duration: o.duration, busy });
}
