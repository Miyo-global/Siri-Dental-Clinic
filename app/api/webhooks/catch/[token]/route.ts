import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import type { Utm } from "@/lib/db/schema";
import { CATCH_KEY, connectorEnabled } from "@/lib/crm/connectors";
import { SOURCE_IDS } from "@/lib/crm/format";
import { intakeLead } from "@/lib/crm/leads";
import { logIncoming } from "@/lib/crm/webhooks";
import { rateLimit } from "@/lib/ratelimit";

const Lead = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().max(40).optional().nullable(),
  email: z.string().max(254).optional().nullable(),
  source: z.enum(SOURCE_IDS).catch("listing_other"),
  service: z.string().max(200).optional().nullable(),
  message: z.string().max(2000).optional().nullable(),
  campaign: z.string().max(120).optional().nullable(),
  utm: z.record(z.string(), z.string().max(300)).optional(),
});

/**
 * Per-clinic catch hook for Zapier and Make. The long random token in the URL is the secret, as with Zapier's
 * own catch hooks; rotate it on the Webhooks page if it leaks. Use the signed feed when the sender can sign.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await rateLimit(`catch:${ip}`, 60, 60))) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const [row] = await db().select({ v: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, CATCH_KEY));
  const want = typeof row?.v === "string" ? row.v : "";
  const ok = want && token.length === want.length && timingSafeEqual(Buffer.from(token), Buffer.from(want));
  if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(await connectorEnabled("zapier"))) {
    await logIncoming("catch", "connector_off", null, "skipped", "Switched off on the Connectors page");
    return NextResponse.json({ ok: true, skipped: "connector switched off" });
  }
  const raw = await req.text();
  if (raw.length > 64_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch {
    await logIncoming("catch", "invalid_json", null, "failed", "Body was not JSON");
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const d = Lead.safeParse(body);
  if (!d.success) {
    await logIncoming("catch", "lead", null, "failed", d.error.issues[0]?.message ?? "Invalid lead");
    return NextResponse.json({ error: "Send at least a name, and a phone or email." }, { status: 422 });
  }
  after(async () => {
    try {
      const utm = { ...(d.data.utm ?? {}), ...(d.data.campaign ? { campaign: d.data.campaign } : {}) } as Utm;
      await intakeLead({ ...d.data, utm }, { channel: "web" });
      await logIncoming("catch", "lead", { source: d.data.source, service: d.data.service }, "success");
    } catch (e) {
      await logIncoming("catch", "lead", { source: d.data.source }, "failed", (e as Error).message);
    }
  });
  return NextResponse.json({ ok: true });
}
