"use server";

import { and, eq, isNull, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { sendOutbound, type Channel } from "@/lib/crm/channels";
import { LEAD_STAGES, SOURCE_IDS } from "@/lib/crm/format";
import type { Consent } from "@/lib/db/schema";
import { consented, fillTemplate as fill } from "@/lib/crm/consent";

const { templates, campaigns, leads, patients, messages } = schema;
const CH = ["whatsapp", "sms", "email"] as const;
const id = z.coerce.number().int().positive();
const optId = z.union([z.literal(""), z.coerce.number().int().positive()]).optional().transform((v) => (v ? v : undefined));

export async function saveTemplate(fd: FormData) {
  return act("campaigns.manage", async (s) => {
    const d = z.object({
      id: z.union([z.literal(""), id]).optional(),
      name: z.string().trim().min(1, "Name the template.").max(80),
      channel: z.enum(CH),
      subject: z.string().trim().max(150).optional().transform((v) => v || null),
      body: z.string().trim().min(1, "Write the message.").max(1000),
    }).parse(formObj(fd));
    const v = { name: d.name, channel: d.channel, subject: d.subject, body: d.body, active: fd.get("active") !== "off" };
    if (d.id) await db().update(templates).set(v).where(eq(templates.id, d.id));
    else await db().insert(templates).values(v);
    await audit(s, d.id ? "template.update" : "template.create", "template", d.id || undefined, { name: d.name });
  });
}

export async function createCampaign(fd: FormData) {
  return act("campaigns.manage", async (s) => {
    const d = z.object({
      name: z.string().trim().min(1, "Name the campaign.").max(100),
      templateId: id,
      kind: z.enum(["leads", "patients"]),
      stage: z.union([z.literal(""), z.enum(LEAD_STAGES.map((x) => x.id) as [string, ...string[]])]).optional(),
      source: z.union([z.literal(""), z.enum(SOURCE_IDS)]).optional(),
      branchId: optId,
    }).parse(formObj(fd));
    const [t] = await db().select().from(templates).where(eq(templates.id, d.templateId));
    if (!t) throw new UserError("Pick a template.");
    const audience = { kind: d.kind, ...(d.stage && d.kind === "leads" ? { stage: d.stage } : {}), ...(d.source ? { source: d.source } : {}), ...(d.branchId ? { branchId: d.branchId } : {}) };
    const [row] = await db().insert(campaigns).values({ name: d.name, channel: t.channel, templateId: t.id, audience, createdBy: s.userId }).returning({ id: campaigns.id });
    await audit(s, "campaign.create", "campaign", row.id, { audience });
  });
}

export async function sendCampaign(fd: FormData) {
  return act("campaigns.manage", async (s) => {
    const cid = id.parse(fd.get("id"));
    const [c] = await db().select().from(campaigns).where(eq(campaigns.id, cid));
    if (!c) throw new UserError("That campaign no longer exists.");
    if (c.status !== "draft") throw new UserError("This campaign was already sent.");
    const [t] = c.templateId ? await db().select().from(templates).where(eq(templates.id, c.templateId)) : [];
    if (!t) throw new UserError("The template was deleted. Create the campaign again.");
    // Claim the campaign first so a double click cannot send twice.
    const [claimed] = await db().update(campaigns).set({ status: "sending" }).where(and(eq(campaigns.id, cid), eq(campaigns.status, "draft"))).returning({ id: campaigns.id });
    if (!claimed) throw new UserError("This campaign is already being sent.");
    const a = c.audience;
    type R = { id: number; name: string; phone: string | null; email: string | null; consent: Consent; wa: boolean };
    let people: R[];
    // ponytail: 1000 recipient cap per send, sequential; move to a queue if lists grow past that.
    if (a.kind === "leads") {
      const w: (SQL | undefined)[] = [a.stage ? eq(leads.stage, a.stage as never) : undefined, a.source ? eq(leads.source, a.source as never) : undefined, a.branchId ? eq(leads.branchId, a.branchId) : undefined];
      people = (await db().select({ id: leads.id, name: leads.name, phone: leads.phone, email: leads.email, consent: leads.consent }).from(leads).where(and(...w)).limit(1000)).map((r) => ({ ...r, wa: false }));
    } else {
      const w: (SQL | undefined)[] = [isNull(patients.mergedInto), eq(patients.status, "active"), a.source ? eq(patients.source, a.source as never) : undefined, a.branchId ? eq(patients.branchId, a.branchId) : undefined];
      people = (await db().select({ id: patients.id, name: patients.name, phone: patients.phone, email: patients.email, consent: patients.consent, wa: patients.whatsappConsent }).from(patients).where(and(...w)).limit(1000));
    }
    let sent = 0, skipped = 0;
    for (const p of people) {
      const to = c.channel === "email" ? p.email : p.phone;
      if (!to || !consented(p.consent, c.channel, p.wa)) { skipped++; continue; }
      const body = fill(t.body, p.name);
      const r = await sendOutbound({ channel: c.channel as Channel, to, body, subject: t.subject ?? undefined });
      await db().insert(messages).values({
        ...(a.kind === "leads" ? { leadId: p.id } : { patientId: p.id }), channel: c.channel, direction: "out", body,
        status: r.status, externalId: r.externalId, authorUserId: s.userId, meta: { campaignId: cid, ...(r.error ? { error: r.error } : {}) },
      });
      sent++;
    }
    await db().update(campaigns).set({ status: "sent", sentCount: sent, skippedCount: skipped, sentAt: new Date() }).where(eq(campaigns.id, cid));
    await audit(s, "campaign.send", "campaign", cid, { sent, skipped });
  });
}
