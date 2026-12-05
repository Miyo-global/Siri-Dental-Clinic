// Pure automation helpers, safe to import from client components and tests (no DB, no node APIs).
import type { AutomationAction, AutomationCondition } from "@/lib/db/schema";
import type { CrmEvent } from "./events";
import { sourceLabel } from "./format";

export const EVENT_LABEL: Record<CrmEvent, string> = {
  "lead.created": "New lead arrives",
  "lead.updated": "Lead is updated or enquires again",
  "lead.stage_changed": "Lead moves to another stage",
  "patient.created": "New patient is added",
  "patient.updated": "Patient details change",
  "invoice.created": "Invoice is issued",
  "invoice.paid": "Invoice is paid in full",
  "invoice.overdue": "Invoice is overdue",
  "payment.failed": "Online payment fails",
  "message.received": "Message comes in",
  "message.sent": "Message is sent",
  "consent.updated": "Consent changes",
  "automation.run_finished": "An automation finishes",
  "lead.untouched": "Lead untouched for some hours",
  "appointment.requested": "Visit is requested online",
  "appointment.booked": "Visit is booked or confirmed",
  "appointment.rescheduled": "Visit moves to another time",
  "appointment.cancelled": "Visit is cancelled",
  "appointment.checked_in": "Patient checks in",
  "appointment.completed": "Visit is finished",
  "appointment.no_show": "Patient does not turn up",
  "appointment.tomorrow": "Visit is tomorrow (daily reminder)",
};

/** Same as EVENTS in events.ts, without importing it (events.ts lazy-loads server code). */
export const EVENT_LIST = Object.keys(EVENT_LABEL) as CrmEvent[];

/** Fields staff can test in conditions, per trigger. */
export const EVENT_FIELDS: Record<CrmEvent, { id: string; label: string }[]> = (() => {
  const lead = [{ id: "source", label: "Source" }, { id: "service", label: "Service" }, { id: "name", label: "Name" }, { id: "utm.campaign", label: "Campaign" }];
  const appt = [{ id: "branch", label: "Branch" }, { id: "doctor", label: "Doctor" }, { id: "treatment", label: "Treatment" }, { id: "kind", label: "Booked or walk-in" }, { id: "bookedBy", label: "Booked by (staff, website)" }];
  return {
    "lead.created": lead,
    "lead.updated": [...lead, { id: "stage", label: "Stage" }],
    "lead.stage_changed": [...lead, { id: "from", label: "From stage" }, { id: "to", label: "To stage" }, { id: "lostReason", label: "Lost reason" }],
    "patient.created": [{ id: "source", label: "Source" }, { id: "name", label: "Name" }],
    "patient.updated": [{ id: "source", label: "Source" }, { id: "name", label: "Name" }],
    "invoice.created": [{ id: "number", label: "Invoice number" }, { id: "totalPaise", label: "Total (paise)" }],
    "invoice.paid": [{ id: "number", label: "Invoice number" }, { id: "totalPaise", label: "Total (paise)" }],
    "invoice.overdue": [{ id: "number", label: "Invoice number" }, { id: "daysOverdue", label: "Days overdue" }, { id: "balancePaise", label: "Balance (paise)" }],
    "payment.failed": [{ id: "number", label: "Invoice number" }, { id: "reason", label: "Reason" }],
    "consent.updated": [{ id: "consent.marketing", label: "Marketing consent" }, { id: "consent.whatsapp", label: "WhatsApp consent" }, { id: "kind", label: "Lead or patient" }],
    "automation.run_finished": [{ id: "status", label: "Run status" }, { id: "automation", label: "Automation name" }],
    "lead.untouched": [...lead, { id: "hoursWaiting", label: "Hours waiting" }],
    "message.received": [{ id: "channel", label: "Channel" }, { id: "body", label: "Message text" }],
    "message.sent": [{ id: "channel", label: "Channel" }, { id: "body", label: "Message text" }],
    "appointment.requested": appt,
    "appointment.booked": appt,
    "appointment.rescheduled": appt,
    "appointment.cancelled": appt,
    "appointment.checked_in": appt,
    "appointment.completed": appt,
    "appointment.no_show": appt,
    "appointment.tomorrow": appt,
  };
})();

