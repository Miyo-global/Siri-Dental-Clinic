"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { WEBHOOK_EVENTS } from "@/lib/crm/events";
import { CATCH_KEY, CONNECTORS, TOGGLES_KEY } from "@/lib/crm/connectors";
import { assertSafeTarget, postSigned, sendTestWebhook } from "@/lib/crm/webhooks";

const { webhookEndpoints } = schema;
const newSecret = () => `whsec_${randomBytes(32).toString("hex")}`;
const idSchema = z.coerce.number().int().positive();

function parseEndpoint(fd: FormData) {
  const d = z.object({
    name: z.string().trim().min(1, "Give the endpoint a name.").max(80, "Name is too long."),
    url: z.string().trim().url("Enter a full https URL.").max(500, "URL is too long."),
    active: z.enum(["0", "1"]).default("1"),
  }).parse(formObj(fd));
  const events = z.array(z.enum(["*", ...WEBHOOK_EVENTS], "Unknown event.")).min(1, "Pick at least one event.").parse(fd.getAll("events"));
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

/** Send a logged outgoing delivery again, with the same event and data, to the same endpoint. */
export async function replayDelivery(fd: FormData) {
  return act("webhooks.manage", async (s) => {
    const id = idSchema.parse(fd.get("id"));
    const { webhookDeliveries: dl } = schema;
    const [d] = await db().select().from(dl).where(eq(dl.id, id));
    if (!d || d.direction !== "out" || !d.endpointId) throw new UserError("Only outgoing deliveries to an existing endpoint can be replayed.");
    const [ep] = await db().select().from(webhookEndpoints).where(eq(webhookEndpoints.id, d.endpointId));
    if (!ep) throw new UserError("That endpoint was deleted.");
    const data = (d.payload as { data?: unknown } | null)?.data ?? {};
    const r = await postSigned(ep.url, ep.secret, d.event, data, ep.version);
    await db().insert(dl).values({ endpointId: ep.id, direction: "out", event: d.event, payload: { id: r.id, data, replayOf: d.id } as Record<string, unknown>,
      status: r.status, responseCode: r.responseCode, error: r.error, attempts: Math.max(1, r.attempts) });
    await audit(s, "webhook.replay", "webhook", ep.id, { deliveryId: d.id, status: r.status });
    if (r.status !== "success") throw new UserError(`Replay failed: ${r.error ?? "no response"}.`);
  });
}

/** Makes or replaces this clinic's Zapier and Make catch hook token. The old URL stops working at once. */
export async function rotateCatchHook() {
  return act("webhooks.manage", async (s) => {
    const value = randomBytes(24).toString("base64url");
    await db().insert(schema.settings).values({ key: CATCH_KEY, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
    await audit(s, "webhook.catch_rotate", "webhook", "catch");
  });
}

export async function setConnectorEnabled(fd: FormData) {
  return act("connectors.manage", async (s) => {
    const d = z.object({ id: z.enum(CONNECTORS.map((c) => c.id) as [string, ...string[]]), on: z.enum(["0", "1"]) }).parse(formObj(fd));
    const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, TOGGLES_KEY));
    const value = { ...((row?.value as Record<string, boolean>) ?? {}), [d.id]: d.on === "1" };
    await db().insert(schema.settings).values({ key: TOGGLES_KEY, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
    await audit(s, d.on === "1" ? "connector.enable" : "connector.disable", "connector", d.id);
  });
}
