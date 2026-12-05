/** Outbound webhook events. */
export const WEBHOOK_EVENTS = [
  "lead.created", "lead.updated", "lead.stage_changed",
  "patient.created", "patient.updated",
  "invoice.created", "invoice.paid", "invoice.overdue", "payment.failed",
  "message.received", "message.sent", "consent.updated", "automation.run_finished",
  "appointment.requested", "appointment.booked", "appointment.rescheduled", "appointment.cancelled",
  "appointment.checked_in", "appointment.completed", "appointment.no_show",
] as const;
/** Automation triggers: every webhook event plus time-based ones raised by the daily CRM job. */
export const EVENTS = [...WEBHOOK_EVENTS, "lead.untouched", "appointment.tomorrow"] as const;
export type CrmEvent = (typeof EVENTS)[number];
export const isWebhookEvent = (e: string): e is (typeof WEBHOOK_EVENTS)[number] => (WEBHOOK_EVENTS as readonly string[]).includes(e);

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
