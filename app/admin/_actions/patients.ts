"use server";

import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { emit } from "@/lib/crm/events";
import { normalizePhone, SOURCE_IDS, toPaise } from "@/lib/crm/format";
import { NOTE_KINDS, parseTags, parseTeeth, patientCode, PLAN_STATUS_IDS } from "@/lib/crm/patient-utils";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { canSeePatient } from "@/lib/crm/scope";
import type { StaffSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { deletePrivate } from "@/lib/r2";

const { patients, patientNotes, planItems, treatments, doctors } = schema;

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const optId = z.union([z.literal(""), z.coerce.number().int().positive()]).optional().transform((v) => (v ? v : null));
const id = z.coerce.number().int().positive();

const profile = z.object({
  name: z.string().trim().min(1, "Enter the patient's name.").max(120),
  phone: z.string().trim().max(30).optional().transform((v, ctx) => {
    if (!v) return null;
    const p = normalizePhone(v);
    if (!p) { ctx.addIssue({ code: "custom", message: "Enter a valid phone number, for example 98765 43210." }); return z.NEVER; }
    return p;
  }),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("Enter a valid email.")]).optional().transform((v) => v || null),
  dob: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date of birth.")]).optional()
    .refine((v) => !v || v <= new Date().toISOString().slice(0, 10), "Date of birth cannot be in the future.")
    .transform((v) => v || null),
  gender: z.enum(["", "female", "male", "other"]).optional().transform((v) => v || null),
  address: opt(500),
  allergies: opt(1000),
  medicalNotes: opt(2000),
  doctorId: optId,
  source: z.union([z.literal(""), z.enum(SOURCE_IDS)]).optional().transform((v) => v || null),
  referredBy: opt(120),
  tags: z.string().max(500).optional().transform((v) => parseTags(v)),
  whatsappConsent: z.string().optional().transform((v) => v === "on" || v === "1"),
});

const pgCode = (e: unknown) => (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;

async function nextCode() {
  const [{ n }] = await db().select({ n: sql<number>`coalesce(max(${patients.id}), 0)::int` }).from(patients);
  return patientCode(n + 1);
}

async function guardPatient(s: StaffSession, patientId: number) {
  if (!(await canSeePatient(s, patientId))) throw new UserError("You do not have access to this patient.");
}
async function guardPlanItem(s: StaffSession, planItemId: number) {
  const [r] = await db().select({ p: planItems.patientId }).from(planItems).where(eq(planItems.id, planItemId));
  if (r) await guardPatient(s, r.p);
}

export async function createPatient(fd: FormData) {
  return act("patients.edit", async (s) => {
    const d = profile.parse(formObj(fd));
    if (d.phone && fd.get("allowDuplicate") !== "1") {
      const [dup] = await db().select({ id: patients.id, name: patients.name, code: patients.code }).from(patients).where(eq(patients.phone, d.phone)).limit(1);
      if (dup) return { duplicate: dup };
    }
    let row: { id: number; code: string } | undefined;
    for (let attempt = 0; attempt < 2 && !row; attempt++) {
      try {
        [row] = await db().insert(patients).values({ ...d, code: await nextCode(), createdBy: s.userId }).returning({ id: patients.id, code: patients.code });
      } catch (e) {
        if (pgCode(e) !== "23505" || attempt === 1) throw e;
      }
    }
    if (!row) throw new UserError("Could not create the patient. Please try again.");
    await audit(s, "patient.create", "patient", row.id, { code: row.code });
    const data = { id: row.id, code: row.code, name: d.name, phone: d.phone, email: d.email, source: d.source };
    after(() => emit("patient.created", data));
    return { id: row.id };
  });
}

export async function updatePatient(fd: FormData) {
  return act("patients.edit", async (s) => {
    const pid = id.parse(fd.get("id"));
    await guardPatient(s, pid);
    const d = profile.parse(formObj(fd));
    const [row] = await db().update(patients).set({ ...d, updatedAt: new Date() }).where(eq(patients.id, pid)).returning({ id: patients.id, code: patients.code });
    if (!row) throw new UserError("That patient no longer exists.");
    await audit(s, "patient.update", "patient", pid);
    after(() => emit("patient.updated", { id: pid, code: row.code, name: d.name, phone: d.phone, email: d.email }));
    return { id: pid };
  });
}

export async function setPatientStatus(fd: FormData) {
  return act("patients.edit", async (s) => {
    const d = z.object({ id, status: z.enum(["active", "inactive"]) }).parse(formObj(fd));
    await guardPatient(s, d.id);
    const [row] = await db().update(patients).set({ status: d.status, updatedAt: new Date() }).where(eq(patients.id, d.id)).returning({ code: patients.code });
    if (!row) throw new UserError("That patient no longer exists.");
    await audit(s, "patient.status", "patient", d.id, { status: d.status });
    after(() => emit("patient.updated", { id: d.id, code: row.code, status: d.status }));
  });
}

export async function addNote(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({
      patientId: id,
      kind: z.enum(NOTE_KINDS.map((k) => k.id) as ["clinical", "prescription", "general"]),
      body: z.string().trim().min(1, "Write the note first.").max(5000),
      teeth: z.string().max(200).optional(),
    }).parse(formObj(fd));
    await guardPatient(s, d.patientId);
    const teeth = parseTeeth(d.teeth).join(", ") || null;
    const [row] = await db().insert(patientNotes).values({ patientId: d.patientId, kind: d.kind, body: d.body, teeth, authorUserId: s.userId }).returning({ id: patientNotes.id });
    await audit(s, "patient.note_add", "patient", d.patientId, { noteId: row.id, kind: d.kind });
  });
}

