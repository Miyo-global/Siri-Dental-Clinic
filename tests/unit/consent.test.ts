import { describe, expect, it } from "vitest";
import { consented, fillTemplate } from "@/lib/crm/consent";

describe("campaign consent", () => {
  it("needs marketing plus the channel", () => {
    expect(consented({ marketing: true, whatsapp: true }, "whatsapp")).toBe(true);
    expect(consented({ whatsapp: true }, "whatsapp")).toBe(false);
    expect(consented({ marketing: true }, "email")).toBe(false);
    expect(consented({ marketing: true, email: true }, "email")).toBe(true);
    expect(consented({ marketing: true }, "whatsapp", true)).toBe(true);
    expect(consented(null, "sms")).toBe(false);
    expect(consented({ marketing: true, sms: true }, "voice")).toBe(false);
  });
  it("fills the first name", () => {
    expect(fillTemplate("Hi {name}, see you soon", "QA-TEST Priya Sharma")).toBe("Hi QA-TEST, see you soon");
    expect(fillTemplate("Hi {name}", "Ravi")).toBe("Hi Ravi");
    expect(fillTemplate("Hi {{name}} and {{ name }}", "Ravi Kumar")).toBe("Hi Ravi and Ravi");
  });
});
