import { describe, expect, it } from "vitest";
import { matches, renderTemplate, runStatus } from "@/lib/crm/automations";

const lead = { name: "Priya", source: "practo", service: "Braces", to: "lost", utm: { campaign: "Monsoon" } };

describe("matches", () => {
  it("empty conditions match", () => expect(matches([], lead)).toBe(true));
  it("eq / neq ignore case", () => {
    expect(matches([{ field: "source", op: "eq", value: "PRACTO" }], lead)).toBe(true);
    expect(matches([{ field: "source", op: "neq", value: "practo" }], lead)).toBe(false);
  });
  it("contains and nested paths", () => {
    expect(matches([{ field: "utm.campaign", op: "contains", value: "soon" }], lead)).toBe(true);
    expect(matches([{ field: "service", op: "contains", value: "" }], lead)).toBe(false);
  });
  it("in takes a comma list", () => {
    expect(matches([{ field: "source", op: "in", value: "practo, justdial" }], lead)).toBe(true);
    expect(matches([{ field: "source", op: "in", value: "website,chatbot" }], lead)).toBe(false);
  });
  it("all conditions must hold; missing fields are empty", () => {
    expect(matches([{ field: "source", op: "eq", value: "practo" }, { field: "to", op: "eq", value: "won" }], lead)).toBe(false);
    expect(matches([{ field: "nope", op: "eq", value: "" }], lead)).toBe(true);
  });
});

describe("renderTemplate", () => {
  it("fills placeholders and shows source as its label", () => {
    expect(renderTemplate("Hi {{name}}, about {{ service }} via {{source}}", lead)).toBe("Hi Priya, about Braces via Practo");
  });
  it("blanks unknown and object values", () => expect(renderTemplate("A {{missing}} B {{utm}} C", lead)).toBe("A B C"));
});

describe("runStatus", () => {
  it("summarises action results", () => {
    expect(runStatus(["success", "success"])).toBe("success");
    expect(runStatus(["success", "failed"])).toBe("partial");
    expect(runStatus(["failed"])).toBe("failed");
    expect(runStatus(["skipped", "skipped"])).toBe("skipped");
    expect(runStatus(["skipped", "success"])).toBe("success");
  });
});

describe("full-spec events and starter automations", async () => {
  const { WEBHOOK_EVENTS, EVENTS, isWebhookEvent } = await import("@/lib/crm/events");
  const { TEMPLATES, matches: m } = await import("@/lib/crm/automation-rules");
  it("webhook events match the spec, including the visit lifecycle", () => {
    expect([...WEBHOOK_EVENTS].sort()).toEqual(["appointment.booked", "appointment.cancelled", "appointment.checked_in", "appointment.completed",
      "appointment.no_show", "appointment.requested", "appointment.rescheduled", "automation.run_finished", "consent.updated", "invoice.created", "invoice.overdue", "invoice.paid",
      "lead.created", "lead.stage_changed", "lead.updated", "message.received", "message.sent", "patient.created", "patient.updated", "payment.failed"]);
    expect(isWebhookEvent("lead.untouched")).toBe(false);
    expect(isWebhookEvent("appointment.tomorrow")).toBe(false);
    expect(EVENTS).toContain("appointment.tomorrow");
  });
  it("ships the starter automations, visit messages included", () => {
    expect(TEMPLATES.map((t) => t.key)).toEqual(["new-lead", "untouched", "paid-thanks", "overdue", "consented-campaign", "visit-confirmed", "visit-reminder", "online-request"]);
  });
  it("visit templates only use fields the visit events carry", async () => {
    const { SAMPLE_DATA, renderTemplate } = await import("@/lib/crm/automation-rules");
    for (const t of TEMPLATES.filter((x) => x.trigger.startsWith("appointment."))) {
      const a = t.actions[0]!;
      const text = a.type === "send_whatsapp" ? a.template : a.type === "notify_staff" ? a.message : "";
      const out = renderTemplate(text, SAMPLE_DATA[t.trigger]);
      expect(out).not.toMatch(/\s,|\{\{/);
      expect(out).toContain("Siri Dental Vijayawada");
    }
  });
  it("gte compares numbers", () => {
    expect(m([{ field: "hoursWaiting", op: "gte", value: "2" }], { hoursWaiting: 3 })).toBe(true);
    expect(m([{ field: "hoursWaiting", op: "gte", value: "2" }], { hoursWaiting: 1 })).toBe(false);
    expect(m([{ field: "hoursWaiting", op: "gte", value: "2" }], {})).toBe(false);
  });
  it("consented campaign only matches marketing consent", () => {
    const t = TEMPLATES.find((x) => x.key === "consented-campaign")!;
    expect(m(t.conditions, { consent: { marketing: true } })).toBe(true);
    expect(m(t.conditions, { consent: { marketing: false } })).toBe(false);
  });
});
