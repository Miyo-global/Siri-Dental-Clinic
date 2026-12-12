"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { canSeePatient } from "@/lib/crm/scope";
import { isFdiTooth, parseTeeth } from "@/lib/crm/patient-utils";
import { FORM_KINDS, formQuestions, LAB_STATUS_IDS, normSurfaces, RECALL_STATUS_IDS, TOOTH_CONDITION_IDS } from "@/lib/crm/clinical";
import { toPaise } from "@/lib/crm/format";
import type { StaffSession } from "@/lib/auth";
import type { RxLine } from "@/lib/db/schema";

const id = z.coerce.number().int().positive();
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const day = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg).refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), msg);

async function guard(s: StaffSession, patientId: number) {
  if (!(await canSeePatient(s, patientId))) throw new UserError("You do not have access to this patient.");
}
/** Loads the row's patient id and checks access to it; 404-style message when the row is gone. */
async function ownerOf(table: typeof schema.recalls | typeof schema.labOrders | typeof schema.toothConditions, rowId: number, s: StaffSession) {
  const [r] = await db().select({ p: table.patientId }).from(table).where(eq(table.id, rowId));
  if (!r) throw new UserError("That record no longer exists.");
  await guard(s, r.p);
  return r.p;
}

/* ---------------- Dental chart */

export async function saveToothCondition(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({
      patientId: id,
      teeth: z.string().trim().min(1, "Pick a tooth on the chart.").max(200),
      condition: z.enum(TOOTH_CONDITION_IDS, { message: "Pick a condition." }),
      note: opt(500),
    }).parse(formObj(fd));
    await guard(s, d.patientId);
    const teeth = parseTeeth(d.teeth).filter(isFdiTooth);
    if (!teeth.length) throw new UserError("Use FDI tooth numbers, for example 16 or 55.", "teeth");
    const surfaces = normSurfaces(fd.getAll("surface").join(""));
    await db().insert(schema.toothConditions).values(teeth.map((tooth) => ({ patientId: d.patientId, tooth, condition: d.condition, surfaces, note: d.note, createdBy: s.userId })));
    await audit(s, "chart.update", "patient", d.patientId, { teeth, condition: d.condition, surfaces });
  });
}

export async function deleteToothCondition(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const rid = id.parse(fd.get("id"));
    const p = await ownerOf(schema.toothConditions, rid, s);
    await db().delete(schema.toothConditions).where(eq(schema.toothConditions.id, rid));
    await audit(s, "chart.delete", "patient", p, { conditionId: rid });
  });
}

/* ---------------- Treatment plan phases and acceptance */

export async function setPlanPhase(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({ id, phase: z.coerce.number().int().min(1, "Phases start at 1.").max(9, "Use phases 1 to 9.") }).parse(formObj(fd));
    const [r] = await db().select({ p: schema.planItems.patientId }).from(schema.planItems).where(eq(schema.planItems.id, d.id));
    if (!r) throw new UserError("That plan item no longer exists.");
    await guard(s, r.p);
    await db().update(schema.planItems).set({ phase: d.phase, updatedAt: new Date() }).where(eq(schema.planItems.id, d.id));
    await audit(s, "plan_item.phase", "patient", r.p, { planItemId: d.id, phase: d.phase });
  });
}

/** Patient said yes to the estimate: every proposed item becomes accepted and gets a timestamp. */
export async function acceptPlan(fd: FormData) {
  return act("patients.edit", async (s) => {
    const pid = id.parse(fd.get("patientId"));
    await guard(s, pid);
    const rows = await db().update(schema.planItems).set({ status: "accepted", acceptedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(schema.planItems.patientId, pid), eq(schema.planItems.status, "proposed"))).returning({ id: schema.planItems.id });
    if (!rows.length) throw new UserError("There are no proposed items to accept.");
    await audit(s, "plan.accept", "patient", pid, { items: rows.map((r) => r.id) });
  });
}

/* ---------------- Prescriptions */

export async function savePrescription(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({ patientId: id, doctorId: z.union([z.literal(""), id]).optional(), advice: opt(1000) }).parse(formObj(fd));
    await guard(s, d.patientId);
    const drugs = fd.getAll("drug").map(String), dose = fd.getAll("dose").map(String), freq = fd.getAll("freq").map(String), days = fd.getAll("days").map(String), note = fd.getAll("rxnote").map(String);
    const items: RxLine[] = [];
    drugs.forEach((drug, i) => {
      const name = drug.trim().slice(0, 120);
      if (!name) return;
      const n = Number(days[i]);
      items.push({ drug: name, dose: dose[i]?.trim().slice(0, 60) || undefined, freq: freq[i]?.trim().slice(0, 60) || undefined, days: Number.isInteger(n) && n > 0 && n < 366 ? n : undefined, note: note[i]?.trim().slice(0, 200) || undefined });
    });
    if (!items.length) throw new UserError("Add at least one medicine.", "drug");
    const [row] = await db().insert(schema.prescriptions).values({ patientId: d.patientId, doctorId: d.doctorId || null, items, advice: d.advice, createdBy: s.userId }).returning({ id: schema.prescriptions.id });
    await audit(s, "prescription.create", "patient", d.patientId, { prescriptionId: row.id, count: items.length });
    return { id: row.id };
  });
}

/* ---------------- Consent and intake forms */

