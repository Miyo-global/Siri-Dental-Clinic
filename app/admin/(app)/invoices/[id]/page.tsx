import { Fragment } from "react";
import QRCode from "qrcode";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/permissions";
import { requireStaff, pgId } from "@/lib/admin/guard";
import { canSeePatient } from "@/lib/crm/scope";

import { formatIst, istDayKey } from "@/lib/admin/ist";
import { selfUrl } from "@/lib/site";
import { rupees } from "@/lib/crm/format";
import { PAY_METHODS, upiLink } from "@/lib/crm/invoice";
import { loadInvoiceView } from "@/lib/crm/invoice-render";
import { issueInvoice, recordPayment, refundPayment, voidInvoice } from "../../../_actions/invoices";
import { ActionForm } from "../../../_components/ActionForm";
import { Denied, PageHead, Pill } from "../../../_components/ui";
import { InvoiceStatusPill } from "../StatusPill";
import { InvoiceToolbar } from "./InvoiceToolbar";
import css from "../invoices.module.css";

export const metadata = { title: "Invoice", robots: { index: false, follow: false } };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "invoices.view")) return <Denied what="invoices" />;
  const id = pgId((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const v = await loadInvoiceView(id);
  if (!v) notFound();
  if (!(await canSeePatient(s, v.patient.id))) return <Denied what="this invoice" />;
  const canEdit = can(s.role, "invoices.edit");
  const isDraft = v.status === "draft";
  const payable = canEdit && (v.status === "issued" || v.status === "partially_paid");
  const upi = v.clinic.upiId && payable && v.balancePaise > 0
    ? { svg: await QRCode.toString(upiLink({ pa: v.clinic.upiId, pn: v.clinic.name, paise: v.balancePaise, note: v.number }), { type: "svg", margin: 1, width: 132 }) }
    : null;
  const shareUrl = v.shareToken && !isDraft && v.status !== "void" ? selfUrl(`/api/invoices/share/${v.shareToken}`) : null;

  return (
    <>
      <div className="no-print">
        <PageHead
          eyebrow="Billing"
          title={isDraft ? "Draft invoice" : `Invoice ${v.number}`}
          sub={<InvoiceStatusPill status={v.status} />}
          actions={<>
            <Link className="btn ghost" href="/admin/invoices">All invoices</Link>
            {isDraft && canEdit && <Link className="btn" href={`/admin/invoices/${id}/edit`}>Edit</Link>}
            {isDraft && canEdit && (
              <ActionForm action={issueInvoice} success="Invoice issued." confirm="Issue this invoice? It gets a number and can no longer be edited." className="inline">
                <input type="hidden" name="id" value={id} />
                <button className="btn primary">Issue invoice</button>
              </ActionForm>
            )}
          </>}
        />
        <InvoiceToolbar id={id} fileBase={v.fileBase} shareUrl={shareUrl} phone={v.patient.phone} email={v.patient.email} patientName={v.patient.name} number={v.number} total={rupees(v.totalPaise)} />
      </div>

      <article className={`card ${css.doc}`} aria-label="Invoice">
        <header className={css.head}>
          <div>
            <h2 className={css.clinic}>{v.clinic.name}</h2>
            {v.clinic.legalName !== v.clinic.name && <p className={css.muted}>{v.clinic.legalName}</p>}
            <p className={css.muted}>{v.clinic.address}</p>
            <p className={css.muted}>{[v.clinic.phone, v.clinic.email].filter(Boolean).join(" | ")}</p>
            {v.clinic.gstin && <p><strong>GSTIN: {v.clinic.gstin}</strong></p>}
          </div>
          <div>
            <p className="eyebrow">Tax invoice</p>
            <dl className={css.meta}>
              <dt>Invoice no.</dt><dd>{v.number}</dd>
              <dt>Issue date</dt><dd>{v.issueDateText}</dd>
              {v.dueDateText && <><dt>Due date</dt><dd>{v.dueDateText}</dd></>}
              <dt>Status</dt><dd>{v.statusLabel}</dd>
            </dl>
          </div>
        </header>
        <section aria-label="Billed to">
          <p className="eyebrow">Bill to</p>
          <p><Link href={`/admin/patients/${v.patient.id}`} className="strong">{v.patient.name}</Link></p>
          <p className={css.muted}>Patient ID {v.patient.code}{v.patient.phone ? `, ${v.patient.phone}` : ""}</p>
        </section>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Line items">
          <table className="table">
            <thead><tr><th scope="col">#</th><th scope="col">Description</th><th scope="col">HSN/SAC</th><th scope="col" className="num">Qty</th><th scope="col" className="num">Rate (₹)</th><th scope="col" className="num">Discount (₹)</th><th scope="col" className="num">GST</th><th scope="col" className="num">Amount (₹)</th></tr></thead>
            <tbody>
              {v.lines.map((l) => (
                <tr key={l.n}><td>{l.n}</td><td>{l.description}</td><td className="mono">{l.hsn}</td><td className="num">{l.qty}</td><td className="num">{l.rate}</td><td className="num">{l.discount || "-"}</td><td className="num">{l.gst}</td><td className="num">{l.amount}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="totals">
          <dt>Subtotal</dt><dd>{rupees(v.subtotalPaise)}</dd>
          {v.discountPaise > 0 && <><dt>Discount</dt><dd>- {rupees(v.discountPaise)}</dd></>}
          {v.taxRows.map(([k, p]) => <Fragment key={k}><dt>{k}</dt><dd>{rupees(p)}</dd></Fragment>)}
          <dt className="grand">Total</dt><dd className="grand">{rupees(v.totalPaise)}</dd>
          <dt>Paid</dt><dd>{rupees(v.paidPaise)}</dd>
          <dt className="grand">Balance due</dt><dd className="grand">{rupees(v.status === "void" ? 0 : v.balancePaise)}</dd>
        </dl>
        <p className={css.words}>Amount in words: {v.words}</p>
        {v.notes && <section><p className="eyebrow">Notes</p><p style={{ whiteSpace: "pre-wrap" }}>{v.notes}</p></section>}
        {upi && (
          <section className={css.upi} aria-label="Pay by UPI">
            <span dangerouslySetInnerHTML={{ __html: upi.svg }} />
            <div><p className="eyebrow">Scan to pay by UPI</p><p>{rupees(v.balancePaise)} to {v.clinic.upiId}</p><p className={css.muted}>Any UPI app. Reference {v.number}.</p></div>
          </section>
        )}
        <p className={css.footer}>{v.clinic.invoiceFooter}</p>
      </article>

      <div className="grid-2 no-print">
        <section className="card stack" aria-labelledby="pay-h">
          <h2 id="pay-h">Payments</h2>
          {v.payments.length === 0 ? <p className="meta">No payments recorded.</p> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th scope="col">Date</th><th scope="col">Kind</th><th scope="col">Method</th><th scope="col">Reference</th><th scope="col" className="num">Amount</th></tr></thead>
                <tbody>{v.payments.map((p) => <tr key={p.id}><td className="meta">{formatIst(p.paidAt)}</td><td>{p.kind === "refund" ? <Pill tone="warning" icon="↺">Refund</Pill> : p.kind === "deposit" ? "Deposit" : "Payment"}</td><td>{p.method}</td><td>{p.reference || "-"}</td><td className="num">{rupees(p.amountPaise)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {payable && (
            <ActionForm action={recordPayment} success="Payment recorded." reset label="Record payment">
              <input type="hidden" name="invoiceId" value={id} />
              <div className="form-grid">
                <label className="field"><span>Amount (₹)</span><input name="amount" inputMode="decimal" required defaultValue={(v.balancePaise / 100).toFixed(2)} /></label>
                <label className="field"><span>Method</span>
                  <select name="method" required defaultValue="cash">{PAY_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
                </label>
                <label className="field"><span>Kind</span><select name="kind" defaultValue="payment"><option value="payment">Payment</option><option value="deposit">Advance deposit</option></select></label>
                <label className="field"><span>Reference (UPI or card ref, optional)</span><input name="reference" maxLength={120} /></label>
                <label className="field"><span>Date</span><input name="date" type="date" required defaultValue={istDayKey(new Date())} max={istDayKey(new Date())} /></label>
              </div>
              <p><button className="btn primary">Record payment</button></p>
            </ActionForm>
          )}
        </section>
        {can(s.role, "invoices.void") && v.paidPaise > 0 && (
          <section className="card stack" aria-labelledby="ref-h">
            <h2 id="ref-h">Refund</h2>
            <p className="sub">Records money given back. The paid total and status update on their own.</p>
            <ActionForm action={refundPayment} success="Refund recorded." reset confirm="Record this refund?" label="Refund">
              <input type="hidden" name="invoiceId" value={id} />
              <div className="form-grid">
                <label className="field"><span>Amount (₹)</span><input name="amount" inputMode="decimal" required defaultValue={(v.paidPaise / 100).toFixed(2)} /></label>
                <label className="field"><span>Method</span><select name="method" defaultValue="upi">{PAY_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
                <label className="field span-2"><span>Reason</span><input name="reason" required minLength={3} maxLength={300} /></label>
              </div>
              <p><button className="btn">Record refund</button></p>
            </ActionForm>
          </section>
        )}
        {can(s.role, "invoices.void") && v.status !== "void" && (
          <section className="card stack" aria-labelledby="void-h">
            <h2 id="void-h">Void invoice</h2>
            <p className="sub">{v.paidPaise > 0 ? `This invoice has ${rupees(v.paidPaise)} in payments. Voiding keeps them on record but the invoice no longer counts. Refund outside the system if needed.` : "Voiding keeps the number in the series and marks the invoice as cancelled."}</p>
            <ActionForm action={voidInvoice} success="Invoice voided." confirm={v.paidPaise > 0 ? "This invoice has payments recorded. Void it anyway?" : "Void this invoice? This cannot be undone."} label="Void invoice">
              <input type="hidden" name="id" value={id} />
              <label className="field"><span>Reason</span><input name="reason" required minLength={3} maxLength={500} /></label>
              <p><button className="btn danger">Void invoice</button></p>
            </ActionForm>
          </section>
        )}
      </div>
    </>
  );
}
