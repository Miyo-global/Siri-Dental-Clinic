import { describe, expect, it } from "vitest";
import { addMonths, dueState, formQuestions, latestPerTooth, lowStock, normSurfaces, phaseTotals } from "@/lib/crm/clinical";

describe("clinical helpers", () => {
  it("normalises surfaces", () => {
    expect(normSurfaces("do x m")).toBe("MOD");
    expect(normSurfaces("")).toBeNull();
    expect(normSurfaces("zz")).toBeNull();
  });
  it("keeps the latest finding per tooth", () => {
    const a = new Date("2026-01-01"), b = new Date("2026-02-01");
    const m = latestPerTooth([{ id: 1, tooth: 16, createdAt: b, c: "x" }, { id: 2, tooth: 16, createdAt: a, c: "y" }, { id: 3, tooth: 11, createdAt: a, c: "z" }]);
    expect(m.get(16)?.id).toBe(1);
    expect(m.size).toBe(2);
  });
  it("sums open plan items per phase", () => {
    expect(phaseTotals([{ phase: 2, pricePaise: 100, status: "proposed" }, { phase: 1, pricePaise: 50, status: "done" }, { phase: 2, pricePaise: 5, status: "cancelled" }]))
      .toEqual([{ phase: 1, paise: 50 }, { phase: 2, paise: 100 }]);
  });
  it("adds months and clamps the day", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-08-15", 6)).toBe("2027-02-15");
  });
  it("labels due dates", () => {
    expect(dueState("2026-12-11", "2026-12-12")).toBe("overdue");
    expect(dueState("2026-12-12", "2026-12-12")).toBe("today");
    expect(dueState("2026-12-13", "2026-12-12")).toBe("upcoming");
  });
  it("finds intake questions and low stock", () => {
    expect(formQuestions("Intro\nDo you have diabetes?\n  Any allergies? ")).toEqual(["Do you have diabetes?", "Any allergies?"]);
    expect(lowStock({ qty: 2, minQty: 2 })).toBe(true);
    expect(lowStock({ qty: 0, minQty: 0 })).toBe(false);
  });
});
