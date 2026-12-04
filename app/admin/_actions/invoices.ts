"use server";

import { randomBytes } from "node:crypto";
import { and, eq, like, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { act, UserError } from "@/lib/admin/guard";
import { istLocalToUtc, istDayKey } from "@/lib/admin/ist";
import { toPaise } from "@/lib/crm/format";
import { balance, computeTotals, financialYear, formatInvoiceNumber, invoiceFormSchema, PAY_METHODS } from "@/lib/crm/invoice";
import { emitLater, invoiceShareUrl, syncInvoicePaid } from "@/lib/crm/payments";
import { getClinic } from "@/lib/crm/invoice-render";

const { invoices, patients, payments } = schema;
const idSchema = z.coerce.number().int().positive();
const isUnique = (e: unknown) => {
  const x = e as { code?: string; cause?: { code?: string } };
  return (x?.code ?? x?.cause?.code) === "23505";
};
const newToken = () => randomBytes(24).toString("base64url");

/** Parse the editor form, check the patient, recompute totals on the server. */
async function parseForm(fd: FormData) {
  let items: unknown;
  try { items = JSON.parse(String(fd.get("items") ?? "[]")); } catch { throw new UserError("The line items could not be read. Reload and try again."); }
  const f = invoiceFormSchema.parse({ ...Object.fromEntries(fd.entries()), items });
  const [p] = await db().select({ id: patients.id }).from(patients).where(eq(patients.id, f.patientId));
  if (!p) throw new UserError("That patient no longer exists.");
  const t = computeTotals(f.items);
  return { f, values: {
    patientId: f.patientId, issueDate: f.issueDate, dueDate: f.dueDate, notes: f.notes,
    items: f.items, subtotalPaise: t.subtotalPaise, discountPaise: t.discountPaise, taxPaise: t.taxPaise, totalPaise: t.totalPaise,
  } };
}

async function upsertDraft(fd: FormData, s: { userId: string; email: string }): Promise<number> {
  const { f, values } = await parseForm(fd);
  if (f.id) {
    const [row] = await db().update(invoices).set({ ...values, updatedAt: new Date() })
      .where(and(eq(invoices.id, f.id), eq(invoices.status, "draft"))).returning({ id: invoices.id });
    if (!row) throw new UserError("Only draft invoices can be edited.");
    await audit(s, "invoice.update", "invoice", row.id, { totalPaise: values.totalPaise, lines: values.items.length });
    return row.id;
  }
  const [row] = await db().insert(invoices).values({ ...values, number: `DRAFT-${randomBytes(6).toString("hex")}`, status: "draft", createdBy: s.userId })
    .returning({ id: invoices.id });
  await audit(s, "invoice.create", "invoice", row.id, { patientId: values.patientId, totalPaise: values.totalPaise });
  return row.id;
}

export async function saveDraft(fd: FormData) {
  return act("invoices.edit", async (s) => ({ id: await upsertDraft(fd, s) }));
}

/** With line items in the form: save then issue. With only an id: issue an existing draft. */
export async function issueInvoice(fd: FormData) {
  return act("invoices.edit", async (s) => {
    const id = fd.has("items") ? await upsertDraft(fd, s) : idSchema.parse(fd.get("id"));
    const [inv] = await db().select().from(invoices).where(eq(invoices.id, id));
    if (!inv) throw new UserError("Invoice not found.");
    if (inv.status !== "draft") throw new UserError("This invoice is already issued.");
    if (!inv.items.length || inv.totalPaise <= 0) throw new UserError("Add at least one line with an amount before issuing.");
    const { invoicePrefix } = await getClinic();
    const fy = financialYear(inv.issueDate);
    const stem = `${invoicePrefix}/${fy}/`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(invoices).where(like(invoices.number, `${stem}%`));
      const number = formatInvoiceNumber(invoicePrefix, fy, n + 1 + attempt);
      try {
        const [row] = await db().update(invoices).set({ number, status: "issued", shareToken: inv.shareToken ?? newToken(), updatedAt: new Date() })
          .where(and(eq(invoices.id, id), eq(invoices.status, "draft"))).returning({ id: invoices.id, number: invoices.number, shareToken: invoices.shareToken });
        if (!row) throw new UserError("This invoice is already issued.");
        await audit(s, "invoice.issue", "invoice", id, { number });
        emitLater("invoice.created", { id, number, patientId: inv.patientId, issueDate: inv.issueDate, dueDate: inv.dueDate, totalPaise: inv.totalPaise, pdfUrl: invoiceShareUrl(row.shareToken) });
        return { id, number };
      } catch (e) {
        if (!isUnique(e) || attempt === 2) throw e;
      }
    }
    throw new UserError("Could not assign an invoice number. Please try again.");
  });
}

