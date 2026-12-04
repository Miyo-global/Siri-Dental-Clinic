"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { EVENTS } from "@/lib/crm/events";
import { assertSafeTarget, sendTestWebhook } from "@/lib/crm/webhooks";

const { webhookEndpoints } = schema;
const newSecret = () => `whsec_${randomBytes(32).toString("hex")}`;
const idSchema = z.coerce.number().int().positive();

function parseEndpoint(fd: FormData) {
  const d = z.object({
    name: z.string().trim().min(1, "Give the endpoint a name.").max(80, "Name is too long."),
    url: z.string().trim().url("Enter a full https URL.").max(500, "URL is too long."),
    active: z.enum(["0", "1"]).default("1"),
  }).parse(formObj(fd));
  const events = z.array(z.enum(["*", ...EVENTS], "Unknown event.")).min(1, "Pick at least one event.").parse(fd.getAll("events"));
  return { ...d, events: events.includes("*") ? ["*"] : [...new Set(events)], active: d.active === "1" };
}

async function checkUrl(url: string) {
  try { await assertSafeTarget(url); } catch (e) { throw new UserError((e as Error).message); }
}

export async function createEndpoint(fd: FormData) {
  return act<{ secret: string }>("webhooks.manage", async (s) => {
    const d = parseEndpoint(fd);
    await checkUrl(d.url);
    const secret = newSecret();
    const [row] = await db().insert(webhookEndpoints).values({ ...d, secret }).returning({ id: webhookEndpoints.id });
    await audit(s, "webhook.create", "webhook", row.id, { url: d.url, events: d.events });
    return { secret };
  });
}

export async function updateEndpoint(fd: FormData) {
  return act("webhooks.manage", async (s) => {
    const id = idSchema.parse(fd.get("id"));
    const d = parseEndpoint(fd);
    await checkUrl(d.url);
    await db().update(webhookEndpoints).set(d).where(eq(webhookEndpoints.id, id));
    await audit(s, "webhook.update", "webhook", id, { url: d.url, events: d.events, active: d.active });
  });
}

export async function rotateEndpointSecret(fd: FormData) {
  return act<{ secret: string }>("webhooks.manage", async (s) => {
    const id = idSchema.parse(fd.get("id"));
    const secret = newSecret();
    const r = await db().update(webhookEndpoints).set({ secret }).where(eq(webhookEndpoints.id, id)).returning({ id: webhookEndpoints.id });
    if (!r.length) throw new UserError("That endpoint no longer exists.");
    await audit(s, "webhook.rotate_secret", "webhook", id);
    return { secret };
  });
}

export async function deleteEndpoint(fd: FormData) {
  return act("webhooks.manage", async (s) => {
    const id = idSchema.parse(fd.get("id"));
    await db().delete(webhookEndpoints).where(eq(webhookEndpoints.id, id));
    await audit(s, "webhook.delete", "webhook", id);
  });
}

export async function testEndpoint(fd: FormData) {
  return act("webhooks.manage", async (s) => {
    const id = idSchema.parse(fd.get("id"));
    const r = await sendTestWebhook(id).catch((e: Error) => { throw new UserError(e.message); });
    await audit(s, "webhook.test", "webhook", id, { status: r.status, responseCode: r.responseCode });
    if (r.status !== "success") throw new UserError(`Test failed: ${r.error ?? "no response"}.`);
  });
}
