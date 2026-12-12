"use server";

import { after } from "next/server";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { emit } from "@/lib/crm/events";
import { intakeLead, leadInputSchema } from "@/lib/crm/leads";
import { LEAD_STAGES, toPaise } from "@/lib/crm/format";
import { can } from "@/lib/permissions";

const { leads, patients, messages, user } = schema;
const STAGE_IDS = LEAD_STAGES.map((s) => s.id) as [string, ...string[]];
const id = z.coerce.number().int().positive();

async function leadWorker(userId: string) {
  const [u] = await db().select({ id: user.id, role: user.role, active: user.active }).from(user).where(eq(user.id, userId));
  if (!u || !u.active || !can(u.role, "leads.edit")) throw new UserError("Pick a staff member who works on leads.");
  return u.id;
}

async function getLead(leadId: number) {
  const [l] = await db().select().from(leads).where(eq(leads.id, leadId));
  if (!l) throw new UserError("This lead no longer exists.");
  return l;
}

export async function createLead(fd: FormData) {
  return act<{ leadId: number; created: boolean }>("leads.edit", async (s) => {
    const assign = String(fd.get("assignedTo") || "");
    const assignTo = assign ? await leadWorker(assign) : null;
    const r = await intakeLead(leadInputSchema.parse(formObj(fd)), { actor: s });
    if (r.created && assignTo) await db().update(leads).set({ assignedTo: assignTo }).where(eq(leads.id, r.leadId));
    return r;
  });
}

export async function updateLead(fd: FormData) {
  return act("leads.edit", async (s) => {
    const o = formObj(fd);
    const leadId = id.parse(o.id);
    const d = leadInputSchema.parse(o);
    const value = toPaise(String(o.value ?? ""));
    if (Number.isNaN(value) || value < 0) throw new UserError("Enter the value in rupees, for example 25000.");
    await getLead(leadId);
    await db().update(leads).set({ name: d.name, phone: d.phone, email: d.email, source: d.source, service: d.service, valuePaise: value, updatedAt: new Date() }).where(eq(leads.id, leadId));
    await audit(s, "lead.update", "lead", leadId, { source: d.source, valuePaise: value });
    after(() => emit("lead.updated", { id: leadId, name: d.name, phone: d.phone, email: d.email, source: d.source }));
  });
}

export async function setStage(fd: FormData) {
  return act("leads.edit", async (s) => {
    const d = z.object({ id, stage: z.enum(STAGE_IDS), lostReason: z.string().trim().max(300).optional() }).parse(formObj(fd));
    const l = await getLead(d.id);
    if (d.stage === "lost" && !d.lostReason && !l.lostReason) throw new UserError("Add a reason when marking a lead as lost. Open the lead to add one.");
    if (l.stage === d.stage && !(d.stage === "lost" && d.lostReason)) return;
    await db().update(leads).set({
      stage: d.stage as "new", updatedAt: new Date(),
      ...(l.stage === "new" && d.stage !== "new" && !l.firstResponseAt ? { firstResponseAt: new Date() } : {}),
      lostReason: d.stage === "lost" ? d.lostReason || l.lostReason : null,
    }).where(eq(leads.id, d.id));
    await audit(s, "lead.stage", "lead", d.id, { from: l.stage, to: d.stage, lostReason: d.lostReason });
    if (l.stage !== d.stage) after(() => emit("lead.stage_changed", { id: d.id, name: l.name, from: l.stage, to: d.stage }));
  });
}

/** Branch, campaign, next follow-up and consent flags from the lead detail page. */
export async function updateLeadPlan(fd: FormData) {
  return act("leads.edit", async (s) => {
    const o = formObj(fd);
    const d = z.object({
      id, branchId: z.coerce.number().int().nonnegative().optional(), campaign: z.string().trim().max(120).optional(),
      nextFollowUp: z.string().trim().max(30).optional(),
    }).parse(o);
    const l = await getLead(d.id);
    // datetime-local is entered in IST.
    const next = d.nextFollowUp ? new Date(`${d.nextFollowUp}:00+05:30`) : null;
    if (next && Number.isNaN(next.getTime())) throw new UserError("Pick a valid follow-up date and time.");
    const consent = { whatsapp: fd.has("cWhatsapp"), sms: fd.has("cSms"), email: fd.has("cEmail"), marketing: fd.has("cMarketing") };
    const changed = (["whatsapp", "sms", "email", "marketing"] as const).some((k) => !!l.consent?.[k] !== consent[k]);
    await db().update(leads).set({
      branchId: d.branchId || null, campaign: d.campaign || null, nextFollowUpAt: next,
      consent: changed ? { ...consent, updatedAt: new Date().toISOString(), by: s.email } : l.consent, updatedAt: new Date(),
    }).where(eq(leads.id, d.id));
    await audit(s, "lead.plan", "lead", d.id, { branchId: d.branchId || null, campaign: d.campaign || null, nextFollowUp: next?.toISOString() ?? null, consentChanged: changed });
    if (changed) after(() => emit("consent.updated", { kind: "lead", id: d.id, leadId: d.id, name: l.name, consent }));
  });
}

export async function assignLead(fd: FormData) {
  return act("leads.edit", async (s) => {
    const d = z.object({ id, userId: z.string().max(100).optional() }).parse(formObj(fd));
    await getLead(d.id);
    const to = d.userId ? await leadWorker(d.userId) : null;
    await db().update(leads).set({ assignedTo: to, updatedAt: new Date() }).where(eq(leads.id, d.id));
    await audit(s, "lead.assign", "lead", d.id, { to });
    after(() => emit("lead.updated", { id: d.id, assignedTo: to }));
  });
}

