import { randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { isWebhookEvent, type CrmEvent } from "./events";
import { isPrivateIp, isSafeWebhookUrl, signPayload } from "./signature";

const BACKOFF_MS = [250, 1000];
const isProd = () => process.env.NODE_ENV === "production";

/**
 * Throws when a URL is not a safe webhook target: https only, no private, loopback or metadata hosts,
 * checked on the literal URL and again on every DNS answer. http://localhost is allowed outside production.
 */
export async function assertSafeTarget(url: string): Promise<void> {
  if (!isSafeWebhookUrl(url, isProd())) throw new Error("URL must be https and point to a public host.");
  const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
  if (!isProd() && (host === "localhost" || host.endsWith(".localhost"))) return;
  // ponytail: resolve-then-fetch leaves a DNS rebinding window; pin the IP with a custom agent if that ever matters.
  const answers = await lookup(host, { all: true }).catch(() => []);
  if (!answers.length) throw new Error("Could not resolve the webhook host.");
  if (answers.some((a) => isPrivateIp(a.address))) throw new Error("Webhook host resolves to a private address.");
}

export type PostResult = { status: "success" | "failed"; responseCode: number | null; error: string | null; attempts: number; id: string };

/** POST a signed `{id, event, created_at, data}` body. Retries network errors and 5xx up to 3 attempts. Never throws. */
export const API_VERSION = "2026-12-01";

export async function postSigned(url: string, secret: string | null, event: string, data: unknown, version = API_VERSION): Promise<PostResult> {
  const id = randomUUID();
  const body = JSON.stringify({ id, event, api_version: version, created_at: new Date().toISOString(), data });
  let responseCode: number | null = null, error: string | null = null, attempts = 0;
  try { await assertSafeTarget(url); } catch (e) {
    return { status: "failed", responseCode: null, error: (e as Error).message, attempts: 0, id };
  }
  while (attempts < 3) {
    if (attempts) await new Promise((r) => setTimeout(r, BACKOFF_MS[attempts - 1]));
    attempts++;
    const ts = String(Math.floor(Date.now() / 1000));
    const headers: Record<string, string> = {
      "content-type": "application/json", "user-agent": "SiriDental-Webhooks/1",
      "x-siri-event": event, "x-siri-delivery": id, "x-siri-timestamp": ts, "x-siri-version": version,
    };
    if (secret) headers["x-siri-signature"] = signPayload(secret, ts, body);
    try {
      const res = await fetch(url, { method: "POST", headers, body, redirect: "manual", signal: AbortSignal.timeout(5000) });
      responseCode = res.status;
      await res.body?.cancel().catch(() => {});
      if (res.ok) return { status: "success", responseCode, error: null, attempts, id };
      error = `Receiver answered ${res.status}`;
      if (res.status < 500) break;
    } catch (e) {
      responseCode = null;
      error = (e as Error).name === "TimeoutError" ? "Timed out after 5 seconds" : "Network error";
    }
  }
  return { status: "failed", responseCode, error, attempts, id };
}

type Endpoint = typeof schema.webhookEndpoints.$inferSelect;

async function deliver(ep: Endpoint, event: string, data: unknown): Promise<PostResult> {
  const r = await postSigned(ep.url, ep.secret, event, data, ep.version);
  await db().insert(schema.webhookDeliveries).values({
    endpointId: ep.id, direction: "out", event, payload: { id: r.id, data } as Record<string, unknown>,
    status: r.status, responseCode: r.responseCode, error: r.error, attempts: Math.max(1, r.attempts),
  });
  return r;
}

/** Send an event to every active endpoint subscribed to it (or to "*"). */
export async function dispatchWebhooks(event: CrmEvent, data: Record<string, unknown>): Promise<void> {
  if (!isWebhookEvent(event)) return;
  const eps = await db().select().from(schema.webhookEndpoints).where(eq(schema.webhookEndpoints.active, true));
  const clean = Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith("__")));
  await Promise.allSettled(eps.filter((e) => e.events.includes(event) || e.events.includes("*")).map((e) => deliver(e, event, clean)));
}

export async function sendTestWebhook(endpointId: number): Promise<PostResult> {
  const [ep] = await db().select().from(schema.webhookEndpoints).where(eq(schema.webhookEndpoints.id, endpointId));
  if (!ep) throw new Error("Endpoint not found");
  return deliver(ep, "test.ping", { message: "Test delivery from Siri Dental. If you can read this, the endpoint works." });
}

/** Record an incoming vendor webhook in the delivery log. Never throws. */
export async function logIncoming(provider: string, event: string, payload: unknown, status: "success" | "failed" | "skipped", error?: string): Promise<void> {
  try {
    await db().insert(schema.webhookDeliveries).values({
      direction: "in", provider, event: event.slice(0, 120), payload: (payload ?? null) as Record<string, unknown> | null,
      status, error: error?.slice(0, 500) ?? null,
    });
  } catch (e) { console.error("[webhooks] logIncoming", provider, e); }
}