const APPT_SAMPLE = {
  id: 31, patientId: 55, leadId: 101, name: "Priya Reddy", phone: "+919876543210", branch: "Siri Dental Vijayawada", doctor: "Dr. Siri",
  treatment: "Teeth cleaning", date: "2026-12-10", time: "10:30 AM", when: "Thu, 10 Dec at 10:30 AM", kind: "booked", bookedBy: "staff",
};

export const SAMPLE_DATA: Record<CrmEvent, Record<string, unknown>> = {
  "lead.created": { id: 101, name: "Priya Reddy", phone: "+919876543210", source: "website", service: "Teeth cleaning", utm: { campaign: "monsoon" } },
  "lead.updated": { id: 101, name: "Priya Reddy", source: "website", service: "Teeth cleaning", stage: "contacted" },
  "lead.stage_changed": { id: 101, name: "Priya Reddy", source: "practo", service: "Braces", from: "qualified", to: "lost", lostReason: "Price" },
  "patient.created": { id: 55, name: "Priya Reddy", source: "website" },
  "patient.updated": { id: 55, name: "Priya Reddy", source: "website" },
  "invoice.created": { id: 9, number: "SD/2026-27/0009", patientId: 55, name: "Priya Reddy", totalPaise: 250000, pdfUrl: "https://adm.siridental.clinic/api/invoices/share/sample" },
  "invoice.paid": { id: 9, number: "SD/2026-27/0009", patientId: 55, name: "Priya Reddy", totalPaise: 250000, pdfUrl: "https://adm.siridental.clinic/api/invoices/share/sample" },
  "invoice.overdue": { id: 9, number: "SD/2026-27/0009", patientId: 55, name: "Priya Reddy", balancePaise: 120000, balance: "Rs 1,200", daysOverdue: 7, pdfUrl: "https://adm.siridental.clinic/api/invoices/share/sample" },
  "payment.failed": { invoiceId: 9, number: "SD/2026-27/0009", patientId: 55, reason: "Card declined" },
  "consent.updated": { kind: "patient", id: 55, patientId: 55, name: "Priya Reddy", consent: { whatsapp: true, marketing: true } },
  "automation.run_finished": { automationId: 3, automation: "New lead acknowledgement", status: "success", event: "lead.created" },
  "lead.untouched": { id: 101, name: "Priya Reddy", source: "website", service: "Braces", hoursWaiting: 3 },
  "message.received": { leadId: 101, channel: "whatsapp", body: "Is the clinic open on Sunday?", name: "Priya Reddy" },
  "message.sent": { leadId: 101, channel: "whatsapp", body: "Yes, from 10 to 2.", name: "Priya Reddy" },
  "appointment.requested": APPT_SAMPLE,
  "appointment.booked": APPT_SAMPLE,
  "appointment.rescheduled": APPT_SAMPLE,
  "appointment.cancelled": APPT_SAMPLE,
  "appointment.checked_in": APPT_SAMPLE,
  "appointment.completed": APPT_SAMPLE,
  "appointment.no_show": APPT_SAMPLE,
  "appointment.tomorrow": APPT_SAMPLE,
};

export const OPS: { id: AutomationCondition["op"]; label: string }[] = [
  { id: "eq", label: "is" }, { id: "neq", label: "is not" }, { id: "gte", label: "is at least (number)" }, { id: "contains", label: "contains" }, { id: "in", label: "is one of (comma list)" },
];

export const ACTION_LABEL: Record<AutomationAction["type"], string> = {
  assign: "Assign lead to", set_stage: "Move lead to stage", add_tag: "Tag patient", send_whatsapp: "Send WhatsApp",
  send_sms: "Send SMS", send_email: "Send email", notify_staff: "Notify staff", webhook: "Post to a webhook",
  book_appointment: "Add to the booking waitlist",
};

export function getPath(data: unknown, path: string): unknown {
  let cur: unknown = data;
  for (const k of path.split(".")) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

const norm = (v: unknown) => (v == null ? "" : String(v)).trim().toLowerCase();

/** True when every condition holds (empty list matches). Comparisons ignore case and surrounding spaces. */
export function matches(conditions: AutomationCondition[], data: Record<string, unknown>): boolean {
  return conditions.every((c) => {
    const have = norm(getPath(data, c.field)), want = norm(c.value);
    switch (c.op) {
      case "eq": return have === want;
      case "neq": return have !== want;
      case "contains": return want !== "" && have.includes(want);
      case "in": return want.split(",").map((s) => s.trim()).filter(Boolean).includes(have);
      case "gte": return have !== "" && Number.isFinite(Number(have)) && Number(have) >= Number(want);
      default: return false;
    }
  });
}

/** Fills {{name}}, {{service}}, {{source}} (shown as its label) and any other {{field.path}} from data. Unknown ones become empty. */
export function renderTemplate(tpl: string, data: Record<string, unknown>): string {
  return tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => {
    const v = getPath(data, key);
    if (key === "source") return v ? sourceLabel(String(v)) : "";
    return v == null || typeof v === "object" ? "" : String(v);
  }).replace(/[ \t]{2,}/g, " ").trim();
}

