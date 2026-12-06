import { describe, expect, it } from "vitest";
import { formatIst, formatIstDate } from "@/lib/admin/ist";

describe("IST formatting", () => {
  it("formats the same everywhere", () => {
    expect(formatIst("2026-12-06T17:00:00Z")).toBe("6 Dec 2026, 10:30 pm IST");
    expect(formatIst("2026-12-31T18:45:00Z")).toBe("1 Jan 2027, 12:15 am IST");
    expect(formatIst("2026-06-01T06:30:00Z")).toBe("1 Jun 2026, 12:00 pm IST");
    expect(formatIstDate("2026-12-31T18:45:00Z")).toBe("1 Jan 2027");
    expect(formatIst(null)).toBe("");
  });
});
