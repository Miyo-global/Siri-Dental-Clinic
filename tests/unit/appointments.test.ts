import { describe, expect, it } from "vitest";
import { addDays, canMove, freeSlots, isUndo, istAt, istParts, parseHours, slotProblem, time12, weekStart } from "@/lib/crm/appointments";

describe("parseHours", () => {
  it("reads the branch hours text", () => {
    expect(parseHours("9:30 AM to 9:00 PM, all days")).toEqual({ open: 570, close: 1260 });
    expect(parseHours("10 AM - 6 PM")).toEqual({ open: 600, close: 1080 });
  });
  it("falls back to clinic hours for junk", () => {
    expect(parseHours("by appointment")).toEqual({ open: 570, close: 1260 });
    expect(parseHours(null)).toEqual({ open: 570, close: 1260 });
  });
});

describe("IST helpers", () => {
  it("round-trips a day and time", () => {
    const d = istAt("2026-12-10", "10:30");
    expect(d.toISOString()).toBe("2026-12-10T05:00:00.000Z");
    expect(istParts(d)).toEqual({ day: "2026-12-10", time: "10:30" });
  });
  it("finds Monday and adds days across months", () => {
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(time12("14:05")).toBe("2:05 PM");
    expect(time12("00:30")).toBe("12:30 AM");
  });
});

describe("freeSlots", () => {
  const day = "2026-12-10";
  const before = new Date("2026-12-01T00:00:00Z");
  it("lists every half hour inside opening hours", () => {
    const s = freeSlots({ day, open: 570, close: 660, duration: 30, busy: [], now: before });
    expect(s).toEqual(["09:30", "10:00", "10:30"]);
  });
  it("drops slots that overlap a busy visit, keeps touching ones", () => {
    const busy = [{ start: istAt(day, "10:00"), end: istAt(day, "10:30") }];
    expect(freeSlots({ day, open: 570, close: 660, duration: 30, busy, now: before })).toEqual(["09:30", "10:30"]);
    expect(freeSlots({ day, open: 570, close: 660, duration: 60, busy, now: before })).toEqual([]);
  });
  it("allows overlap up to capacity", () => {
    const busy = [{ start: istAt(day, "10:00"), end: istAt(day, "10:30") }];
    expect(freeSlots({ day, open: 600, close: 630, duration: 30, busy, capacity: 2, now: before })).toEqual(["10:00"]);
    expect(freeSlots({ day, open: 600, close: 630, duration: 30, busy, capacity: 0, now: before })).toEqual([]);
  });
  it("hides past slots and respects lead time", () => {
    const now = istAt(day, "09:45");
    expect(freeSlots({ day, open: 570, close: 660, duration: 30, busy: [], now })).toEqual(["10:00", "10:30"]);
    expect(freeSlots({ day, open: 570, close: 660, duration: 30, busy: [], now, leadMinutes: 30 })).toEqual(["10:30"]);
  });
});

describe("slotProblem", () => {
  const base = { day: "2026-12-10", duration: 30, open: 570, close: 1260, now: new Date("2026-12-01T00:00:00Z") };
  it("accepts a time inside hours", () => expect(slotProblem({ ...base, time: "10:00" })).toBeNull());
  it("rejects outside hours, past times, leave and junk", () => {
    expect(slotProblem({ ...base, time: "09:00" })).toMatch(/open 9:30 AM to 9:00 PM/);
    expect(slotProblem({ ...base, time: "20:45" })).toMatch(/open/);
    expect(slotProblem({ ...base, time: "10:00", now: new Date("2026-12-11T00:00:00Z") })).toMatch(/passed/);
    expect(slotProblem({ ...base, time: "10:00", now: new Date("2026-12-11T00:00:00Z"), allowPast: true })).toBeNull();
    expect(slotProblem({ ...base, time: "10:00", onLeave: true })).toMatch(/leave/);
    expect(slotProblem({ ...base, time: "25:00" })).toMatch(/valid time/);
    expect(slotProblem({ ...base, day: "2026-13-01", time: "10:00" })).toMatch(/valid date/);
  });
});

describe("status moves", () => {
  it("follows the visit order", () => {
    expect(canMove("requested", "booked")).toBe(true);
    expect(canMove("booked", "arrived")).toBe(true);
    expect(canMove("arrived", "in_chair")).toBe(true);
    expect(canMove("in_chair", "completed")).toBe(true);
  });
  it("allows undoing a wrong click on the day, and rebooks no-shows only through a new time", () => {
    expect(canMove("arrived", "booked") && isUndo("arrived", "booked")).toBe(true);
    expect(canMove("in_chair", "arrived") && isUndo("in_chair", "arrived")).toBe(true);
    expect(isUndo("booked", "arrived")).toBe(false);
    expect(canMove("no_show", "booked")).toBe(false);
  });
  it("refuses skips and undoing a finished visit", () => {
    expect(canMove("requested", "arrived")).toBe(false);
    expect(canMove("completed", "booked")).toBe(false);
    expect(canMove("cancelled", "booked")).toBe(false);
    expect(canMove("in_chair", "cancelled")).toBe(false);
  });
});
