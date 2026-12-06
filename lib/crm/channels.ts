// Outbound messages. Each channel works only when the clinic sets its env vars; otherwise it returns "skipped".
// Tokens are read from env at call time and never logged or returned.
export type Channel = "whatsapp" | "sms" | "email" | "instagram" | "facebook" | "voice" | "web" | "note";
export type SendResult = { status: "sent" | "skipped" | "failed"; externalId?: string; error?: string };

const skipped = (error: string): SendResult => ({ status: "skipped", error });

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const res = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, json };
}

async function whatsapp(to: string, body: string): Promise<SendResult> {
  const token = process.env.WHATSAPP_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return skipped("WhatsApp is not connected. Set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID.");
  const r = await post(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, { authorization: `Bearer ${token}` }, {
    messaging_product: "whatsapp", recipient_type: "individual", to: to.replace(/^\+/, ""), type: "text", text: { preview_url: false, body },
  });
  if (!r.ok) {
    const msg = (r.json.error as { message?: string } | undefined)?.message;
    return { status: "failed", error: `WhatsApp answered ${r.status}${msg ? `: ${msg.slice(0, 200)}` : ""}` };
  }
  return { status: "sent", externalId: (r.json.messages as { id?: string }[] | undefined)?.[0]?.id };
}

/** True when outbound email can be sent: ZeptoMail (ZEPTOMAIL_API_TOKEN + EMAIL_FROM_ADDRESS) or a Resend-compatible API. */
export function emailConfigured(): boolean {
  return (!!process.env.ZEPTOMAIL_API_TOKEN && !!process.env.EMAIL_FROM_ADDRESS) || (!!process.env.EMAIL_PROVIDER_API_KEY && !!process.env.EMAIL_FROM);
}

async function zeptomail(token: string, to: string, subject: string, body: string): Promise<SendResult> {
  // India data-centre accounts use https://api.zeptomail.in/v1.1/email.
  const url = process.env.ZEPTOMAIL_API_URL || "https://api.zeptomail.in/v1.1/email";
  const r = await post(url, { authorization: `Zoho-enczapikey ${token.replace(/^Zoho-enczapikey\s+/i, "")}`, accept: "application/json" }, {
    from: { address: process.env.EMAIL_FROM_ADDRESS, name: process.env.EMAIL_FROM_NAME || "Siri Dental Clinic" },
    to: [{ email_address: { address: to } }], subject, textbody: body,
  });
  if (!r.ok) {
    const detail = (r.json.error as { details?: { message?: string }[]; message?: string } | undefined);
    const msg = detail?.details?.[0]?.message ?? detail?.message;
    return { status: "failed", error: `ZeptoMail answered ${r.status}${msg ? `: ${String(msg).slice(0, 200)}` : ""}` };
  }
  return { status: "sent", externalId: typeof r.json.request_id === "string" ? r.json.request_id : undefined };
}

async function email(to: string, subject: string, body: string): Promise<SendResult> {
  const zepto = process.env.ZEPTOMAIL_API_TOKEN;
  if (zepto && process.env.EMAIL_FROM_ADDRESS) return zeptomail(zepto, to, subject, body);
  const key = process.env.EMAIL_PROVIDER_API_KEY, from = process.env.EMAIL_FROM;
  if (!key || !from) return skipped("Email is not connected. Set ZEPTOMAIL_API_TOKEN and EMAIL_FROM_ADDRESS.");
  // Resend-compatible HTTP API (POST /emails). Override the base with EMAIL_PROVIDER_URL for a compatible provider.
  const base = (process.env.EMAIL_PROVIDER_URL || "https://api.resend.com").replace(/\/$/, "");
  const r = await post(`${base}/emails`, { authorization: `Bearer ${key}` }, { from, to: [to], subject, text: body });
  if (!r.ok) return { status: "failed", error: `Email provider answered ${r.status}` };
  return { status: "sent", externalId: typeof r.json.id === "string" ? r.json.id : undefined };
}

async function sms(to: string, body: string): Promise<SendResult> {
  const url = process.env.SMS_WEBHOOK_URL;
  if (!url) return skipped("SMS is coming soon. Set SMS_WEBHOOK_URL to forward texts to your SMS gateway.");
  const r = await post(url, {}, { to, body });
  if (!r.ok) return { status: "failed", error: `SMS gateway answered ${r.status}` };
  return { status: "sent", externalId: typeof r.json.id === "string" ? r.json.id : undefined };
}

export async function sendOutbound(m: { channel: Channel; to: string; body: string; subject?: string }): Promise<SendResult> {
  if (!m.to?.trim()) return skipped("No recipient.");
  if (!m.body?.trim()) return skipped("Empty message.");
  try {
    switch (m.channel) {
      case "whatsapp": return await whatsapp(m.to.trim(), m.body);
      case "email": return await email(m.to.trim(), m.subject || "Message from Siri Dental", m.body);
      case "sms": return await sms(m.to.trim(), m.body);
      default: return skipped(`Sending on ${m.channel} is coming soon.`);
    }
  } catch (e) {
    return { status: "failed", error: (e as Error).name === "TimeoutError" ? "The provider timed out." : "Could not reach the provider." };
  }
}
