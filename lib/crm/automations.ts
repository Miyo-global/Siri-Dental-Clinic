import type { AutomationAction } from "@/lib/db/schema";
import type { CrmEvent } from "./events";
import { describeAction, matches, renderTemplate } from "./automation-rules";
import { LEAD_STAGES } from "./format";

export { matches, renderTemplate } from "./automation-rules";

type Data = Record<string, unknown>;
type Outcome = "success" | "skipped" | "failed";
type LogLine = { action: string; result: string; detail?: string };

const num = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null);

/** Which lead and patient an event is about. */
function subjects(event: CrmEvent, data: Data): { leadId: number | null; patientId: number | null } {
  if (event.startsWith("lead.")) return { leadId: num(data.id), patientId: num(data.patientId) };
  if (event.startsWith("patient.")) return { leadId: num(data.leadId), patientId: num(data.id) };
  return { leadId: num(data.leadId), patientId: num(data.patientId) };
}

export function runStatus(results: Outcome[]): "success" | "partial" | "failed" | "skipped" {
  if (!results.length || results.every((r) => r === "skipped")) return "skipped";
  if (results.every((r) => r === "failed")) return "failed";
  return results.includes("failed") ? "partial" : "success";
}

/**
 * Run every active automation whose trigger is this event and whose conditions match.
 * Automation side effects never emit events, and data flagged __viaAutomation is ignored, so rules cannot loop.
 */
