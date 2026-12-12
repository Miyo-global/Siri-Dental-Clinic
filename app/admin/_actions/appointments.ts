"use server";

import { after } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import type { StaffSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { emit, type CrmEvent } from "@/lib/crm/events";
import { normalizePhone } from "@/lib/crm/format";
import { intakeLead } from "@/lib/crm/leads";
import { patientCode } from "@/lib/crm/patient-utils";
import { appointmentScope, canSeePatient, ownDoctorId } from "@/lib/crm/scope";
import { APPT_STATUS_IDS, DURATIONS, canMove, isUndo, istAt, istParts, slotProblem, type ApptStatus } from "@/lib/crm/appointments";
import { advanceLead, appointmentEvent, assertFree, assertWorksAt, BookingError, getBranch, getDoctor, guardClash, onLeave } from "@/lib/crm/booking";
import { istDayKey } from "@/lib/admin/ist";

const { appointments, patients, leads, waitlist, treatments } = schema;

const id = z.coerce.number().int().positive();
const optId = z.union([z.literal(""), z.coerce.number().int().positive()]).optional().transform((v) => (v ? v : null));
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time.");
const duration = z.coerce.number().refine((n) => (DURATIONS as readonly number[]).includes(n), "Pick a length from the list.");

/** BookingError carries a field; hand it to the form as a UserError. */
async function run<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (e instanceof BookingError) throw new UserError(e.message, e.field);
    throw e;
  }
}

/** Load an appointment only if this person may see it. */
async function getAppt(s: StaffSession, apptId: number) {
  const [a] = await db().select().from(appointments).where(and(eq(appointments.id, apptId), appointmentScope(s)));
  if (!a) throw new UserError("This appointment does not exist or is not yours to change.");
  return a;
}

/** Doctors may book only into their own column, assistants only in their branches. */
async function assertMayBook(s: StaffSession, branchId: number, doctorId: number | null) {
  if (can(s.role, "patients.all")) return;
  if (s.role === "doctor") {
    const mine = await ownDoctorId(s.userId);
    if (!mine) throw new UserError("Your login is not linked to a doctor profile. Ask the owner to link it in Clinic setup.");
    if (doctorId !== mine) throw new UserError("You can book only into your own calendar.", "doctorId");
    return;
  }
  if (!s.branchIds.includes(branchId)) throw new UserError("You can book only at your own branches.", "branchId");
}

const fire = (event: CrmEvent, apptId: number, extra?: { lead?: Awaited<ReturnType<typeof advanceLead>>; patient?: Record<string, unknown> }) =>
  after(async () => {
    if (extra?.patient) await emit("patient.created", extra.patient);
    if (extra?.lead) await emit("lead.stage_changed", extra.lead);
    await emit(event, await appointmentEvent(apptId));
  });