/** Plain-English one-liner for an action, used by the builder preview and the run log. */
export function describeAction(a: AutomationAction, data: Record<string, unknown> = {}): string {
  switch (a.type) {
    case "assign": return `Assign the lead to staff member ${a.userId}`;
    case "set_stage": return `Move the lead to ${a.stage}`;
    case "add_tag": return `Tag the patient "${a.tag}"`;
    case "send_whatsapp": return `WhatsApp: ${renderTemplate(a.template, data)}`;
    case "send_sms": return `SMS: ${renderTemplate(a.body, data)}`;
    case "send_email": return `Email "${renderTemplate(a.subject, data)}": ${renderTemplate(a.body, data)}`;
    case "notify_staff": return `Notify staff: ${renderTemplate(a.message, data)}`;
    case "webhook": return `POST to ${a.url}`;
    case "book_appointment": return "Add the person to the booking waitlist so reception can offer a time";
  }
}

export type Template = { key: string; name: string; trigger: CrmEvent; conditions: AutomationCondition[]; actions: AutomationAction[] };

/** Starter automations. They are saved switched off; the clinic turns each on after reading it. */
export const TEMPLATES: Template[] = [
  {
    key: "new-lead", name: "New lead: notify reception and acknowledge", trigger: "lead.created",
    conditions: [],
    actions: [
      { type: "notify_staff", message: "New {{source}} lead: {{name}} for {{service}}" },
      { type: "send_whatsapp", template: "Hi {{name}}, thank you for contacting Siri Dental. Our team will call you shortly." },
    ],
  },
  {
    key: "untouched", name: "Lead untouched for 2 hours: alert reception", trigger: "lead.untouched",
    conditions: [{ field: "hoursWaiting", op: "gte", value: "2" }],
    actions: [{ type: "notify_staff", message: "{{name}} ({{source}}) has waited {{hoursWaiting}} hours without a reply." }],
  },
  {
    key: "paid-thanks", name: "Invoice paid: thank-you with PDF", trigger: "invoice.paid",
    conditions: [],
    actions: [{ type: "send_whatsapp", template: "Hi {{name}}, we have received your payment for invoice {{number}}. Your receipt: {{pdfUrl}} Thank you for choosing Siri Dental." }],
  },
  {
    key: "overdue", name: "Invoice overdue: payment reminder", trigger: "invoice.overdue",
    conditions: [],
    actions: [{ type: "send_whatsapp", template: "Hi {{name}}, a gentle reminder that {{balance}} is due on invoice {{number}}. View it here: {{pdfUrl}}" }],
  },
  {
    key: "consented-campaign", name: "Marketing consent given: send welcome offer", trigger: "consent.updated",
    conditions: [{ field: "consent.marketing", op: "eq", value: "true" }],
    actions: [{ type: "send_whatsapp", template: "Hi {{name}}, thank you for joining Siri Dental updates. Reply STOP any time to opt out." }],
  },
  {
    key: "visit-confirmed", name: "Visit booked: send confirmation", trigger: "appointment.booked",
    conditions: [],
    actions: [{ type: "send_whatsapp", template: "Hi {{name}}, your visit at {{branch}} is confirmed for {{when}}. Reply here if you need to change it." }],
  },
  {
    key: "visit-reminder", name: "Upcoming visit: reminder", trigger: "appointment.tomorrow",
    conditions: [],
    actions: [{ type: "send_whatsapp", template: "Hi {{name}}, a reminder of your visit at {{branch}} on {{when}}. Reply here if you need to change it." }],
  },
  {
    key: "online-request", name: "Visit requested online: alert reception", trigger: "appointment.requested",
    conditions: [],
    actions: [{ type: "notify_staff", message: "{{name}} asked for {{when}} at {{branch}}. Confirm it in Appointments, Requests." }],
  },
];