export async function addPlanItem(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({
      patientId: id,
      treatmentId: optId,
      title: opt(160),
      tooth: z.string().max(60).optional(),
      doctorId: optId,
      price: z.string().max(20).optional(),
    }).parse(formObj(fd));
    await guardPatient(s, d.patientId);
    const [t] = d.treatmentId ? await db().select().from(treatments).where(eq(treatments.id, d.treatmentId)) : [];
    if (d.treatmentId && !t) throw new UserError("That treatment is no longer in the catalogue.");
    const title = d.title || t?.name;
    if (!title) throw new UserError("Pick a treatment or type a title.");
    let pricePaise = d.price ? toPaise(d.price) : t?.pricePaise ?? 0;
    if (!Number.isFinite(pricePaise) || pricePaise < 0) throw new UserError("Enter a valid price in rupees.");
    pricePaise = Math.min(pricePaise, 100_000_000);
    if (d.doctorId) {
      const [doc] = await db().select({ id: doctors.id }).from(doctors).where(eq(doctors.id, d.doctorId));
      if (!doc) throw new UserError("That doctor no longer exists.");
    }
    const tooth = parseTeeth(d.tooth).join(", ") || null;
    const [row] = await db().insert(planItems).values({ patientId: d.patientId, treatmentId: t?.id ?? null, title, tooth, doctorId: d.doctorId, pricePaise }).returning({ id: planItems.id });
    await audit(s, "plan_item.create", "patient", d.patientId, { planItemId: row.id, title, pricePaise });
  });
}

export async function setPlanItemStatus(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({ id, status: z.enum(PLAN_STATUS_IDS) }).parse(formObj(fd));
    await guardPlanItem(s, d.id);
    const [row] = await db().update(planItems).set({ status: d.status, updatedAt: new Date() })
      .where(and(eq(planItems.id, d.id), ne(planItems.status, d.status))).returning({ patientId: planItems.patientId });
    if (row) await audit(s, "plan_item.status", "patient", row.patientId, { planItemId: d.id, status: d.status });
  });
}

export async function deletePlanItem(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const pid = id.parse(fd.get("id"));
    await guardPlanItem(s, pid);
    const [row] = await db().delete(planItems).where(eq(planItems.id, pid)).returning({ patientId: planItems.patientId, title: planItems.title });
    if (row) await audit(s, "plan_item.delete", "patient", row.patientId, { planItemId: pid, title: row.title });
  });
}

const box = (fd: FormData, k: string) => fd.get(k) === "on";

