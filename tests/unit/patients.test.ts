import { describe, expect, it } from "vitest";
import { ageFromDob, FDI_LOWER, FDI_UPPER, openPlanTotal, parseTags, parseTeeth, patientCode, waLink } from "@/lib/crm/patient-utils";

describe("patient helpers", () => {
  it("formats codes", () => {
    expect(patientCode(1)).toBe("SD-00001");
    expect(patientCode(12345)).toBe("SD-12345");
    expect(patientCode(123456)).toBe("SD-123456");
  });

  it("computes age from dob", () => {
    const now = new Date(Date.UTC(2026, 11, 4));
    expect(ageFromDob("1990-12-04", now)).toBe(36);
    expect(ageFromDob("1990-12-05", now)).toBe(35);
    expect(ageFromDob("2027-01-01", now)).toBeNull();
    expect(ageFromDob("2001-02-30", now)).toBeNull();
    expect(ageFromDob("", now)).toBeNull();
    expect(ageFromDob(null, now)).toBeNull();
  });

  it("parses FDI teeth", () => {
    expect(parseTeeth("21, 11;11 36/48")).toEqual([11, 21, 36, 48]);
    expect(parseTeeth("19 10 49 99 55 86 abc 1")).toEqual([55]);
    expect(parseTeeth(undefined)).toEqual([]);
    expect(new Set([...FDI_UPPER, ...FDI_LOWER]).size).toBe(32);
  });

  it("parses tags and sums open plan items", () => {
    expect(parseTags(" VIP, ortho ,vip,, Smile  Design")).toEqual(["vip", "ortho", "smile design"]);
    expect(openPlanTotal([
      { status: "proposed", pricePaise: 100 }, { status: "in_progress", pricePaise: 50 },
      { status: "done", pricePaise: 1000 }, { status: "cancelled", pricePaise: 1000 },
    ])).toBe(150);
    expect(waLink("+919876543210")).toBe("https://wa.me/919876543210");
  });
});
