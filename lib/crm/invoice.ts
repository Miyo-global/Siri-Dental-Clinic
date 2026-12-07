import { z } from "zod";
import type { InvoiceItem } from "@/lib/db/schema";

// Pure invoice maths. No DB import: used by the editor on the client and by tests.

export type { InvoiceItem };
export const GST_RATES = [0, 5, 12, 18, 28] as const;
export const PAY_METHODS = [
  { id: "cash", label: "Cash" },
  { id: "upi", label: "UPI" },
  { id: "card", label: "Card" },
  { id: "bank", label: "Bank transfer" },
  { id: "razorpay", label: "Razorpay" },
] as const;
export const payMethodLabel = (id: string) => PAY_METHODS.find((m) => m.id === id)?.label ?? id;

export const INVOICE_STATUS = {
  draft: { label: "Draft", tone: "neutral", icon: "○" },
  issued: { label: "Issued", tone: "info", icon: "●" },
  partially_paid: { label: "Partly paid", tone: "warning", icon: "◐" },
  paid: { label: "Paid", tone: "success", icon: "✓" },
  void: { label: "Void", tone: "error", icon: "×" },
} as const;
export type InvoiceStatus = keyof typeof INVOICE_STATUS;

export type Line = InvoiceItem & { gross: number; discount: number; taxable: number; tax: number; total: number };
export type Totals = { lines: Line[]; subtotalPaise: number; discountPaise: number; taxPaise: number; totalPaise: number };

/** Integer paise throughout. Positive values only, so Math.round is round half up. */
export function computeTotals(items: InvoiceItem[]): Totals {
  const lines = items.map((it) => {
    if (!(it.qty > 0)) throw new Error("Quantity must be more than zero.");
    const rate = it.gstRate ?? 0;
    if (!(GST_RATES as readonly number[]).includes(rate)) throw new Error("GST rate must be 0, 5, 12, 18 or 28.");
    const qtyHundredths = Math.round(it.qty * 100);
    const gross = Math.round((qtyHundredths * Math.max(0, Math.round(it.unitPaise))) / 100);
    const discount = Math.min(gross, Math.max(0, Math.round(it.discountPaise ?? 0)));
    const taxable = gross - discount;
    const tax = Math.round((taxable * rate) / 100);
    return { ...it, gross, discount, taxable, tax, total: taxable + tax };
  });
  const sum = (k: "gross" | "discount" | "tax" | "total") => lines.reduce((a, l) => a + l[k], 0);
  return { lines, subtotalPaise: sum("gross"), discountPaise: sum("discount"), taxPaise: sum("tax"), totalPaise: sum("total") };
}

/** SAC for dental services (heading 9993, human health). Used when a line has no code of its own. */
export const DENTAL_SAC = "999312";

export type GstRow = { rate: number; taxable: number; cgst: number; sgst: number; tax: number };
/**
 * GST summary by rate. Dental care is delivered at the clinic, so the place of supply is the clinic's
 * own state and the tax is always split into CGST and SGST (no IGST). Odd paise go to SGST.
 */
export function gstSummary(lines: Pick<Line, "gstRate" | "taxable" | "tax">[]): GstRow[] {
  const by = new Map<number, GstRow>();
  for (const l of lines) {
    const rate = l.gstRate ?? 0;
    const r = by.get(rate) ?? { rate, taxable: 0, cgst: 0, sgst: 0, tax: 0 };
    r.taxable += l.taxable; r.tax += l.tax;
    by.set(rate, r);
  }
  return [...by.values()].sort((a, b) => a.rate - b.rate).map((r) => ({ ...r, cgst: Math.floor(r.tax / 2), sgst: r.tax - Math.floor(r.tax / 2) }));
}

export const balance = (totalPaise: number, paidPaise: number) => Math.max(0, totalPaise - paidPaise);

export function statusAfterPayment(totalPaise: number, paidPaise: number): "paid" | "partially_paid" | "issued" {
  if (paidPaise >= totalPaise) return "paid";
  return paidPaise > 0 ? "partially_paid" : "issued";
}

/** Indian financial year (April to March) of a calendar date, read in IST. "2026-27". */
export function financialYear(date: Date | string): string {
  const key = typeof date === "string" ? date.slice(0, 10) : new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);
  const [y, m] = key.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export const formatInvoiceNumber = (prefix: string, fy: string, seq: number) => `${prefix}/${fy}/${String(seq).padStart(4, "0")}`;

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function below100(n: number): string {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}
function below1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? below100(r) : ""].filter(Boolean).join(" ");
}
/** Indian grouping: crore, lakh, thousand, hundred. Above 99 crore the crore part recurses. */
function indianWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  if (crore) parts.push(`${indianWords(crore)} Crore`);
  const lakh = Math.floor((n % 1e7) / 1e5);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  const thousand = Math.floor((n % 1e5) / 1000);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  const rest = n % 1000;
  if (rest) parts.push(below1000(rest));
  return parts.join(" ");
}

export function amountInWords(paise: number): string {
  const p = Math.max(0, Math.round(paise));
  const r = Math.floor(p / 100), ps = p % 100;
  return `Rupees ${indianWords(r)}${ps ? ` and ${below100(ps)} Paise` : ""} Only`;
}

const twoDecimals = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.");

export const invoiceItemSchema = z.object({
  description: z.string().trim().min(1, "Each line needs a description.").max(300, "Keep line descriptions under 300 characters."),
  qty: z.coerce.number().positive("Quantity must be more than zero.").max(10000).refine(twoDecimals, "Quantity can have at most 2 decimal places."),
  unitPaise: z.coerce.number().int().min(0, "Price cannot be negative.").max(1_000_000_000),
  discountPaise: z.coerce.number().int().min(0, "Discount cannot be negative.").default(0),
  gstRate: z.coerce.number().refine((r) => (GST_RATES as readonly number[]).includes(r), "GST rate must be 0, 5, 12, 18 or 28.").default(0),
  treatmentId: z.coerce.number().int().positive().optional(),
  hsnSac: z.string().trim().regex(/^(\d{4,8})?$/, "HSN/SAC is 4 to 8 digits, for example 999312.").optional().transform((v) => v || DENTAL_SAC),
});

export const invoiceFormSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  patientId: z.coerce.number({ error: "Choose a patient." }).int().positive("Choose a patient."),
  issueDate: isoDate,
  dueDate: z.union([isoDate, z.literal("")]).optional().transform((v) => v || null),
  notes: z.string().trim().max(2000).optional().transform((v) => v || null),
  items: z.array(invoiceItemSchema).min(1, "Add at least one line item.").max(100, "Up to 100 lines per invoice."),
}).refine((v) => !v.dueDate || v.dueDate >= v.issueDate, { message: "Due date cannot be before the issue date.", path: ["dueDate"] });
export type InvoiceForm = z.infer<typeof invoiceFormSchema>;

/** UPI deep link (NPCI spec). Any UPI app opens it with the amount filled in. */
export function upiLink(o: { pa: string; pn: string; paise: number; note: string }): string {
  const p = new URLSearchParams({ pa: o.pa, pn: o.pn, am: (o.paise / 100).toFixed(2), cu: "INR", tn: o.note });
  return `upi://pay?${p.toString().replace(/\+/g, "%20")}`;
}
