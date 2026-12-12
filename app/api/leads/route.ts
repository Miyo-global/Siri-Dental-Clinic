import { verifyTurnstile } from "@/lib/turnstile";
import { z } from "zod";
import { intakeLead, leadInputSchema, parseUtm } from "@/lib/crm/leads";
import { verifySignature } from "@/lib/crm/signature";
import { rateLimit } from "@/lib/ratelimit";
import { allowedHosts, clientIp, json, originHost, preflight } from "@/lib/public-api";
import type { Utm } from "@/lib/db/schema";

const MAX_BODY = 20_000;

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

export async function OPTIONS(req: Request) {
  return preflight(req, "POST");
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "Request is too large." }, 413, origin);

  const signature = req.headers.get("x-siri-signature");
  const signed = signature != null;
  if (signed) {
    const secret = process.env.LEADS_WEBHOOK_SECRET;
    if (!secret) return json({ ok: false, error: "Partner intake is not set up." }, 503, origin);
    if (!verifySignature(secret, req.headers.get("x-siri-timestamp") || "", raw, signature)) return json({ ok: false, error: "Bad signature." }, 403, origin);
  } else {
    const host = originHost(origin);
    if (!host || !allowedHosts().has(host)) return json({ ok: false, error: "Not allowed." }, 403, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = (req.headers.get("content-type") || "").includes("application/json")
      ? z.record(z.string(), z.unknown()).parse(JSON.parse(raw))
      : Object.fromEntries(new URLSearchParams(raw));
  } catch { return json({ ok: false, error: "Could not read the form." }, 400, origin); }

  if (!signed) {
    if (str(body.company)) return json({ ok: false, error: "Could not send the form." }, 400, origin);
    const ip = clientIp(req);
    if (!(await rateLimit(`leads:${ip}`, 5, 600))) return json({ ok: false, error: "Too many tries. Please call us instead." }, 429, origin);
    if (!(await verifyTurnstile(body["cf-turnstile-response"], ip))) return json({ ok: false, error: "Please complete the quick check above the button, then send again." }, 403, origin);
  }

  // UTM: flat utm_* fields, the page URL, the referrer, or a ready utm object (partners).
  const flat = new URLSearchParams();
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"]) { const v = str(body[k]); if (v) flat.set(k, v); }
  const referrer = str(body.referrer);
  const page = str(body.page) || str(body.landing);
  const fromPage = page ? parseUtm(page, referrer) : { utm: {}, source: null };
  const fromFlat = parseUtm(flat, referrer);
  const given = body.utm && typeof body.utm === "object" ? (body.utm as Utm) : {};
  const utm = { ...fromPage.utm, ...fromFlat.utm, ...given };
  const source = str(body.source) || fromFlat.source || fromPage.source || (signed ? "other" : "website");

  const parsed = leadInputSchema.safeParse({ name: body.name, phone: str(body.phone), email: str(body.email), source, service: str(body.service), message: str(body.message), utm });
  if (!parsed.success) return json({ ok: false, error: parsed.error.issues[0]?.message || "Please check the form." }, 400, origin);

  try {
    const d = parsed.data;
    const r = await intakeLead(d, { actor: null, channel: str(body.channel) && signed ? str(body.channel) : undefined });
    return json({ ok: true, id: r.leadId, created: r.created }, 200, origin);
  } catch (e) {
    console.error("[api/leads]", e);
    return json({ ok: false, error: "Something went wrong. Please call us." }, 500, origin);
  }
}
