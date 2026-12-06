import type { LeadSource } from "./format";

export type Connector = {
  id: string;
  name: string;
  does: string;
  sources: LeadSource[];
  env: string[];
  /** Incoming webhook path on this site, if the vendor posts to us. */
  path?: string;
  docs: string;
  kind: "env" | "builtin" | "soon" | "awaiting";
};

export const CONNECTORS: Connector[] = [
  {
    id: "whatsapp", name: "WhatsApp Cloud API", kind: "env",
    does: "Receives patient WhatsApp messages into the inbox as leads, and sends replies and automation messages.",
    sources: ["whatsapp", "whatsapp_ads"], env: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "META_APP_SECRET"],
    path: "/api/webhooks/whatsapp",
    docs: "In Meta for Developers, add the WhatsApp product, subscribe the webhook to messages and use WHATSAPP_VERIFY_TOKEN as the verify token.",
  },
  {
    id: "meta", name: "Instagram and Facebook lead ads", kind: "env",
    does: "Creates a lead for every lead ad form filled on Instagram or Facebook.",
    sources: ["instagram", "facebook"], env: ["META_APP_SECRET", "META_VERIFY_TOKEN", "META_PAGE_ACCESS_TOKEN"],
    path: "/api/webhooks/meta",
    docs: "Subscribe your Page to the leadgen webhook field. The page access token needs leads_retrieval permission.",
  },
  {
    id: "razorpay", name: "Razorpay", kind: "env",
    does: "Marks invoices paid when a Razorpay payment is captured. Put the invoice number in the payment notes as invoice_number.",
    sources: [], env: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
    path: "/api/webhooks/razorpay",
    docs: "In the Razorpay dashboard add a webhook for payment.captured and order.paid with RAZORPAY_WEBHOOK_SECRET as its secret.",
  },
  {
    id: "elevenlabs", name: "ElevenLabs voice agent", kind: "env",
    does: "Creates a lead with a call summary after each call the AI phone agent answers.",
    sources: ["voice_agent"], env: ["ELEVENLABS_API_KEY", "ELEVENLABS_WEBHOOK_SECRET"],
    path: "/api/webhooks/elevenlabs",
    docs: "In the agent settings, enable the post-call transcription webhook and copy its secret into ELEVENLABS_WEBHOOK_SECRET.",
  },
  {
    id: "email", name: "Email", kind: "env",
    does: "Sends email (password resets, automations, the inbox, campaigns) through ZeptoMail.",
    sources: [], env: ["ZEPTOMAIL_API_TOKEN", "EMAIL_FROM_ADDRESS"],
    docs: "ZeptoMail → Mail Agent → SMTP & API info → Send mail token. EMAIL_FROM_ADDRESS must be on a domain verified in ZeptoMail. Optional: EMAIL_FROM_NAME, ZEPTOMAIL_API_URL (defaults to the India endpoint).",
  },
  {
    id: "google_business", name: "Google Business Profile", kind: "soon",
    does: "Will bring Google Business messages and calls in as leads.",
    sources: ["google_business"], env: [],
    docs: "Waiting on Google API access for the clinic profile.",
  },
  {
    id: "practo", name: "Practo", kind: "awaiting",
    does: "Will pull Practo enquiries in as leads with the Practo source.",
    sources: ["practo"], env: [],
    docs: "Awaiting vendor access. Practo has not issued API access for the clinic yet. Until then, forward Practo leads through the signed lead feed or the Zapier and Make catch hook.",
  },
  {
    id: "justdial", name: "Justdial", kind: "awaiting",
    does: "Will pull Justdial enquiries in as leads with the Justdial source.",
    sources: ["justdial"], env: [],
    docs: "Awaiting vendor access. Justdial has not issued API access for the clinic yet. Until then, forward Justdial leads through the signed lead feed or the catch hook.",
  },
  {
    id: "listings", name: "Signed lead feed", kind: "env",
    does: "Accepts leads from listing sites, partners or a Zapier or Make scenario as signed JSON.",
    sources: ["practo", "justdial", "listing_other"], env: ["GENERIC_WEBHOOK_SECRET"],
    path: "/api/webhooks/generic",
    docs: "POST JSON {name, phone, email, source, service, message} with X-Siri-Timestamp and X-Siri-Signature headers signed with GENERIC_WEBHOOK_SECRET.",
  },
  {
    id: "website", name: "Website forms and chatbot", kind: "builtin",
    does: "Contact forms, the booking widget and the chatbot on this site create leads directly.",
    sources: ["website", "booking_widget", "chatbot"], env: [], path: "/api/leads",
    docs: "Built in. Nothing to set up.",
  },
  {
    id: "zapier", name: "Zapier and Make", kind: "builtin",
    does: "Sends CRM events (new lead, invoice paid and more) to any tool through signed outgoing webhooks.",
    sources: [], env: [], docs: "Outgoing: add a Zapier or Make Catch Hook URL as an endpoint on the Webhooks page. Incoming: post leads to this clinic's catch hook shown there.",
  },
];

export type ConnectorState = "connected" | "not_connected" | "soon" | "awaiting";

/** Which connector an incoming webhook provider belongs to, for the on and off switch. */
export const PROVIDER_CONNECTOR: Record<string, string> = { whatsapp: "whatsapp", meta: "meta", razorpay: "razorpay", elevenlabs: "elevenlabs", generic: "listings", catch: "zapier" };
export const TOGGLES_KEY = "connector_toggles";
export const CATCH_KEY = "catch_hook_token";

/** Presence check only. Never reads or returns values. */
export function connectorStatus(c: Connector, env: Record<string, string | undefined> = process.env): { state: ConnectorState; missing: string[] } {
  if (c.kind === "soon") return { state: "soon", missing: [] };
  if (c.kind === "awaiting") return { state: "awaiting", missing: [] };
  const missing = c.env.filter((k) => !env[k]);
  return { state: missing.length ? "not_connected" : "connected", missing };
}

/** True unless an owner switched the connector off on the Connectors page. Server only. */
export async function connectorEnabled(id: string): Promise<boolean> {
  const { db, schema } = await import("@/lib/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db().select({ v: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, TOGGLES_KEY));
  return (row?.v as Record<string, boolean> | undefined)?.[id] !== false;
}