/** Who the visit is for: an existing patient, a lead, or a new caller (who becomes a lead so the enquiry is tracked). */
async function resolvePerson(s: StaffSession, o: { patientId: number | null; leadId: number | null; name: string | null; phone: string | null }, walkIn = false) {
  if (o.patientId) {
    if (!(await canSeePatient(s, o.patientId))) throw new UserError("You do not have access to this patient.", "patientId");
    const [p] = await db().select({ id: patients.id, name: patients.name, phone: patients.phone, mergedInto: patients.mergedInto }).from(patients).where(eq(patients.id, o.patientId));
    if (!p) throw new UserError("This patient no longer exists.", "patientId");
    if (p.mergedInto) throw new UserError("This record was merged. Book on the record it points to.", "patientId");
    const [l] = o.leadId && can(s.role, "leads.view") ? await db().select({ id: leads.id }).from(leads).where(eq(leads.id, o.leadId)) : [];
    return { patientId: p.id, leadId: l?.id ?? null, name: p.name, phone: p.phone };
  }
  if (o.leadId) {
    if (!can(s.role, "leads.view")) throw new UserError("You do not have access to leads.");
    const [l] = await db().select({ id: leads.id, name: leads.name, phone: leads.phone, patientId: leads.patientId }).from(leads).where(eq(leads.id, o.leadId));
    if (!l) throw new UserError("This lead no longer exists.");
    return { patientId: l.patientId, leadId: l.id, name: l.name, phone: l.phone };
  }
  if (!o.name) throw new UserError("Pick a patient, or enter the caller's name and phone.", "name");
  const phone = normalizePhone(o.phone);
  if (!phone) throw new UserError("Enter a valid phone number, for example 98765 43210.", "phone");
  const [p] = await db().select({ id: patients.id, name: patients.name }).from(patients).where(and(eq(patients.phone, phone), isNull(patients.mergedInto))).limit(1);
  if (p && (await canSeePatient(s, p.id))) return { patientId: p.id, leadId: null, name: p.name, phone };
  const r = await intakeLead(walkIn ? { name: o.name, phone, source: "walk_in", message: "Walked in" } : { name: o.name, phone, source: "phone", message: "Booked a visit by phone" },
    { actor: s, channel: walkIn ? "note" : "voice" });
  return { patientId: null, leadId: r.leadId, name: o.name, phone };
}

const visitSchema = z.object({
  patientId: optId, leadId: optId, name: opt(120), phone: opt(30),
  branchId: id, doctorId: optId, treatmentId: optId,
  day, time, duration, reason: opt(300), notes: opt(2000), waitlistId: optId,
});

export async function createAppointment(fd: FormData) {
  return act<{ id: number }>("appointments.edit", (s) => run(async () => {
    const d = visitSchema.parse(formObj(fd));
    const branch = await getBranch(d.branchId);
    const doctor = d.doctorId ? await getDoctor(d.doctorId) : null;
    if (doctor) assertWorksAt(doctor, branch.id);
    await assertMayBook(s, branch.id, doctor?.id ?? null);
    const problem = slotProblem({ day: d.day, time: d.time, duration: d.duration, open: branch.open, close: branch.close, onLeave: doctor ? await onLeave(doctor.id, d.day) : false });
    if (problem) throw new UserError(problem, /leave/.test(problem) ? "doctorId" : /date/.test(problem) ? "day" : "time");
    const who = await resolvePerson(s, d);
    const start = istAt(d.day, d.time), slot = { start, end: new Date(start.getTime() + d.duration * 60000) };
    await assertFree({ doctorId: doctor?.id ?? null, patientId: who.patientId, slot });
    const [row] = await guardClash(() => db().insert(appointments).values({
      ...who, branchId: branch.id, doctorId: doctor?.id ?? null, treatmentId: d.treatmentId, reason: d.reason, notes: d.notes,
      startsAt: slot.start, endsAt: slot.end, status: "booked", kind: "booked", source: "staff", createdBy: s.userId,
    }).returning({ id: appointments.id }));
    if (d.waitlistId && can(s.role, "patients.all")) await db().update(waitlist).set({ status: "booked", appointmentId: row.id }).where(and(eq(waitlist.id, d.waitlistId), eq(waitlist.status, "waiting")));
    const lead = await advanceLead(who.leadId, "consultation_booked");
    await audit(s, "appointment.create", "appointment", row.id, { day: d.day, time: d.time, doctorId: doctor?.id ?? null, branchId: branch.id, patientId: who.patientId, leadId: who.leadId });
    fire("appointment.booked", row.id, { lead });
    return { id: row.id };
  }));
}

