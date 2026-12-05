"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/permissions";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { EVENTS } from "@/lib/crm/events";
import { LEAD_STAGES } from "@/lib/crm/format";
import { assertSafeTarget } from "@/lib/crm/webhooks";

const { automations, user } = schema;
const text = (max: number, msg: string) => z.string().trim().min(1, msg).max(max, "That text is too long.");

const conditionSchema = z.object({
  field: z.string().trim().regex(/^[A-Za-z][\w.]{0,60}$/, "Pick a field for every condition."),
  op: z.enum(["eq", "neq", "contains", "in", "gte"]),
  value: z.string().trim().max(500),
});

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("assign"), userId: text(100, "Choose who to assign the lead to.") }),
  z.object({ type: z.literal("set_stage"), stage: z.enum(LEAD_STAGES.map((s) => s.id) as [string, ...string[]], "Choose a stage.") }),
  z.object({ type: z.literal("add_tag"), tag: text(40, "Enter a tag.") }),
  z.object({ type: z.literal("send_whatsapp"), template: text(1000, "Write the WhatsApp message.") }),
  z.object({ type: z.literal("send_email"), subject: text(200, "Write an email subject."), body: text(5000, "Write the email text.") }),
  z.object({ type: z.literal("send_sms"), body: text(480, "Write the SMS text.") }),
  z.object({ type: z.literal("notify_staff"), message: text(500, "Write the note for staff.") }),
  z.object({ type: z.literal("webhook"), url: z.string().trim().url("Enter a full https URL.").max(500) }),
  z.object({ type: z.literal("book_appointment") }),
]);

const json = <T extends z.ZodType>(s: T) => z.string().transform((v, ctx) => {
  try { return JSON.parse(v) as unknown; } catch { ctx.addIssue({ code: "custom", message: "Could not read the rule." }); return z.NEVER; }
}).pipe(s);

const ruleSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: text(120, "Give the automation a name."),
  trigger: z.enum(EVENTS, "Choose when it runs."),
  active: z.enum(["0", "1"]).default("1"),
  conditions: json(z.array(conditionSchema).max(10, "Use at most 10 conditions.")),
  actions: json(z.array(actionSchema).min(1, "Add at least one action.").max(10, "Use at most 10 actions.")),
});

export async function saveAutomation(fd: FormData) {
  return act<{ id: number }>("automations.manage", async (s) => {
    const d = ruleSchema.parse(formObj(fd));
    const staffIds = d.actions.flatMap((a) => (a.type === "assign" ? [a.userId] : []));
    if (staffIds.length) {
      const found = await db().select({ id: user.id }).from(user).where(and(inArray(user.id, staffIds), eq(user.active, true)));
      if (found.length !== new Set(staffIds).size) throw new UserError("Choose an active staff member to assign to.");
    }
    for (const a of d.actions) if (a.type === "webhook") {
      // A webhook step sends the event's patient details outside the clinic; only roles that may see them can add one.
      if (!can(s.role, "webhooks.manage") && !can(s.role, "patients.all")) throw new UserError("Only the owner or a manager can add a webhook step.");
      try { await assertSafeTarget(a.url); } catch (e) { throw new UserError((e as Error).message); }
    }
    const values = { name: d.name, trigger: d.trigger, conditions: d.conditions, actions: d.actions, active: d.active === "1", updatedAt: new Date() };
    let id = d.id;
    if (id) {
      const r = await db().update(automations).set(values).where(eq(automations.id, id)).returning({ id: automations.id });
      if (!r.length) throw new UserError("That automation no longer exists.");
      await audit(s, "automation.update", "automation", id, { trigger: d.trigger });
    } else {
      const [row] = await db().insert(automations).values({ ...values, createdBy: s.userId }).returning({ id: automations.id });
      id = row.id;
      await audit(s, "automation.create", "automation", id, { trigger: d.trigger });
    }
    return { id };
  });
}

/**
 * Event data built from the newest QA-TEST record for a trigger, so a test run uses real-looking data
 * without touching a real patient. Read only: nothing is sent or changed.
 */
export async function qaSample(trigger: string) {
  return act("automations.manage", async () => {
    const { leads, patients, invoices } = schema;
    const { desc, ilike } = await import("drizzle-orm");
    if (trigger.startsWith("lead.")) {
      const [l] = await db().select().from(leads).where(ilike(leads.name, "QA-TEST%")).orderBy(desc(leads.id)).limit(1);
      if (!l) throw new UserError("No QA-TEST lead yet.");
      const hours = Math.round((Date.now() - l.createdAt.getTime()) / 36e5);
      return { data: { id: l.id, name: l.name, phone: l.phone, source: l.source, service: l.service, stage: l.stage, utm: l.utm, hoursWaiting: hours, consent: l.consent } };
    }
    if (trigger.startsWith("invoice.") || trigger === "payment.failed") {
      const [r] = await db().select({ i: invoices, name: patients.name }).from(invoices).innerJoin(patients, eq(patients.id, invoices.patientId))
        .where(ilike(patients.name, "QA-TEST%")).orderBy(desc(invoices.id)).limit(1);
      if (!r) throw new UserError("No QA-TEST invoice yet.");
      return { data: { id: r.i.id, number: r.i.number, patientId: r.i.patientId, name: r.name, totalPaise: r.i.totalPaise, balancePaise: r.i.totalPaise - r.i.paidPaise } };
    }
    const [p] = await db().select().from(patients).where(ilike(patients.name, "QA-TEST%")).orderBy(desc(patients.id)).limit(1);
    if (!p) throw new UserError("No QA-TEST patient yet.");
    return { data: { id: p.id, patientId: p.id, name: p.name, source: p.source, consent: p.consent, kind: "patient" } };
  });
}

export async function setAutomationActive(fd: FormData) {
  return act("automations.manage", async (s) => {
    const d = z.object({ id: z.coerce.number().int().positive(), active: z.enum(["0", "1"]) }).parse(formObj(fd));
    await db().update(automations).set({ active: d.active === "1", updatedAt: new Date() }).where(eq(automations.id, d.id));
    await audit(s, d.active === "1" ? "automation.enable" : "automation.disable", "automation", d.id);
  });
}

export async function deleteAutomation(fd: FormData) {
  return act("automations.manage", async (s) => {
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    await db().delete(automations).where(eq(automations.id, id));
    await audit(s, "automation.delete", "automation", id);
  });
}
