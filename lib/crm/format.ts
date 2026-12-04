const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });

export const rupees = (paise: number) => inr.format((paise || 0) / 100);

/** "1,234.50" or "1234.5" typed by staff, to integer paise. Returns NaN for junk. */
export function toPaise(v: string | number | null | undefined): number {
  if (v == null || v === "") return 0;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[,\s₹]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

/** Indian numbers to E.164. Keeps other countries that already start with +. Returns null when it cannot be a phone. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  const digits = t.replace(/\D/g, "");
  if (t.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) return `+${digits}`;
  return null;
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

export const LEAD_SOURCES = [
  { id: "website", label: "Website form" },
  { id: "booking_widget", label: "Booking widget" },
  { id: "chatbot", label: "Website chatbot" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "whatsapp_ads", label: "WhatsApp ads" },
  { id: "voice_agent", label: "AI voice agent" },
  { id: "phone", label: "Phone call" },
  { id: "google_business", label: "Google Business Profile" },
  { id: "google_search", label: "Google search / SEO" },
  { id: "google_ads", label: "Google ads" },
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "youtube", label: "YouTube" },
  { id: "practo", label: "Practo" },
  { id: "justdial", label: "Justdial" },
  { id: "listing_other", label: "Other listing" },
  { id: "referral_patient", label: "Referral: patient" },
  { id: "referral_doctor", label: "Referral: doctor" },
  { id: "walk_in", label: "Walk-in" },
  { id: "campaign", label: "Campaign" },
  { id: "camp", label: "Dental camp" },
  { id: "other", label: "Other" },
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number]["id"];
export const SOURCE_IDS = LEAD_SOURCES.map((s) => s.id) as [LeadSource, ...LeadSource[]];
export const sourceLabel = (id: string | null | undefined) => LEAD_SOURCES.find((s) => s.id === id)?.label ?? id ?? "Unknown";

export const LEAD_STAGES = [
  { id: "new", label: "New", tone: "info" },
  { id: "contacted", label: "Contacted", tone: "neutral" },
  { id: "qualified", label: "Qualified", tone: "warning" },
  { id: "consultation_booked", label: "Consultation booked", tone: "success" },
  { id: "visited", label: "Visited", tone: "success" },
  { id: "won", label: "Won", tone: "success" },
  { id: "lost", label: "Lost", tone: "error" },
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number]["id"];
export const stageLabel = (id: string) => LEAD_STAGES.find((s) => s.id === id)?.label ?? id;

/** "45 min", "3 h 10 min", "2 days": how long a lead waited for the first reply. */
export function responseTime(from: Date, to: Date): string {
  const min = Math.max(0, Math.round((to.getTime() - from.getTime()) / 60000));
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  return `${Math.round(min / 1440)} days`;
}
