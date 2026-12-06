import { after } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { emit, type CrmEvent } from "./events";
import { selfUrl } from "@/lib/site";

const { invoices, payments } = schema;

/**
 * Recompute paidPaise from the payments table and set the status in one statement, so a void or
 * a second payment landing at the same moment cannot be overwritten. Void and draft keep their status.
 */
export async function syncInvoicePaid(invoiceId: number): Promise<{ reachedPaid: boolean; paidPaise: number; totalPaise: number; status: string } | null> {
  const res = await db().execute(sql`
    with p as (select coalesce(sum(amount_paise), 0)::int as paid from payments where invoice_id = ${invoiceId}),
         prev as (select status::text as status from invoices where id = ${invoiceId})
    update invoices i set paid_paise = p.paid, updated_at = now(),
      status = case when i.status in ('void', 'draft') then i.status
                    when p.paid >= i.total_paise then 'paid'::invoice_status
                    when p.paid > 0 then 'partially_paid'::invoice_status
                    else 'issued'::invoice_status end
    from p, prev where i.id = ${invoiceId}
    returning i.status::text as status, i.paid_paise as paid, i.total_paise as total, prev.status as prev`);
  const rows = (res as unknown as { rows?: { status: string; paid: number; total: number; prev: string }[] }).rows ?? [];
  const r = rows[0];
  if (!r) return null;
  return { reachedPaid: r.status === "paid" && r.prev !== "paid", paidPaise: Number(r.paid), totalPaise: Number(r.total), status: r.status };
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