export async function rescheduleAppointment(fd: FormData) {
  return act("appointments.edit", (s) => run(async () => {
    const d = z.object({ id, branchId: id, doctorId: optId, day, time, duration }).parse(formObj(fd));
    const a = await getAppt(s, d.id);
    if (!["requested", "booked", "no_show"].includes(a.status)) throw new UserError("Only visits that have not started can be moved.");
    const branch = await getBranch(d.branchId);
    const doctor = d.doctorId ? await getDoctor(d.doctorId) : null;
    if (doctor) assertWorksAt(doctor, branch.id);
    await assertMayBook(s, branch.id, doctor?.id ?? null);
    const problem = slotProblem({ day: d.day, time: d.time, duration: d.duration, open: branch.open, close: branch.close, onLeave: doctor ? await onLeave(doctor.id, d.day) : false });
    if (problem) throw new UserError(problem, /leave/.test(problem) ? "doctorId" : /date/.test(problem) ? "day" : "time");
    const start = istAt(d.day, d.time), slot = { start, end: new Date(start.getTime() + d.duration * 60000) };
    await assertFree({ doctorId: doctor?.id ?? null, patientId: a.patientId, slot, excludeId: a.id });
    const moved = await guardClash(() => db().update(appointments).set({
      branchId: branch.id, doctorId: doctor?.id ?? null, startsAt: slot.start, endsAt: slot.end, remindedAt: null,
      status: a.status === "no_show" ? "booked" : a.status, arrivedAt: null, updatedAt: new Date(),
    }).where(and(eq(appointments.id, a.id), eq(appointments.status, a.status))).returning({ id: appointments.id }));
    if (!moved.length) throw new UserError("Someone else just changed this visit. Refresh to see where it is now.");
    const was = istParts(a.startsAt);
    await audit(s, "appointment.reschedule", "appointment", a.id, { from: `${was.day} ${was.time}`, to: `${d.day} ${d.time}`, doctorId: doctor?.id ?? null });
    fire("appointment.rescheduled", a.id);
  }));
}