export async function addLeadNote(fd: FormData) {
  return act("leads.edit", async (s) => {
    const d = z.object({ id, body: z.string().trim().min(1, "Write a note first.").max(4000) }).parse(formObj(fd));
    await getLead(d.id);
    await db().insert(messages).values({ leadId: d.id, channel: "note", direction: "out", body: d.body, status: "logged", authorUserId: s.userId });
    await db().update(leads).set({ lastContactAt: new Date(), firstResponseAt: sql`coalesce(${leads.firstResponseAt}, now())`, updatedAt: new Date() }).where(eq(leads.id, d.id));
    await audit(s, "lead.note", "lead", d.id);
  });
}

const pgCode = (e: unknown) => (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;

export async function convertLead(fd: FormData) {
  return act<{ patientId: number }>("leads.edit", async (s) => {
    const leadId = id.parse(fd.get("id"));
    const l = await getLead(leadId);
    let patientId = l.patientId;
    let createdPatient = false;
    if (!patientId && l.phone) {
      const [p] = await db().select({ id: patients.id }).from(patients).where(eq(patients.phone, l.phone)).limit(1);
      patientId = p?.id ?? null;
    }
    if (!patientId) {
      for (let attempt = 0; attempt < 2 && !patientId; attempt++) {
        const [{ next }] = await db().select({ next: sql<number>`coalesce(max(${patients.id}), 0)::int + 1 + ${attempt}` }).from(patients);
        try {
          const [p] = await db().insert(patients).values({
            code: `SD-${String(next).padStart(5, "0")}`, name: l.name, phone: l.phone, email: l.email, source: l.source, createdBy: s.userId,
          }).returning({ id: patients.id });
          patientId = p.id;
          createdPatient = true;
        } catch (e) {
          if (pgCode(e) !== "23505" || attempt === 1) throw e;
        }
      }
    }
    if (!patientId) throw new UserError("Could not create the patient. Please try again.");
    await db().update(leads).set({ stage: "won", patientId, lostReason: null, updatedAt: new Date() }).where(eq(leads.id, leadId));
    await audit(s, "lead.convert", "lead", leadId, { patientId, createdPatient });
    if (createdPatient) await audit(s, "patient.create", "patient", patientId, { fromLead: leadId });
    const pid = patientId;
    after(async () => {
      if (createdPatient) await emit("patient.created", { id: pid, name: l.name, phone: l.phone, email: l.email, source: l.source, leadId });
      if (l.stage !== "won") await emit("lead.stage_changed", { id: leadId, name: l.name, from: l.stage, to: "won" });
    });
    return { patientId: pid };
  });
}

/** Table bulk actions: move many leads to a stage, or assign them to one person. */
export async function bulkLeads(fd: FormData) {
  return act("leads.edit", async (s) => {
    const ids = [...new Set(fd.getAll("ids").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 500);
    if (!ids.length) throw new UserError("Tick at least one lead.");
    const op = z.enum(["stage", "assign"]).parse(fd.get("op"));
    if (op === "stage") {
      const stage = z.enum(STAGE_IDS).parse(fd.get("stage"));
      if (stage === "lost") throw new UserError("Mark leads lost one at a time so each gets a reason.");
      await db().update(leads).set({ stage: stage as "new", updatedAt: new Date() }).where(inArray(leads.id, ids));
      await audit(s, "lead.bulk_stage", "lead", undefined, { ids, stage });
      after(async () => { for (const lid of ids) await emit("lead.stage_changed", { id: lid, to: stage }); });
    } else {
      const raw = String(fd.get("userId") ?? "");
      const to = raw ? await leadWorker(raw) : null;
      await db().update(leads).set({ assignedTo: to, updatedAt: new Date() }).where(inArray(leads.id, ids));
      await audit(s, "lead.bulk_assign", "lead", undefined, { ids, to });
    }
  });
}

/**
 * Merge a duplicate into the lead you keep: messages, tasks and visits move over, missing contact details are filled in,
 * touches add up. The duplicate stays, marked lost with "Duplicate", so nothing is deleted.
 */
export async function mergeLeads(fd: FormData) {
  return act("leads.edit", async (s) => {
    const d = z.object({ id, intoId: z.coerce.number({ message: "Enter the number of the lead to keep." }).int().positive("Enter the number of the lead to keep.") }).parse(formObj(fd));
    if (d.id === d.intoId) throw new UserError("Pick a different lead to keep.", "intoId");
    const [dup, keep] = [await getLead(d.id), await getLead(d.intoId).catch(() => { throw new UserError("No lead has that number.", "intoId"); })];
    await db().update(messages).set({ leadId: keep.id }).where(eq(messages.leadId, dup.id));
    await db().update(schema.tasks).set({ leadId: keep.id }).where(eq(schema.tasks.leadId, dup.id));
    await db().update(schema.appointments).set({ leadId: keep.id }).where(eq(schema.appointments.leadId, dup.id));
    await db().update(leads).set({
      phone: keep.phone ?? dup.phone, email: keep.email ?? dup.email, patientId: keep.patientId ?? dup.patientId,
      touches: keep.touches + dup.touches, valuePaise: Math.max(keep.valuePaise, dup.valuePaise), updatedAt: new Date(),
    }).where(eq(leads.id, keep.id));
    await db().update(leads).set({ stage: "lost", lostReason: `Duplicate of lead ${keep.id}`, updatedAt: new Date() }).where(eq(leads.id, dup.id));
    await audit(s, "lead.merge", "lead", keep.id, { merged: dup.id });
    return { id: keep.id };
  });
}

/** Drag and drop on the pipeline. Same rules as the stage menu. */
export async function dragStage(leadId: number, stage: string) {
  const fd = new FormData();
  fd.set("id", String(leadId)); fd.set("stage", stage);
  return setStage(fd);
}