const paymentSchema = z.object({
  invoiceId: idSchema,
  amount: z.string().trim().min(1, "Enter the amount."),
  method: z.enum(PAY_METHODS.map((m) => m.id) as [string, ...string[]], { error: "Choose how it was paid." }),
  reference: z.string().trim().max(120).optional().transform((v) => v || null),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the payment date."),
  kind: z.enum(["payment", "deposit"]).optional().default("payment"),
});

export async function recordPayment(fd: FormData) {
  return act("invoices.edit", async (s) => {
    const f = paymentSchema.parse(Object.fromEntries(fd.entries()));
    const amountPaise = toPaise(f.amount);
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw new UserError("Enter an amount more than zero.", "amount");
    if (f.date > istDayKey(new Date())) throw new UserError("The payment date cannot be in the future.", "date");
    const [inv] = await db().select().from(invoices).where(eq(invoices.id, f.invoiceId));
    if (!inv) throw new UserError("Invoice not found.");
    if (inv.status !== "issued" && inv.status !== "partially_paid") throw new UserError(inv.status === "paid" ? "This invoice is already paid in full." : "Payments can only be recorded on issued invoices.");
    const due = balance(inv.totalPaise, inv.paidPaise);
    if (amountPaise > due) throw new UserError("That is more than the balance due.", "amount");
    try {
      await db().insert(payments).values({ invoiceId: inv.id, amountPaise, kind: f.kind, method: f.method, reference: f.reference, paidAt: istLocalToUtc(`${f.date}T12:00`), recordedBy: s.userId });
    } catch (e) {
      if (isUnique(e)) throw new UserError("A payment with this method and reference is already recorded.");
      throw e;
    }
    const r = await syncInvoicePaid(inv.id);
    await audit(s, "invoice.payment", "invoice", inv.id, { amountPaise, method: f.method, reference: f.reference });
    if (r?.reachedPaid) emitLater("invoice.paid", { id: inv.id, number: inv.number, patientId: inv.patientId, totalPaise: r.totalPaise, paidPaise: r.paidPaise, pdfUrl: invoiceShareUrl(inv.shareToken) });
  });
}

export async function voidInvoice(fd: FormData) {
  return act("invoices.void", async (s) => {
    const id = idSchema.parse(fd.get("id"));
    const reason = z.string().trim().min(3, "Give a reason for voiding.").max(500).parse(String(fd.get("reason") ?? ""));
    const [inv] = await db().select({ status: invoices.status, notes: invoices.notes, number: invoices.number, patientId: invoices.patientId, paidPaise: invoices.paidPaise }).from(invoices).where(eq(invoices.id, id));
    if (!inv) throw new UserError("Invoice not found.");
    if (inv.status === "void") throw new UserError("This invoice is already void.");
    const notes = [inv.notes, `Voided: ${reason}`].filter(Boolean).join("\n");
    await db().update(invoices).set({ status: "void", notes, updatedAt: new Date() }).where(eq(invoices.id, id));
    await audit(s, "invoice.void", "invoice", id, { reason, previousStatus: inv.status, paidPaise: inv.paidPaise });
  });
}

/** Refund part or all of what was paid. Stored as a negative payment so the paid total and status stay correct. */
export async function refundPayment(fd: FormData) {
  return act("invoices.void", async (s) => {
    const f = z.object({ invoiceId: idSchema, amount: z.string().trim().min(1, "Enter the amount."), method: z.enum(PAY_METHODS.map((m) => m.id) as [string, ...string[]]), reason: z.string().trim().min(3, "Give a reason.").max(300) }).parse(Object.fromEntries(fd.entries()));
    const amountPaise = toPaise(f.amount);
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw new UserError("Enter an amount more than zero.", "amount");
    const [inv] = await db().select().from(invoices).where(eq(invoices.id, f.invoiceId));
    if (!inv) throw new UserError("Invoice not found.");
    if (amountPaise > inv.paidPaise) throw new UserError("You cannot refund more than was paid.", "amount");
    await db().insert(payments).values({ invoiceId: inv.id, amountPaise: -amountPaise, kind: "refund", method: f.method, reference: `refund:${Date.now()}`, recordedBy: s.userId });
    await syncInvoicePaid(inv.id);
    await audit(s, "invoice.refund", "invoice", inv.id, { amountPaise, method: f.method, reason: f.reason });
  });
}
