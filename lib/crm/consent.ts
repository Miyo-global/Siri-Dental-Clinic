import type { Consent } from "@/lib/db/schema";

/** Campaign rule: marketing consent plus consent for the channel. `waLegacy` is the older patients.whatsapp_consent flag. */
export const consented = (c: Consent | null | undefined, channel: string, waLegacy = false) =>
  !!c?.marketing && (channel === "whatsapp" ? !!c.whatsapp || waLegacy : channel === "sms" || channel === "email" ? !!c[channel] : false);

export const fillTemplate = (body: string, name: string) => body.replaceAll("{name}", name.trim().split(/\s+/)[0] || name);
