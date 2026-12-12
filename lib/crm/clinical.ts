// Pure clinical and clinic-operations helpers. No DB import, so unit tests run without DATABASE_URL.

/** Child (deciduous) chart order, facing the patient. */
export const FDI_CHILD_UPPER = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
export const FDI_CHILD_LOWER = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

export const TOOTH_CONDITIONS = [
  { id: "healthy", label: "Healthy", short: "" },
  { id: "caries", label: "Caries", short: "C" },
  { id: "filled", label: "Filled", short: "F" },
  { id: "rct", label: "Root canal treated", short: "RCT" },
  { id: "crown", label: "Crown", short: "Cr" },
  { id: "bridge", label: "Bridge", short: "Br" },
  { id: "implant", label: "Implant", short: "Im" },
  { id: "missing", label: "Missing", short: "M" },
  { id: "extract", label: "To extract", short: "X" },
  { id: "fracture", label: "Fractured", short: "Fr" },
  { id: "mobile", label: "Mobile", short: "Mo" },
  { id: "impacted", label: "Impacted", short: "Ip" },
  { id: "sealant", label: "Sealant", short: "S" },
] as const;
export type ToothCondition = (typeof TOOTH_CONDITIONS)[number]["id"];
export const TOOTH_CONDITION_IDS = TOOTH_CONDITIONS.map((c) => c.id) as [ToothCondition, ...ToothCondition[]];
export const conditionLabel = (id: string) => TOOTH_CONDITIONS.find((c) => c.id === id)?.label ?? id;
export const SURFACES = [
  { id: "M", label: "Mesial" }, { id: "O", label: "Occlusal / incisal" }, { id: "D", label: "Distal" },
  { id: "B", label: "Buccal / labial" }, { id: "L", label: "Lingual / palatal" },
] as const;

/** Keeps only valid surface letters, in chart order, no repeats: "do x m" -> "MOD". */
export function normSurfaces(raw: string | null | undefined): string | null {
  const up = (raw ?? "").toUpperCase();
  const out = SURFACES.map((s) => s.id).filter((s) => up.includes(s)).join("");
  return out || null;
}

/** Latest finding per tooth. Rows may come in any order. */
export function latestPerTooth<T extends { tooth: number; createdAt: Date; id: number }>(rows: T[]): Map<number, T> {
  const m = new Map<number, T>();
  for (const r of rows) {
    const cur = m.get(r.tooth);
    if (!cur || r.createdAt > cur.createdAt || (+r.createdAt === +cur.createdAt && r.id > cur.id)) m.set(r.tooth, r);
  }
  return m;
}

/** Plan phases: sum of open items per phase, in phase order. */
export function phaseTotals(items: { phase: number; pricePaise: number; status: string }[]) {
  const m = new Map<number, number>();
  for (const i of items) if (i.status !== "cancelled") m.set(i.phase, (m.get(i.phase) ?? 0) + i.pricePaise);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([phase, paise]) => ({ phase, paise }));
}

export const RECALL_REASONS = ["Six-month check-up", "Scaling and polishing", "Review after treatment", "Orthodontic adjustment", "Implant review", "Other"] as const;
export const RECALL_STATUSES = [
  { id: "due", label: "Due" }, { id: "contacted", label: "Contacted" }, { id: "booked", label: "Booked" },
  { id: "done", label: "Done" }, { id: "skipped", label: "Skipped" },
] as const;
export const RECALL_STATUS_IDS = ["due", "contacted", "booked", "done", "skipped"] as const;

/** YYYY-MM-DD plus whole months, clamped to the month's last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const first = new Date(Date.UTC(y!, m! - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d!, last));
  return first.toISOString().slice(0, 10);
}

/** Overdue / today / upcoming, given today's IST date. */
export const dueState = (dueOn: string, today: string) => (dueOn < today ? "overdue" : dueOn === today ? "today" : "upcoming");

export const LAB_STATUSES = [
  { id: "sent", label: "Sent to lab" }, { id: "received", label: "Received" }, { id: "fitted", label: "Fitted" },
  { id: "redo", label: "Sent back for redo" }, { id: "cancelled", label: "Cancelled" },
] as const;
export const LAB_STATUS_IDS = ["sent", "received", "fitted", "redo", "cancelled"] as const;

export const EXPENSE_CATEGORIES = ["Rent", "Salaries", "Lab fees", "Dental supplies", "Equipment", "Utilities", "Marketing", "Maintenance", "Software", "Other"] as const;
export const REVIEW_SOURCES = [{ id: "google", label: "Google" }, { id: "practo", label: "Practo" }, { id: "justdial", label: "Justdial" }, { id: "facebook", label: "Facebook" }, { id: "in_clinic", label: "In clinic" }] as const;
export const REVIEW_STATUSES = [{ id: "new", label: "New" }, { id: "replied", label: "Replied" }, { id: "follow_up", label: "Needs follow-up" }] as const;

export const FORM_KINDS = [{ id: "consent", label: "Consent" }, { id: "intake", label: "Medical history / intake" }] as const;

/** Intake questions are the template body's lines that end in "?". */
export const formQuestions = (body: string) => body.split("\n").map((l) => l.trim()).filter((l) => l.endsWith("?"));

/** Low stock: at or below the minimum, when a minimum is set. */
export const lowStock = (i: { qty: number; minQty: number }) => i.minQty > 0 && i.qty <= i.minQty;
