import { after } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { emit, type CrmEvent } from "./events";
import { selfUrl } from "@/lib/site";
import { statusAfterPayment } from "./invoice";

const { invoices, payments } = schema;

/** Recompute paidPaise from the payments table and set the status. Void and draft invoices keep their status. */
export async function syncInvoicePaid(invoiceId: number): Promise<{ reachedPaid: boolean; paidPaise: number; totalPaise: number; status: string } | null> {
  const [inv] = await db().select({ status: invoices.status, totalPaise: invoices.totalPaise }).from(invoices).where(eq(invoices.id, invoiceId));
  if (!inv) return null;
  const [{ paid }] = await db().select({ paid: sql<number>`coalesce(sum(${payments.amountPaise}), 0)::int` }).from(payments).where(eq(payments.invoiceId, invoiceId));
  const status = inv.status === "void" || inv.status === "draft" ? inv.status : statusAfterPayment(inv.totalPaise, paid);
  await db().update(invoices).set({ paidPaise: paid, status, updatedAt: new Date() }).where(eq(invoices.id, invoiceId));
  return { reachedPaid: status === "paid" && inv.status !== "paid", paidPaise: paid, totalPaise: inv.totalPaise, status };
}

/** Public link to the invoice PDF, used in WhatsApp and email messages. */
export const invoiceShareUrl = (token: string | null | undefined) => (token ? selfUrl(`/api/invoices/share/${token}`) : undefined);

export function emitLater(event: CrmEvent, data: Record<string, unknown>) {
  try { after(() => emit(event, data)); } catch { void emit(event, data); }
}

/**
 * Called by the Razorpay webhook. Idempotent on (method "razorpay", reference):
 * a repeated delivery inserts nothing and returns duplicate: true.
 */
export async function applyRazorpayPayment(input: { invoiceId?: number; invoiceNumber?: string; amountPaise: number; reference: string }):
  Promise<{ ok: true; invoiceId: number; duplicate: boolean; status: string } | { ok: false; error: string }> {
  if (!input.reference) return { ok: false, error: "missing reference" };
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) return { ok: false, error: "bad amount" };
  const where = input.invoiceId ? eq(invoices.id, input.invoiceId) : input.invoiceNumber ? eq(invoices.number, input.invoiceNumber) : null;
  if (!where) return { ok: false, error: "missing invoice" };
  const [inv] = await db().select({ id: invoices.id, number: invoices.number, status: invoices.status, patientId: invoices.patientId, shareToken: invoices.shareToken }).from(invoices).where(where);
  if (!inv) return { ok: false, error: "invoice not found" };
  if (inv.status === "void" || inv.status === "draft") return { ok: false, error: `invoice is ${inv.status}` };

  const inserted = await db().insert(payments).values({ invoiceId: inv.id, amountPaise: input.amountPaise, method: "razorpay", reference: input.reference })
    .onConflictDoNothing({ target: [payments.method, payments.reference] }).returning({ id: payments.id });
  if (!inserted.length) return { ok: true, invoiceId: inv.id, duplicate: true, status: inv.status };

  const r = await syncInvoicePaid(inv.id);
  await audit(null, "invoice.payment", "invoice", inv.id, { method: "razorpay", reference: input.reference, amountPaise: input.amountPaise });
  if (r?.reachedPaid) emitLater("invoice.paid", { id: inv.id, number: inv.number, patientId: inv.patientId, totalPaise: r.totalPaise, paidPaise: r.paidPaise, pdfUrl: invoiceShareUrl(inv.shareToken) });
  return { ok: true, invoiceId: inv.id, duplicate: false, status: r?.status ?? inv.status };
}