export async function runAutomations(event: CrmEvent, data: Data): Promise<void> {
  if (data.__viaAutomation) return;
  const { and, eq, sql } = await import("drizzle-orm");
  const { db, schema } = await import("@/lib/db");
  const { automations, automationRuns, leads, patients, messages, auditLog } = schema;

  const rules = await db().select().from(automations).where(and(eq(automations.active, true), eq(automations.trigger, event)));
  if (!rules.length) return;

  const { leadId, patientId } = subjects(event, data);
  const [lead] = leadId ? await db().select().from(leads).where(eq(leads.id, leadId)) : [];
  const [patient] = patientId ? await db().select().from(patients).where(eq(patients.id, patientId)) : [];
  // Event payloads are thin; fill in name, source, service and stage from the records so conditions and templates work.
  const ctx: Data = {
    ...(patient ? { name: patient.name, source: patient.source } : {}),
    ...(lead ? { name: lead.name, source: lead.source, service: lead.service, stage: lead.stage, lostReason: lead.lostReason } : {}),
    ...Object.fromEntries(Object.entries(data).filter(([, v]) => v != null)),
  };
  const phone = lead?.phone ?? patient?.phone ?? null;
  const email = lead?.email ?? patient?.email ?? null;

  const { sendOutbound } = await import("./channels");
  const { postSigned } = await import("./webhooks");

  async function send(channel: "whatsapp" | "sms" | "email", to: string | null, body: string, subject?: string): Promise<[Outcome, string]> {
    if (!to) return ["skipped", `No ${channel === "email" ? "email" : "phone"} on record`];
    const r = await sendOutbound({ channel, to, body, subject });
    if (r.status === "sent" && (lead || patient)) {
      await db().insert(messages).values({ leadId: lead?.id ?? null, patientId: patient?.id ?? null, channel, direction: "out", body, status: "sent", externalId: r.externalId ?? null })
        .catch((e) => console.error("[automations] message log", e));
    }
    return [r.status === "sent" ? "success" : r.status, r.error ?? "Sent"];
  }

  async function run(a: AutomationAction, automationId: number): Promise<[Outcome, string]> {
    switch (a.type) {
      case "assign":
        if (!lead) return ["skipped", "Not about a lead"];
        if (!a.userId) return ["skipped", "No staff member chosen"];
        await db().update(leads).set({ assignedTo: a.userId, updatedAt: new Date() }).where(eq(leads.id, lead.id));
        return ["success", "Assigned"];
      case "set_stage":
        if (!lead) return ["skipped", "Not about a lead"];
        if (!LEAD_STAGES.some((s) => s.id === a.stage)) return ["failed", "Unknown stage"];
        await db().update(leads).set({ stage: a.stage as (typeof LEAD_STAGES)[number]["id"], updatedAt: new Date() }).where(eq(leads.id, lead.id));
        return ["success", `Stage set to ${a.stage}`];
      case "add_tag":
        if (!patient) return ["skipped", "Not about a patient"];
        await db().update(patients).set({ tags: sql`case when ${patients.tags} @> ${JSON.stringify([a.tag])}::jsonb then ${patients.tags} else ${patients.tags} || ${JSON.stringify([a.tag])}::jsonb end`, updatedAt: new Date() })
          .where(eq(patients.id, patient.id));
        return ["success", `Tagged ${a.tag}`];
      case "send_whatsapp": return send("whatsapp", phone, renderTemplate(a.template, ctx));
      case "send_sms": return send("sms", phone, renderTemplate(a.body, ctx));
      case "send_email": return send("email", email, renderTemplate(a.body, ctx), renderTemplate(a.subject, ctx));
      case "notify_staff":
        await db().insert(auditLog).values({
          userEmail: "automation", action: "automation.notify", entity: "automation", entityId: String(automationId),
          detail: { message: renderTemplate(a.message, ctx), event, leadId: lead?.id ?? null, patientId: patient?.id ?? null },
        });
        return ["success", "Staff notified"];
      case "book_appointment": {
        if (!lead && !patient) return ["skipped", "Not about a lead or patient"];
        const { waitlist } = schema;
        const open = await db().select({ id: waitlist.id }).from(waitlist)
          .where(and(eq(waitlist.status, "waiting"), lead ? eq(waitlist.leadId, lead.id) : eq(waitlist.patientId, patient!.id))).limit(1);
        if (open.length) return ["skipped", "Already on the waitlist"];
        await db().insert(waitlist).values({
          leadId: lead?.id ?? null, patientId: patient?.id ?? lead?.patientId ?? null, name: (lead ?? patient)!.name, phone,
          branchId: lead?.branchId ?? patient?.branchId ?? null, note: `Added by automation ${automationId}${lead?.service ? `: ${lead.service}` : ""}`,
        });
        return ["success", "Added to the booking waitlist"];
      }
      case "webhook": {
        const r = await postSigned(a.url, process.env.AUTOMATION_WEBHOOK_SECRET || null, event, { ...data, __viaAutomation: undefined });
        return [r.status === "success" ? "success" : "failed", r.error ?? `Delivered (${r.responseCode})`];
      }
    }
  }

  for (const rule of rules) {
    if (!matches(rule.conditions, ctx)) continue;
    const log: LogLine[] = [];
    const results: Outcome[] = [];
    for (const a of rule.actions) {
      let out: [Outcome, string];
      try { out = await run(a, rule.id); } catch (e) {
        console.error("[automations] action", rule.id, a.type, e);
        out = ["failed", "Action failed"];
      }
      results.push(out[0]);
      log.push({ action: describeAction(a, ctx).slice(0, 300), result: out[0], detail: out[1].slice(0, 300) });
    }
    try {
      await db().insert(automationRuns).values({ automationId: rule.id, event, entityId: String(lead?.id ?? patient?.id ?? data.id ?? ""), status: runStatus(results), log });
      await db().update(automations).set({ runCount: sql`${automations.runCount} + 1` }).where(eq(automations.id, rule.id));
    } catch (e) { console.error("[automations] run log", rule.id, e); }
    if (event !== "automation.run_finished") {
      // Flagged so automations never trigger on their own runs; webhooks still receive it.
      const { emit } = await import("./events");
      await emit("automation.run_finished", { automationId: rule.id, automation: rule.name, event, status: runStatus(results), __viaAutomation: true });
    }
  }
}