export async function saveFormTemplate(fd: FormData) {
  return act("crm.settings", async (s) => {
    const d = z.object({
      id: z.union([z.literal(""), id]).optional(),
      kind: z.enum(FORM_KINDS.map((k) => k.id) as ["consent", "intake"]),
      title: z.string().trim().min(1, "Give the form a title.").max(120),
      body: z.string().trim().min(10, "Write the form text.").max(10000),
    }).parse(formObj(fd));
    const active = fd.get("active") === "on";
    if (d.id) {
      await db().update(schema.formTemplates).set({ kind: d.kind, title: d.title, body: d.body, active }).where(eq(schema.formTemplates.id, d.id));
      await audit(s, "form_template.update", "form_template", d.id);
    } else {
      const [r] = await db().insert(schema.formTemplates).values({ kind: d.kind, title: d.title, body: d.body, active, createdBy: s.userId }).returning({ id: schema.formTemplates.id });
      await audit(s, "form_template.create", "form_template", r.id);
    }
  });
}

/** Signs a copy for the patient. The signature is a small PNG data URL drawn on the tablet. */
export async function signForm(fd: FormData) {
  return act("patients.edit", async (s) => {
    const d = z.object({
      patientId: id, templateId: id,
      signedName: z.string().trim().min(2, "Type the name of the person signing.").max(120),
      signature: z.string().max(200_000).optional(),
    }).parse(formObj(fd));
    if (fd.get("agree") !== "on") throw new UserError("Tick the box to confirm the patient has read and agrees.", "agree");
    await guard(s, d.patientId);
    const [t] = await db().select().from(schema.formTemplates).where(and(eq(schema.formTemplates.id, d.templateId), eq(schema.formTemplates.active, true)));
    if (!t) throw new UserError("That form is no longer available.");
    const sig = d.signature && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.signature) ? d.signature : null;
    const answers: Record<string, string> = {};
    formQuestions(t.body).forEach((q, i) => { answers[q] = String(fd.get(`q${i}`) ?? "").trim().slice(0, 500); });
    const [r] = await db().insert(schema.formResponses).values({ patientId: d.patientId, templateId: t.id, kind: t.kind, title: t.title, body: t.body, answers, signedName: d.signedName, signature: sig, createdBy: s.userId }).returning({ id: schema.formResponses.id });
    await audit(s, "form.sign", "patient", d.patientId, { responseId: r.id, title: t.title });
  });
}

/* ---------------- Recalls */

export async function addRecall(fd: FormData) {
  return act("patients.edit", async (s) => {
    const d = z.object({ patientId: id, dueOn: day("Pick the due date."), reason: z.string().trim().min(1, "Pick a reason.").max(120), note: opt(500) }).parse(formObj(fd));
    await guard(s, d.patientId);
    const [r] = await db().insert(schema.recalls).values({ ...d, createdBy: s.userId }).returning({ id: schema.recalls.id });
    await audit(s, "recall.create", "patient", d.patientId, { recallId: r.id, dueOn: d.dueOn });
  });
}

export async function setRecallStatus(fd: FormData) {
  return act("patients.edit", async (s) => {
    const d = z.object({ id, status: z.enum(RECALL_STATUS_IDS) }).parse(formObj(fd));
    const p = await ownerOf(schema.recalls, d.id, s);
    await db().update(schema.recalls).set({ status: d.status }).where(eq(schema.recalls.id, d.id));
    await audit(s, "recall.status", "patient", p, { recallId: d.id, status: d.status });
  });
}

/* ---------------- Lab orders */

export async function addLabOrder(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({
      patientId: id, lab: z.string().trim().min(1, "Name the lab.").max(120), work: z.string().trim().min(1, "Describe the work.").max(200),
      teeth: z.string().max(60).optional(), shade: opt(20), sentOn: day("Pick the date it was sent."),
      dueOn: z.union([z.literal(""), day("Pick a valid due date.")]).optional().transform((v) => v || null),
      cost: z.string().max(20).optional(), note: opt(500),
    }).parse(formObj(fd));
    await guard(s, d.patientId);
    if (d.dueOn && d.dueOn < d.sentOn) throw new UserError("The due date cannot be before the date sent.", "dueOn");
    const costPaise = d.cost ? toPaise(d.cost) : 0;
    if (!Number.isFinite(costPaise) || costPaise < 0) throw new UserError("Enter a valid cost in rupees.", "cost");
    const [r] = await db().insert(schema.labOrders).values({
      patientId: d.patientId, lab: d.lab, work: d.work, teeth: parseTeeth(d.teeth).join(", ") || null, shade: d.shade,
      sentOn: d.sentOn, dueOn: d.dueOn, costPaise, note: d.note, createdBy: s.userId,
    }).returning({ id: schema.labOrders.id });
    await audit(s, "lab.create", "patient", d.patientId, { labOrderId: r.id });
  });
}

export async function setLabStatus(fd: FormData) {
  return act("patients.clinical", async (s) => {
    const d = z.object({ id, status: z.enum(LAB_STATUS_IDS) }).parse(formObj(fd));
    const p = await ownerOf(schema.labOrders, d.id, s);
    await db().update(schema.labOrders).set({ status: d.status }).where(eq(schema.labOrders.id, d.id));
    await audit(s, "lab.status", "patient", p, { labOrderId: d.id, status: d.status });
  });
}

/** Bulk recall status, used by the recalls list. */
export async function bulkRecallStatus(fd: FormData) {
  return act("patients.edit", async (s) => {
    const status = z.enum(RECALL_STATUS_IDS).parse(fd.get("status"));
    const ids = fd.getAll("ids").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
    if (!ids.length) throw new UserError("Tick at least one recall.");
    for (const rid of ids) await ownerOf(schema.recalls, rid, s);
    await db().update(schema.recalls).set({ status }).where(inArray(schema.recalls.id, ids));
    await audit(s, "recall.bulk_status", "recall", undefined, { ids, status });
  });
}