/** Registers the person as a patient on arrival when the visit was booked for a lead. */
async function ensurePatient(s: StaffSession, a: typeof appointments.$inferSelect) {
  if (a.patientId) return { patientId: a.patientId, created: null };
  const phone = a.phone ? normalizePhone(a.phone) : null;
  if (phone) {
    const [p] = await db().select({ id: patients.id }).from(patients).where(and(eq(patients.phone, phone), isNull(patients.mergedInto))).limit(1);
    if (p) {
      await db().update(appointments).set({ patientId: p.id }).where(and(eq(appointments.id, a.id), isNull(appointments.patientId)));
      if (a.leadId) await db().update(leads).set({ patientId: p.id }).where(eq(leads.id, a.leadId));
      return { patientId: p.id, created: null };
    }
  }
  const [lead] = a.leadId ? await db().select({ source: leads.source }).from(leads).where(eq(leads.id, a.leadId)) : [];
  const source = lead?.source ?? (a.kind === "walk_in" ? "walk_in" : a.source === "website" ? "booking_widget" : "phone");
  for (let attempt = 0; attempt < 2; attempt++) {
    const [{ n }] = await db().select({ n: sql<number>`coalesce(max(${patients.id}), 0)::int + 1 + ${attempt}` }).from(patients);
    try {
      const [p] = await db().insert(patients).values({ code: patientCode(n), name: a.name, phone, branchId: a.branchId, doctorId: a.doctorId, source, createdBy: s.userId })
        .returning({ id: patients.id, code: patients.code });
      await db().update(appointments).set({ patientId: p.id }).where(and(eq(appointments.id, a.id), isNull(appointments.patientId)));
      if (a.leadId) await db().update(leads).set({ patientId: p.id }).where(eq(leads.id, a.leadId));
      await audit(s, "patient.create", "patient", p.id, { code: p.code, fromAppointment: a.id });
      return { patientId: p.id, created: { id: p.id, code: p.code, name: a.name, phone, leadId: a.leadId } };
    } catch (e) {
      const code = (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
      if (code !== "23505" || attempt === 1) throw e;
    }
  }
  throw new UserError("Could not register the patient. Please try again.");
}

const STATUS_EVENT: Partial<Record<ApptStatus, CrmEvent>> = {
  booked: "appointment.booked", arrived: "appointment.checked_in", completed: "appointment.completed",
  cancelled: "appointment.cancelled", no_show: "appointment.no_show",
};

/** Moves a visit along: confirm, check in, seat, finish, cancel or no-show. */
export async function moveAppointment(fd: FormData) {
  return act("appointments.edit", (s) => run(async () => {
    const d = z.object({ id, to: z.enum(APPT_STATUS_IDS), reason: opt(300), doctorId: optId }).parse(formObj(fd));
    const a = await getAppt(s, d.id);
    if (!canMove(a.status, d.to)) throw new UserError("That step does not fit this visit any more. The page may be out of date; refresh it.");
    const now = new Date(), today = istDayKey(now), visitDay = istParts(a.startsAt).day;
    if (d.to === "arrived" && visitDay !== today) throw new UserError("You can check someone in only on the day of their visit. Move the visit to today first.");
    if (d.to === "no_show" && a.startsAt > now) throw new UserError("You can mark a no-show only after the visit time.");
    if (d.to === "cancelled" && !d.reason) throw new UserError("Add a reason for cancelling.", "reason");

    const undo = isUndo(a.status, d.to);
    if (undo && visitDay !== today) throw new UserError("You can undo a step only on the day of the visit.");
    if (undo && d.to === "booked" && a.kind === "walk_in") throw new UserError("A walk-in has no booked time to go back to. Cancel it instead.");

    // A doctor is chosen when confirming a web request, or when seating someone who has none yet.
    let doctorId = a.doctorId;
    if (d.doctorId && ((d.to === "booked" && a.status === "requested") || (d.to === "in_chair" && !a.doctorId))) {
      const doc = await getDoctor(d.doctorId);
      assertWorksAt(doc, a.branchId);
      await assertMayBook(s, a.branchId, doc.id);
      if (await onLeave(doc.id, visitDay)) throw new UserError("That doctor is on leave that day.", "doctorId");
      if (a.kind === "booked") await assertFree({ doctorId: doc.id, patientId: null, slot: { start: a.startsAt, end: a.endsAt }, excludeId: a.id });
      doctorId = doc.id;
    }

    // The status write comes first: its WHERE lets only one of two racing clicks through, so check-in registers one patient.
    const moved = await guardClash(() => db().update(appointments).set({
      status: d.to, doctorId, updatedAt: now,
      ...(d.to === "arrived" && !undo ? { arrivedAt: now } : {}),
      ...(d.to === "arrived" && undo ? { seatedAt: null } : {}),
      ...(d.to === "booked" && undo ? { arrivedAt: null } : {}),
      ...(d.to === "in_chair" ? { seatedAt: now, arrivedAt: a.arrivedAt ?? now } : {}),
      ...(d.to === "completed" ? { completedAt: now, arrivedAt: a.arrivedAt ?? now } : {}),
      ...(d.to === "cancelled" ? { cancelReason: d.reason } : {}),
    }).where(and(eq(appointments.id, a.id), eq(appointments.status, a.status))).returning({ id: appointments.id }));
    if (!moved.length) throw new UserError("Someone else just changed this visit. Refresh to see where it is now.");

    await audit(s, `appointment.${undo ? "undo_" : ""}${d.to}`, "appointment", a.id, { from: a.status, to: d.to, reason: d.reason, doctorId });
    if (undo) return;
    const reg = d.to === "arrived" ? await ensurePatient(s, a) : null;
    const lead = d.to === "booked" ? await advanceLead(a.leadId, "consultation_booked")
      : d.to === "arrived" || d.to === "completed" ? await advanceLead(a.leadId, "visited") : null;
    const event = STATUS_EVENT[d.to];
    if (event) fire(event, a.id, { lead, patient: reg?.created ?? undefined });
  }));
}

/** Seats a walk-in into today's queue straight away. Walk-ins may overlap booked visits; reception fits them in. */
export async function addWalkIn(fd: FormData) {
  return act<{ id: number }>("appointments.edit", (s) => run(async () => {
    const d = z.object({ patientId: optId, name: opt(120), phone: opt(30), branchId: id, doctorId: optId, treatmentId: optId, reason: opt(300) }).parse(formObj(fd));
    const branch = await getBranch(d.branchId);
    const doctor = d.doctorId ? await getDoctor(d.doctorId) : null;
    if (doctor) assertWorksAt(doctor, branch.id);
    await assertMayBook(s, branch.id, doctor?.id ?? null);
    const who = await resolvePerson(s, { patientId: d.patientId, leadId: null, name: d.name, phone: d.phone }, true);
    const now = new Date();
    const [row] = await db().insert(appointments).values({
      ...who, branchId: branch.id, doctorId: doctor?.id ?? null, treatmentId: d.treatmentId, reason: d.reason,
      startsAt: now, endsAt: new Date(now.getTime() + 30 * 60000), status: "arrived", kind: "walk_in", source: "staff", arrivedAt: now, createdBy: s.userId,
    }).returning();
    const reg = await ensurePatient(s, row);
    const lead = await advanceLead(who.leadId, "visited");
    await audit(s, "appointment.walk_in", "appointment", row.id, { branchId: branch.id, doctorId: doctor?.id ?? null, patientId: reg.patientId });
    fire("appointment.checked_in", row.id, { lead, patient: reg.created ?? undefined });
    return { id: row.id };
  }));
}

export async function saveAppointmentNotes(fd: FormData) {
  return act("appointments.edit", async (s) => {
    const d = z.object({ id, notes: opt(2000), reason: opt(300), treatmentId: optId, name: opt(120), phone: opt(30) }).parse(formObj(fd));
    const a = await getAppt(s, d.id);
    // Name and phone can be corrected until the person is registered as a patient (then the patient record is the source).
    const person: { name?: string; phone?: string | null } = {};
    if (!a.patientId && d.name) person.name = d.name;
    if (!a.patientId && fd.has("phone")) {
      const phone = d.phone ? normalizePhone(d.phone) : null;
      if (d.phone && !phone) throw new UserError("Enter a valid phone number, for example 98765 43210.", "phone");
      person.phone = phone;
    }
    if (d.treatmentId) {
      const [t] = await db().select({ id: treatments.id }).from(treatments).where(eq(treatments.id, d.treatmentId));
      if (!t) throw new UserError("Pick a treatment from the list.", "treatmentId");
    }
    await db().update(appointments).set({ ...person, notes: d.notes, reason: d.reason, treatmentId: d.treatmentId, updatedAt: new Date() }).where(eq(appointments.id, a.id));
    await audit(s, "appointment.notes", "appointment", a.id);
  });
}

export async function addToWaitlist(fd: FormData) {
  return act("appointments.edit", (s) => run(async () => {
    const d = z.object({
      patientId: optId, leadId: optId, name: opt(120), phone: opt(30), branchId: optId, doctorId: optId, treatmentId: optId,
      earliest: z.union([z.literal(""), day]).optional().transform((v) => v || null),
      latest: z.union([z.literal(""), day]).optional().transform((v) => v || null),
      preferred: z.enum(["any", "morning", "afternoon", "evening"]).default("any"), note: opt(500),
    }).parse(formObj(fd));
    if (d.earliest && d.latest && d.latest < d.earliest) throw new UserError("The last date must be after the first date.", "latest");
    if (d.branchId) await getBranch(d.branchId);
    if (d.doctorId) await getDoctor(d.doctorId);
    if (!can(s.role, "patients.all") && d.branchId && !s.branchIds.includes(d.branchId) && s.role !== "doctor") throw new UserError("Pick one of your branches.", "branchId");
    const who = await resolvePerson(s, d);
    const [row] = await db().insert(waitlist).values({ ...who, branchId: d.branchId, doctorId: d.doctorId, treatmentId: d.treatmentId, earliest: d.earliest, latest: d.latest, preferred: d.preferred, note: d.note, createdBy: s.userId })
      .returning({ id: waitlist.id });
    await audit(s, "waitlist.add", "waitlist", row.id, { patientId: who.patientId, leadId: who.leadId });
  }));
}

export async function removeFromWaitlist(fd: FormData) {
  return act("appointments.edit", async (s) => {
    if (!can(s.role, "patients.all")) throw new UserError("Only the front desk and managers can take people off the waitlist.");
    const wid = id.parse(fd.get("id"));
    const [w] = await db().update(waitlist).set({ status: "removed" }).where(and(eq(waitlist.id, wid), eq(waitlist.status, "waiting"))).returning({ id: waitlist.id });
    if (!w) throw new UserError("This person is no longer on the waitlist.");
    await audit(s, "waitlist.remove", "waitlist", wid);
  });
}

/**
 * Schedule board drag and drop: move a visit to another time, and to another chair or doctor column.
 * Same checks as a reschedule, plus no two visits in one chair at once.
 */
export async function boardMove(fd: FormData) {
  return act("appointments.edit", (s) => run(async () => {
    const d = z.object({ id, day, time, chair: z.union([z.literal(""), z.coerce.number().int().min(1).max(50)]).optional(), doctorId: optId, mode: z.enum(["chair", "doctor"]) }).parse(formObj(fd));
    const a = await getAppt(s, d.id);
    if (!["requested", "booked"].includes(a.status)) throw new UserError("Only visits that have not started can be moved.");
    const branch = await getBranch(a.branchId);
    const doctorId = d.mode === "doctor" ? d.doctorId : a.doctorId;
    const chair = d.mode === "chair" ? (d.chair || null) : a.chair;
    if (chair && chair > (branch.chairs ?? 3)) throw new UserError("That chair does not exist at this branch.");
    const doctor = doctorId ? await getDoctor(doctorId) : null;
    if (doctor) assertWorksAt(doctor, branch.id);
    await assertMayBook(s, branch.id, doctor?.id ?? null);
    const duration = Math.round((a.endsAt.getTime() - a.startsAt.getTime()) / 60000);
    const problem = slotProblem({ day: d.day, time: d.time, duration, open: branch.open, close: branch.close, onLeave: doctor ? await onLeave(doctor.id, d.day) : false });
    if (problem) throw new UserError(problem);
    const start = istAt(d.day, d.time), slot = { start, end: new Date(start.getTime() + duration * 60000) };
    await assertFree({ doctorId: doctor?.id ?? null, patientId: a.patientId, slot, excludeId: a.id });
    if (chair) {
      const [clash] = await db().select({ id: appointments.id }).from(appointments).where(and(
        eq(appointments.branchId, branch.id), eq(appointments.chair, chair), sql`${appointments.id} <> ${a.id}`,
        sql`${appointments.status} in ('requested','booked','arrived','in_chair')`, sql`${appointments.startsAt} < ${slot.end}`, sql`${appointments.endsAt} > ${slot.start}`)).limit(1);
      if (clash) throw new UserError(`Chair ${chair} is taken at that time.`);
    }
    const moved = await guardClash(() => db().update(appointments).set({ doctorId: doctor?.id ?? null, chair, startsAt: slot.start, endsAt: slot.end, remindedAt: null, updatedAt: new Date() })
      .where(and(eq(appointments.id, a.id), eq(appointments.status, a.status))).returning({ id: appointments.id }));
    if (!moved.length) throw new UserError("Someone else just changed this visit. Refresh to see where it is now.");
    const was = istParts(a.startsAt);
    await audit(s, "appointment.board_move", "appointment", a.id, { from: `${was.day} ${was.time}`, to: `${d.day} ${d.time}`, chair, doctorId: doctor?.id ?? null });
    if (was.day !== d.day || was.time !== d.time) fire("appointment.rescheduled", a.id);
  }));
}
