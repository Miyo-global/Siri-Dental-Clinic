"use server";

import { after } from "next/server";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { emit } from "@/lib/crm/events";
import { sendOutbound } from "@/lib/crm/channels";

const { leads, patients, messages } = schema;
const target = z.object({ kind: z.enum(["lead", "patient"]), id: z.coerce.number().int().positive() });

/** Messages that belong to a thread. A patient thread also shows the messages of leads converted into that patient. */
function threadWhere(kind: "lead" | "patient", tid: number) {
  if (kind === "lead") return eq(messages.leadId, tid);
  return or(eq(messages.patientId, tid), inArray(messages.leadId, db().select({ id: leads.id }).from(leads).where(eq(leads.patientId, tid))));
}

export async function markRead(kind: "lead" | "patient", tid: number) {
  return act("inbox.use", async () => {
    const t = target.parse({ kind, id: tid });
    await db().update(messages).set({ readAt: new Date() }).where(and(threadWhere(t.kind, t.id), eq(messages.direction, "in"), isNull(messages.readAt)));
  });
}

export async function sendReply(fd: FormData) {
  return act<{ status: "sent" | "skipped" | "failed" | "logged"; error?: string }>("inbox.use", async (s) => {
    const o = formObj(fd);
    const t = target.parse(o);
    const d = z.object({ channel: z.enum(["whatsapp", "sms", "email", "note"]), body: z.string().trim().min(1, "Write a message first.").max(4000), subject: z.string().trim().max(200).optional() }).parse(o);
    const [who] = t.kind === "lead"
      ? await db().select({ name: leads.name, phone: leads.phone, email: leads.email }).from(leads).where(eq(leads.id, t.id))
      : await db().select({ name: patients.name, phone: patients.phone, email: patients.email }).from(patients).where(eq(patients.id, t.id));
    if (!who) throw new UserError("This conversation no longer exists.");

    let status: "sent" | "skipped" | "failed" | "logged" = "logged";
    let externalId: string | undefined;
    let error: string | undefined;
    if (d.channel !== "note") {
      const to = d.channel === "email" ? who.email : who.phone;
      if (!to) throw new UserError(d.channel === "email" ? "This contact has no email address." : "This contact has no phone number.");
      const r = await sendOutbound({ channel: d.channel, to, body: d.body, subject: d.subject || (d.channel === "email" ? "Message from Siri Dental" : undefined) });
      status = r.status;
      externalId = r.externalId;
      error = r.error;
    }
    const [m] = await db().insert(messages).values({
      leadId: t.kind === "lead" ? t.id : null, patientId: t.kind === "patient" ? t.id : null,
      channel: d.channel, direction: "out", body: d.body, status, externalId: externalId ?? null, authorUserId: s.userId,
    }).returning({ id: messages.id });
    if (t.kind === "lead") await db().update(leads).set({ lastContactAt: new Date(), firstResponseAt: sql`coalesce(${leads.firstResponseAt}, now())`, updatedAt: new Date() }).where(eq(leads.id, t.id));
    await audit(s, "message.send", "message", m.id, { [t.kind]: t.id, channel: d.channel, status });
    if (status === "sent") after(() => emit("message.sent", { id: m.id, [`${t.kind}Id`]: t.id, channel: d.channel, to: d.channel === "email" ? who.email : who.phone, body: d.body }));
    return { status, error };
  });
}

