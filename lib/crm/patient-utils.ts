// Pure patient helpers. No DB import, so unit tests run without DATABASE_URL.

export const patientCode = (n: number) => `SD-${String(Math.max(1, Math.trunc(n))).padStart(5, "0")}`;

/** Whole years from a YYYY-MM-DD date of birth. Null for missing, invalid or future dates. */
export function ageFromDob(dob: string | null | undefined, now = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob ?? "");
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < mo || (now.getUTCMonth() + 1 === mo && now.getUTCDate() < d)) age--;
  return age >= 0 && age < 130 ? age : null;
}

/** FDI two-digit tooth numbers: permanent 11-48, deciduous 51-85. */
export function isFdiTooth(n: number): boolean {
  const q = Math.floor(n / 10), t = n % 10;
  return (q >= 1 && q <= 4 && t >= 1 && t <= 8) || (q >= 5 && q <= 8 && t >= 1 && t <= 5);
}

/** "11, 12 21;46" to sorted unique valid FDI numbers. Junk is dropped. */
export function parseTeeth(raw: string | null | undefined): number[] {
  const out = new Set<number>();
  for (const part of (raw ?? "").split(/[\s,;/]+/)) {
    if (!/^\d{2}$/.test(part)) continue;
    const n = Number(part);
    if (isFdiTooth(n)) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

/** Chart order as seen facing the patient: upper right to upper left, lower right to lower left. */
export const FDI_UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const FDI_LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

export function parseTags(raw: string | null | undefined): string[] {
  const out = new Set<string>();
  for (const t of (raw ?? "").split(",")) {
    const v = t.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 40);
    if (v) out.add(v);
  }
  return [...out].slice(0, 20);
}

export const PLAN_STATUSES = [
  { id: "proposed", label: "Proposed", tone: "info" },
  { id: "accepted", label: "Accepted", tone: "warning" },
  { id: "in_progress", label: "In progress", tone: "warning" },
  { id: "done", label: "Done", tone: "success" },
  { id: "cancelled", label: "Cancelled", tone: "neutral" },
] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number]["id"];
export const PLAN_STATUS_IDS = PLAN_STATUSES.map((s) => s.id) as [PlanStatus, ...PlanStatus[]];
export const OPEN_PLAN: readonly PlanStatus[] = ["proposed", "accepted", "in_progress"];
export const planStatusLabel = (id: string) => PLAN_STATUSES.find((s) => s.id === id)?.label ?? id;

export const openPlanTotal = (items: { status: string; pricePaise: number }[]) =>
  items.reduce((sum, i) => sum + ((OPEN_PLAN as readonly string[]).includes(i.status) ? i.pricePaise : 0), 0);

export const NOTE_KINDS = [
  { id: "clinical", label: "Clinical note" },
  { id: "prescription", label: "Prescription" },
  { id: "general", label: "General note" },
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number]["id"];
/** Note kinds whose body only clinicians (patients.clinical) may read. */
export const RESTRICTED_NOTE_KINDS: readonly string[] = ["clinical", "prescription"];

export const GENDERS = [
  { id: "female", label: "Female" },
  { id: "male", label: "Male" },
  { id: "other", label: "Other" },
] as const;
export const genderShort = (g: string | null | undefined) => (g ? g[0]!.toUpperCase() : "");

/** Digits for a wa.me link from an E.164 phone. */
export const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

export const TREATMENT_CATEGORIES = [
  "General", "Endodontics", "Prosthodontics", "Oral surgery", "Orthodontics", "Pediatric", "Periodontics", "Cosmetic", "Diagnostics",
] as const;
export const GST_RATES = [0, 5, 12, 18, 28] as const;

/** Settings key "clinic". The invoice builder reads exactly these field names. */
export type ClinicDetails = {
  name: string; legalName: string; gstin: string; address: string; phone: string; email: string; invoicePrefix: string; invoiceFooter: string; upiId?: string;
};
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