/** Branch, guardian, insurance and consent flags. Consent changes emit consent.updated. */
export async function updatePatientExtras(fd: FormData) {
  return act("patients.edit", async (s) => {
    const d = z.object({
      id,
      branchId: optId,
      guardianCode: z.string().trim().max(20).optional().transform((v) => v?.toUpperCase() || null),
      insurer: opt(120),
      insurancePolicy: opt(60),
    }).parse(formObj(fd));
    await guardPatient(s, d.id);
    let guardianId: number | null = null;
    if (d.guardianCode) {
      const [g] = await db().select({ id: patients.id }).from(patients).where(and(eq(patients.code, d.guardianCode), isNull(patients.mergedInto)));
      if (!g) throw new UserError(`No patient with code ${d.guardianCode}.`, "guardianCode");
      if (g.id === d.id) throw new UserError("A patient cannot be their own guardian.", "guardianCode");
      guardianId = g.id;
    }
    const [cur] = await db().select({ consent: patients.consent, code: patients.code }).from(patients).where(eq(patients.id, d.id));
    if (!cur) throw new UserError("That patient no longer exists.");
    const consent = { whatsapp: box(fd, "cWhatsapp"), sms: box(fd, "cSms"), email: box(fd, "cEmail"), marketing: box(fd, "cMarketing"), treatment: box(fd, "cTreatment") };
    const old = cur.consent ?? {};
    const changed = (Object.keys(consent) as (keyof typeof consent)[]).some((k) => !!old[k] !== consent[k]);
    await db().update(patients).set({
      branchId: d.branchId, guardianId, insurer: d.insurer, insurancePolicy: d.insurancePolicy, whatsappConsent: consent.whatsapp,
      consent: changed ? { ...consent, updatedAt: new Date().toISOString(), by: s.email } : old, updatedAt: new Date(),
    }).where(eq(patients.id, d.id));
    await audit(s, "patient.extras", "patient", d.id, { consentChanged: changed });
    if (changed) after(() => emit("consent.updated", { patientId: d.id, code: cur.code, consent }));
  });
}

/** Merge a duplicate into the kept record. History moves over; the duplicate is kept, inactive, pointing at the survivor. */
export async function mergePatient(fd: FormData) {
  return act("patients.edit", async (s) => {
    if (!can(s.role, "patients.all")) throw new UserError("Only reception and managers can merge records.");
    const d = z.object({ id, intoCode: z.string().trim().min(1, "Enter the code of the record to keep.").max(20).transform((v) => v.toUpperCase()) }).parse(formObj(fd));
    const [into] = await db().select({ id: patients.id, mergedInto: patients.mergedInto }).from(patients).where(eq(patients.code, d.intoCode));
    if (!into) throw new UserError(`No patient with code ${d.intoCode}.`, "intoCode");
    if (into.id === d.id) throw new UserError("Pick a different record to keep.", "intoCode");
    if (into.mergedInto) throw new UserError("That record was itself merged. Use the record it points to.");
    const [from] = await db().select({ id: patients.id, mergedInto: patients.mergedInto }).from(patients).where(eq(patients.id, d.id));
    if (!from) throw new UserError("That patient no longer exists.");
    if (from.mergedInto) throw new UserError("This record was already merged.");
    const move = { patientId: into.id };
    // One atomic batch: a failure half way would split a patient's history across two records.
    await db().batch([
      db().update(planItems).set(move).where(eq(planItems.patientId, d.id)),
      db().update(patientNotes).set(move).where(eq(patientNotes.patientId, d.id)),
      db().update(schema.patientFiles).set(move).where(eq(schema.patientFiles.patientId, d.id)),
      db().update(schema.invoices).set(move).where(eq(schema.invoices.patientId, d.id)),
      db().update(schema.messages).set(move).where(eq(schema.messages.patientId, d.id)),
      db().update(schema.leads).set(move).where(eq(schema.leads.patientId, d.id)),
      db().update(schema.appointments).set(move).where(eq(schema.appointments.patientId, d.id)),
      db().update(schema.waitlist).set(move).where(eq(schema.waitlist.patientId, d.id)),
      // Records merged into this one earlier now point straight at the survivor, and dependants follow their guardian.
      db().update(patients).set({ mergedInto: into.id }).where(eq(patients.mergedInto, d.id)),
      db().update(patients).set({ guardianId: into.id }).where(eq(patients.guardianId, d.id)),
      db().update(patients).set({ mergedInto: into.id, status: "inactive", updatedAt: new Date() }).where(eq(patients.id, d.id)),
    ]);
    await audit(s, "patient.merge", "patient", into.id, { from: d.id });
    return { id: into.id };
  });
}

export async function deletePatientFile(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({ id }).parse(formObj(fd));
    const [f] = await db().select().from(schema.patientFiles).where(eq(schema.patientFiles.id, d.id));
    if (!f) throw new UserError("That file was already deleted.");
    await guardPatient(s, f.patientId);
    await db().delete(schema.patientFiles).where(eq(schema.patientFiles.id, f.id));
    await audit(s, "patient.file_delete", "patient", f.patientId, { fileId: f.id, kind: f.kind });
    // The row is gone first, so a failed storage delete only leaves an orphan object, never a broken link.
    try { await deletePrivate(f.r2Key); } catch (e) { console.error("[patient-files] delete object", f.r2Key, e); }
  });
}
