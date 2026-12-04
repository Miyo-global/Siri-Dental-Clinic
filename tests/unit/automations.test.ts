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
