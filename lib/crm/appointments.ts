// Pure appointment helpers: no DB, safe for client components and tests.
import { istLocalToUtc, utcToIstLocal } from "@/lib/admin/ist";

export const APPT_STATUS = [
  { id: "requested", label: "Requested", tone: "warning", icon: "?" },
  { id: "booked", label: "Booked", tone: "info", icon: "◷" },
  { id: "arrived", label: "Waiting", tone: "warning", icon: "●" },
  { id: "in_chair", label: "In chair", tone: "info", icon: "▶" },
  { id: "completed", label: "Done", tone: "success", icon: "✓" },
  { id: "cancelled", label: "Cancelled", tone: "neutral", icon: "×" },
  { id: "no_show", label: "No-show", tone: "error", icon: "!" },
] as const;
export type ApptStatus = (typeof APPT_STATUS)[number]["id"];
export const APPT_STATUS_IDS = APPT_STATUS.map((s) => s.id) as [ApptStatus, ...ApptStatus[]];
export const apptStatus = (id: string) => APPT_STATUS.find((s) => s.id === id) ?? APPT_STATUS[1];

/** Statuses that hold the doctor's time. Must match the exclusion constraint in drizzle/0005. */
export const HOLDS_TIME: readonly ApptStatus[] = ["requested", "booked", "arrived", "in_chair", "completed"];
/** Still to happen or happening now. */
export const ACTIVE: readonly ApptStatus[] = ["requested", "booked", "arrived", "in_chair"];

// A no-show is rebooked through "Move to another time", which picks a new slot.
const NEXT: Record<ApptStatus, readonly ApptStatus[]> = {
  requested: ["booked", "cancelled"],
  booked: ["arrived", "cancelled", "no_show"],
  arrived: ["in_chair", "completed", "cancelled", "booked"],
  in_chair: ["completed", "arrived"],
  completed: [],
  cancelled: [],
  no_show: [],
};
/** Moves that undo a wrong click on the visit day: un-check-in, and back from the chair to waiting. */
export const isUndo = (from: ApptStatus, to: ApptStatus) => (from === "arrived" && to === "booked") || (from === "in_chair" && to === "arrived");
export const nextStatuses = (from: ApptStatus) => NEXT[from];
export const canMove = (from: ApptStatus, to: ApptStatus) => NEXT[from].includes(to);
export const UNDO_LABEL: Partial<Record<ApptStatus, string>> = { booked: "Undo check-in", arrived: "Back to waiting" };

/** Button text for moving to a status. */
export const MOVE_LABEL: Record<ApptStatus, string> = {
  requested: "Request", booked: "Confirm", arrived: "Check in", in_chair: "Seat in chair",
  completed: "Mark done", cancelled: "Cancel", no_show: "No-show",
};

export const DURATIONS = [15, 30, 45, 60, 90, 120] as const;
export const SLOT_STEP = 30;
export const BOOK_AHEAD_DAYS = 60;

/** Opening hours in minutes after midnight, read from text like "9:30 AM to 9:00 PM, all days". */
export function parseHours(text: string | null | undefined): { open: number; close: number } {
  const fallback = { open: 9 * 60 + 30, close: 21 * 60 };
  const m = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*(?:to|-|–)\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i.exec(text || "");
  if (!m) return fallback;
  const mins = (h: string, mm: string | undefined, ap: string) => ((Number(h) % 12) + (ap.toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(mm || 0);
  const open = mins(m[1]!, m[2], m[3]!), close = mins(m[4]!, m[5], m[6]!);
  return close > open ? { open, close } : fallback;
}

export const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
export const toMins = (t: string) => { const [h, m] = t.split(":").map(Number); return h! * 60 + m!; };

/** "14:30" to "2:30 PM". */
export function time12(t: string): string {
  const m = toMins(t);
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
export const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** UTC instant for an IST day and "HH:MM". */
export const istAt = (day: string, time: string) => istLocalToUtc(`${day}T${time}`);
/** IST "YYYY-MM-DD" and "HH:MM" of an instant. */
export function istParts(d: Date): { day: string; time: string } {
  const l = utcToIstLocal(d);
  return { day: l.slice(0, 10), time: l.slice(11, 16) };
}
export function istDayRange(day: string): { from: Date; to: Date } {
  const from = istAt(day, "00:00");
  return { from, to: new Date(from.getTime() + 864e5) };
}
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
}
/** Monday of the week holding the day. */
export function weekStart(day: string): string {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
}

export type Interval = { start: Date; end: Date };
export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

/**
 * Start times ("HH:MM", IST) on a day where a visit of `duration` minutes fits inside opening hours,
 * is not in the past, and overlaps fewer than `capacity` busy intervals.
 * ponytail: capacity counts any overlap, not true concurrency; fine for 30-minute grids, use a sweep if visits get long and dense.
 */
export function freeSlots(o: {
  day: string; open: number; close: number; duration: number; busy: Interval[]; capacity?: number; step?: number; now?: Date; leadMinutes?: number;
}): string[] {
  const { day, open, close, duration, busy, capacity = 1, step = SLOT_STEP, now = new Date(), leadMinutes = 0 } = o;
  if (capacity < 1) return [];
  const earliest = now.getTime() + leadMinutes * 60000;
  const out: string[] = [];
  for (let m = open; m + duration <= close; m += step) {
    const start = istAt(day, hhmm(m));
    if (start.getTime() < earliest) continue;
    const slot = { start, end: new Date(start.getTime() + duration * 60000) };
    if (busy.filter((b) => overlaps(b, slot)).length < capacity) out.push(hhmm(m));
  }
  return out;
}

/** Why a time cannot be booked, or null when it can. Checks hours and leave; clashes are checked against the database. */
export function slotProblem(o: { day: string; time: string; duration: number; open: number; close: number; onLeave?: boolean; now?: Date; allowPast?: boolean }): string | null {
  if (!isDay(o.day)) return "Pick a valid date.";
  if (!isTime(o.time)) return "Pick a valid time.";
  const start = toMins(o.time);
  if (start < o.open || start + o.duration > o.close) return `The clinic is open ${time12(hhmm(o.open))} to ${time12(hhmm(o.close))}. Pick a time inside those hours.`;
  if (!o.allowPast && istAt(o.day, o.time).getTime() < (o.now ?? new Date()).getTime() - 15 * 60000) return "That time has passed. Pick a later time.";
  if (o.onLeave) return "The doctor is on leave that day. Pick another doctor or day.";
  return null;
}

/** Minutes between two instants, rounded down, never negative. */
export const minutesBetween = (a: Date | string, b: Date | string = new Date()) => Math.max(0, Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 60000));

/** Lead stages that come before a booked consultation, and before a visit. */
export const BEFORE_BOOKED = ["new", "contacted", "qualified"] as const;
export const BEFORE_VISITED = ["new", "contacted", "qualified", "consultation_booked"] as const;

/** "45 min", "2 h 5 min", "3 h". */
export function durationLabel(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
