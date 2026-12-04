import { and, eq, sql } from "drizzle-orm";
import { NextResponse, after, type NextRequest } from "next/server";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import type { Utm } from "@/lib/db/schema";
import { emit } from "@/lib/crm/events";
import { SOURCE_IDS } from "@/lib/crm/format";
import { intakeLead } from "@/lib/crm/leads";
import { applyRazorpayPayment } from "@/lib/crm/payments";
import { verifyElevenLabsSignature, verifyMetaSignature, verifyRazorpaySignature, verifySignature } from "@/lib/crm/signature";
import { logIncoming } from "@/lib/crm/webhooks";
import { connectorEnabled, PROVIDER_CONNECTOR } from "@/lib/crm/connectors";

export const dynamic = "force-dynamic";

const PROVIDERS = ["whatsapp", "meta", "razorpay", "elevenlabs", "generic"] as const;
type Provider = (typeof PROVIDERS)[number];
type Ctx = { params: Promise<{ provider: string }> };
type Json = Record<string, unknown>;

const MAX_BODY = 1_000_000;
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/* ------------------------------------------------------------------ verify challenge (Meta) */

export async function GET(req: NextRequest, { params }: Ctx) {
  const { provider } = await params;
  const token = provider === "whatsapp" ? process.env.WHATSAPP_VERIFY_TOKEN : provider === "meta" ? process.env.META_VERIFY_TOKEN : undefined;
  if (provider !== "whatsapp" && provider !== "meta") return reply({ error: "Not found" }, 404);
  if (!token) return reply({ error: "Not configured" }, 503);
  const sp = req.nextUrl.searchParams;
  if (sp.get("hub.mode") === "subscribe" && sp.get("hub.verify_token") === token) {
    return new NextResponse(sp.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return reply({ error: "Verification failed" }, 403);
}

/* ------------------------------------------------------------------ signature check */

function verify(p: Provider, req: NextRequest, raw: string): 200 | 401 | 503 {
  const h = (n: string) => req.headers.get(n);
  const need = (secret: string | undefined, ok: (s: string) => boolean) => (!secret ? 503 : ok(secret) ? 200 : 401);
  switch (p) {
    case "whatsapp": case "meta":
      return need(process.env.META_APP_SECRET, (s) => verifyMetaSignature(s, raw, h("x-hub-signature-256")));
    case "razorpay":
      return need(process.env.RAZORPAY_WEBHOOK_SECRET, (s) => verifyRazorpaySignature(s, raw, h("x-razorpay-signature")));
    case "elevenlabs":
      return need(process.env.ELEVENLABS_WEBHOOK_SECRET, (s) => verifyElevenLabsSignature(s, raw, h("elevenlabs-signature")));
    case "generic":
      return need(process.env.GENERIC_WEBHOOK_SECRET, (s) => verifySignature(s, h("x-siri-timestamp") ?? "", raw, h("x-siri-signature")));
  }
}

/* ------------------------------------------------------------------ handlers */

type Item = { event: string; run: () => Promise<"success" | "skipped">; payload: unknown };

async function whatsappMessage(m: Json, contacts: Json[]): Promise<"success" | "skipped"> {
  const wamid = str(m.id), from = str(m.from);
  if (!wamid || !from) return "skipped";
  const { messages } = schema;
  const [seen] = await db().select({ id: messages.id }).from(messages).where(and(eq(messages.channel, "whatsapp"), eq(messages.externalId, wamid))).limit(1);
  if (seen) return "skipped";
  const contact = contacts.find((c) => str(c.wa_id) === from) ?? contacts[0] ?? {};
  const body = m.type === "text" ? str(obj(m.text).body) : `[${String(m.type ?? "message")} received on WhatsApp]`;
  const { leadId } = await intakeLead({ name: str(obj(contact.profile).name) ?? `+${from}`, phone: `+${from}`, source: "whatsapp", message: body ?? null }, { channel: "whatsapp" });
  // intakeLead logs the message without the vendor id; stamp it so a redelivery of the same wamid is skipped.
  await db().update(messages).set({ externalId: wamid }).where(sql`${messages.id} = (select max(id) from ${messages} where ${messages.leadId} = ${leadId} and ${messages.channel} = 'whatsapp' and ${messages.externalId} is null)`);
  await emit("message.received", { leadId, channel: "whatsapp", from: `+${from}`, body });
  return "success";
}

async function metaLead(v: Json): Promise<"success" | "skipped"> {
  const id = str(v.leadgen_id);
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  if (!id || !token) return "skipped";
  const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(id)}?fields=field_data,platform&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Graph API answered ${res.status}`);
  const lead = obj(await res.json());
  const f = Object.fromEntries(arr(lead.field_data).map((x) => [String(x.name), Array.isArray(x.values) ? String(x.values[0] ?? "") : ""]));
  const ig = String(lead.platform ?? "").toLowerCase() === "ig";
  await intakeLead({
    name: f.full_name || [f.first_name, f.last_name].filter(Boolean).join(" ") || "Lead ad enquiry",
    phone: f.phone_number || null, email: f.email || null, source: ig ? "instagram" : "facebook",
    message: "Lead ad form", utm: { source: ig ? "instagram" : "facebook", medium: "lead_ad", campaign: str(v.form_id) },
  });
  return "success";
}

async function razorpay(body: Json): Promise<"success" | "skipped"> {
  const p = obj(body.payload);
  const pay = obj(obj(p.payment).entity), order = obj(obj(p.order).entity);
  const invoiceNumber = str(obj(pay.notes).invoice_number) ?? str(obj(order.notes).invoice_number) ?? str(order.receipt);
  const amountPaise = Number(pay.amount ?? order.amount_paid);
  const reference = str(pay.id) ?? str(order.id);
  if (!invoiceNumber || !reference) return "skipped";
  const r = await applyRazorpayPayment({ invoiceNumber, amountPaise, reference });
  if (!r.ok) throw new Error(r.error);
  return r.duplicate ? "skipped" : "success";
}

async function razorpayFailed(body: Json): Promise<"success" | "skipped"> {
  const pay = obj(obj(obj(body.payload).payment).entity);
  const number = str(obj(pay.notes).invoice_number);
  const [inv] = number ? await db().select({ id: schema.invoices.id, patientId: schema.invoices.patientId }).from(schema.invoices).where(eq(schema.invoices.number, number)) : [];
  await emit("payment.failed", { invoiceId: inv?.id ?? null, number: number ?? null, patientId: inv?.patientId ?? null, paymentId: str(pay.id) ?? null,
    amountPaise: Number(pay.amount) || null, reason: str(pay.error_description) ?? str(pay.error_code) ?? "Payment failed" });
  return "success";
}

async function elevenlabs(body: Json): Promise<"success" | "skipped"> {
  if (body.type !== "post_call_transcription") return "skipped";
  const d = obj(body.data), meta = obj(d.metadata), vars = obj(obj(d.conversation_initiation_client_data).dynamic_variables);
  const phoneCall = obj(meta.phone_call);
  const phone = str(vars.caller_phone) ?? str(vars.system__caller_id) ?? str(phoneCall.external_number) ?? str(meta.caller_phone);
  const name = str(vars.caller_name) ?? str(vars.name) ?? str(meta.caller_name) ?? "Voice caller";
  const email = str(vars.email) ?? str(vars.caller_email);
  await intakeLead({ name, phone: phone ?? null, email: email ?? null, source: "voice_agent", message: str(obj(d.analysis).transcript_summary) ?? "Call with the AI voice agent" }, { channel: "voice" });
  return "success";
}

const genericSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().max(40).optional().nullable(),
  email: z.string().max(254).optional().nullable(),
  source: z.enum(SOURCE_IDS).default("listing_other"),
  service: z.string().max(200).optional().nullable(),
  message: z.string().max(2000).optional().nullable(),
  utm: z.record(z.string(), z.string().max(300)).optional(),
});

async function generic(body: Json): Promise<"success" | "skipped"> {
  const d = genericSchema.parse(body);
  await intakeLead({ ...d, utm: d.utm as Utm | undefined }, { channel: "web" });
  return "success";
}

function items(p: Provider, body: Json): Item[] {
  switch (p) {
    case "whatsapp": {
      const out: Item[] = [];
      for (const e of arr(body.entry)) for (const c of arr(e.changes)) {
        const v = obj(c.value), contacts = arr(v.contacts);
        for (const m of arr(v.messages)) out.push({ event: `message.${String(m.type ?? "unknown")}`, payload: { id: m.id, type: m.type }, run: () => whatsappMessage(m, contacts) });
        if (arr(v.statuses).length) out.push({ event: "statuses", payload: { count: arr(v.statuses).length }, run: async () => "skipped" });
      }
      return out;
    }
    case "meta":
      return arr(body.entry).flatMap((e) => arr(e.changes).filter((c) => c.field === "leadgen").map((c) => {
        const v = obj(c.value);
        return { event: "leadgen", payload: { leadgen_id: v.leadgen_id, form_id: v.form_id, page_id: v.page_id }, run: () => metaLead(v) };
      }));
    case "razorpay": {
      const ev = String(body.event ?? "unknown");
      const pay = obj(obj(obj(body.payload).payment).entity);
      const payload = { event: ev, payment_id: pay.id, amount: pay.amount, notes: pay.notes };
      return [{ event: ev, payload, run: ev === "payment.captured" || ev === "order.paid" ? () => razorpay(body) : ev === "payment.failed" ? () => razorpayFailed(body) : async () => "skipped" }];
    }
    case "elevenlabs": {
      const d = obj(body.data);
      return [{ event: String(body.type ?? "unknown"), payload: { conversation_id: d.conversation_id, agent_id: d.agent_id }, run: () => elevenlabs(body) }];
    }
    case "generic":
      return [{ event: "lead", payload: { source: body.source, service: body.service }, run: () => generic(body) }];
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { provider } = await params;
  if (!(PROVIDERS as readonly string[]).includes(provider)) return reply({ error: "Not found" }, 404);
  const p = provider as Provider;
  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply({ error: "Payload too large" }, 413);

  const v = verify(p, req, raw);
  if (v === 503) return reply({ error: "This connector is not configured." }, 503);
  if (v === 401) return reply({ error: "Invalid signature" }, 401);

  let body: Json;
  try { body = obj(JSON.parse(raw)); } catch {
    await logIncoming(p, "invalid_json", null, "failed", "Body was not JSON");
    return reply({ ok: false, error: "Invalid JSON" }, 400);
  }

  if (!(await connectorEnabled(PROVIDER_CONNECTOR[p] ?? p))) {
    await logIncoming(p, "connector_off", null, "skipped", "Switched off on the Connectors page");
    return reply({ ok: true, skipped: "connector switched off" });
  }
  const work = items(p, body);
  if (!work.length) await logIncoming(p, "ignored", null, "skipped");
  // Answer the vendor at once; process after the response so slow lookups never cause retries.
  after(async () => {
    for (const it of work) {
      try { await logIncoming(p, it.event, it.payload, await it.run()); } catch (e) {
        const msg = e instanceof z.ZodError ? e.issues[0]?.message ?? "Invalid payload" : (e as Error).message;
        await logIncoming(p, it.event, it.payload, "failed", msg);
      }
    }
  });
  return reply({ ok: true });
}
