export const EVENTS = [
  "lead.created", "lead.updated", "lead.stage_changed", "lead.converted",
  "patient.created", "patient.updated",
  "invoice.issued", "invoice.paid", "invoice.voided",
  "message.received", "message.sent",
] as const;
export type CrmEvent = (typeof EVENTS)[number];

/**
 * Fire an event to automations and outgoing webhooks. Never throws: a broken
 * automation or a slow receiver must not fail the staff action that caused it.
 */
export async function emit(event: CrmEvent, data: Record<string, unknown>): Promise<void> {
  const [{ runAutomations }, { dispatchWebhooks }] = await Promise.all([import("./automations"), import("./webhooks")]);
  await Promise.allSettled([
    runAutomations(event, data).catch((e) => console.error("[automations]", event, e)),
    dispatchWebhooks(event, data).catch((e) => console.error("[webhooks]", event, e)),
  ]);
}
