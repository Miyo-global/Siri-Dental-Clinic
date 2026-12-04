import { createHmac, timingSafeEqual } from "node:crypto";

const hmacHex = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

/** Constant-time compare of two hex strings. False for different lengths or non-hex input. */
function sameHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** Our outgoing scheme: "sha256=<hex HMAC-SHA256 of `${timestamp}.${rawBody}`>". Timestamp is unix seconds. */
export function signPayload(secret: string, timestamp: string | number, rawBody: string): string {
  return `sha256=${hmacHex(secret, `${timestamp}.${rawBody}`)}`;
}

function fresh(timestamp: string, toleranceSec: number, now: number): boolean {
  if (!/^\d{1,12}$/.test(timestamp)) return false;
  return Math.abs(Math.floor(now / 1000) - Number(timestamp)) <= toleranceSec;
}

export function verifySignature(
  secret: string, timestamp: string, rawBody: string, header: string | null,
  toleranceSec = 300, now = Date.now(),
): boolean {
  if (!secret || !header || !header.startsWith("sha256=") || !fresh(timestamp, toleranceSec, now)) return false;
  return sameHex(header.slice(7), hmacHex(secret, `${timestamp}.${rawBody}`));
}

/** Meta (WhatsApp Cloud API, lead ads): X-Hub-Signature-256: sha256=<hex HMAC of raw body with the app secret>. */
export function verifyMetaSignature(appSecret: string, rawBody: string, header: string | null): boolean {
  if (!appSecret || !header?.startsWith("sha256=")) return false;
  return sameHex(header.slice(7), hmacHex(appSecret, rawBody));
}

/** Razorpay: X-Razorpay-Signature is the bare hex HMAC of the raw body with the webhook secret. */
export function verifyRazorpaySignature(secret: string, rawBody: string, header: string | null): boolean {
  if (!secret || !header) return false;
  return sameHex(header.trim(), hmacHex(secret, rawBody));
}

/** ElevenLabs: ElevenLabs-Signature: t=<unix>,v0=<hex HMAC of "t.body">. */
export function verifyElevenLabsSignature(secret: string, rawBody: string, header: string | null, toleranceSec = 1800, now = Date.now()): boolean {
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const t = parts.t, v0 = parts.v0;
  if (!t || !v0 || !fresh(t, toleranceSec, now)) return false;
  return sameHex(v0, hmacHex(secret, `${t}.${rawBody}`));
}

/* ------------------------------------------------------------ SSRF guard */

/** True for loopback, private, link-local, CGNAT, unspecified and unique-local addresses (v4, v6, v4-mapped v6). */
export function isPrivateIp(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIp(mapped[1]!);
  if (v.startsWith("::ffff:")) return true; // hex-form v4-mapped (URL parser output); block rather than decode
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (v.includes(":")) return v === "::" || v === "::1" || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
  return false;
}

/**
 * Static URL check for webhook targets: https only and no private or loopback literal hosts in production.
 * Outside production, http://localhost is allowed for testing. Hostnames are checked again after DNS
 * resolution at send time (see lib/crm/webhooks.ts).
 */
export function isSafeWebhookUrl(raw: string, production = process.env.NODE_ENV === "production"): boolean {
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const local = host === "localhost" || host.endsWith(".localhost");
  if (!production && local && (u.protocol === "http:" || u.protocol === "https:")) return true;
  if (u.protocol !== "https:" || u.username || u.password) return false;
  if (local || host.endsWith(".internal") || host.endsWith(".local")) return false;
  return !isPrivateIp(host);
}
