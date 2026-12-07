"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { rupees, toPaise } from "@/lib/crm/format";
import { computeTotals, DENTAL_SAC, GST_RATES, type InvoiceItem } from "@/lib/crm/invoice";
import { issueInvoice, saveDraft } from "../../_actions/invoices";
import { toast } from "../../_components/toast";
import css from "./invoices.module.css";

type Treatment = { id: number; name: string; code: string | null; pricePaise: number; gstRate: number; hsnSac: string };
type Patient = { id: number; name: string; code: string; phone: string | null };
type Row = { key: number; treatmentId: string; description: string; qty: string; unit: string; discount: string; gstRate: string; hsnSac: string };
export type EditorInitial = { id?: number; patientId?: number; issueDate: string; dueDate?: string | null; notes?: string | null; items: InvoiceItem[] };

let seq = 0;
const blank = (): Row => ({ key: ++seq, treatmentId: "", description: "", qty: "1", unit: "", discount: "", gstRate: "0", hsnSac: DENTAL_SAC });
const fromItem = (i: InvoiceItem): Row => ({
  key: ++seq, treatmentId: i.treatmentId ? String(i.treatmentId) : "", description: i.description, qty: String(i.qty),
  unit: String(i.unitPaise / 100), discount: i.discountPaise ? String(i.discountPaise / 100) : "", gstRate: String(i.gstRate ?? 0), hsnSac: i.hsnSac ?? DENTAL_SAC,
});

/** A row becomes an item only when it parses; the server validates again and recomputes. */
function toItem(r: Row): InvoiceItem | null {
  const qty = Number(r.qty), unitPaise = toPaise(r.unit), discountPaise = toPaise(r.discount);
  if (!r.description.trim() || !(qty > 0) || !Number.isInteger(unitPaise) || unitPaise < 0 || !Number.isInteger(discountPaise)) return null;
  return { description: r.description.trim(), qty, unitPaise, discountPaise, gstRate: Number(r.gstRate), hsnSac: r.hsnSac.trim() || DENTAL_SAC, ...(r.treatmentId ? { treatmentId: Number(r.treatmentId) } : {}) };
}

export function InvoiceEditor({ initial, patients, treatments }: { initial: EditorInitial; patients: Patient[]; treatments: Treatment[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [rows, setRows] = useState<Row[]>(() => (initial.items.length ? initial.items.map(fromItem) : [blank()]));
  const items = rows.map(toItem);
  const valid = items.filter((i): i is InvoiceItem => !!i);
  let totals: ReturnType<typeof computeTotals> | null = null;
  try { totals = computeTotals(valid); } catch { /* shown as "Check line" */ }

  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const pickTreatment = (key: number, id: string) => {
    const t = treatments.find((x) => String(x.id) === id);
    set(key, t ? { treatmentId: id, description: t.name, unit: String(t.pricePaise / 100), gstRate: String(t.gstRate), hsnSac: t.hsnSac } : { treatmentId: "" });
  };

  const submit = (form: HTMLFormElement, intent: "draft" | "issue") => {
    if (items.some((i) => !i)) { toast("Each line needs a description, a quantity above zero and a valid price.", "error"); return; }
    if (intent === "issue" && !window.confirm("Issue this invoice? Issued invoices get a number and can no longer be edited.")) return;
    const fd = new FormData(form);
    fd.set("items", JSON.stringify(valid));
    if (initial.id) fd.set("id", String(initial.id));
    start(async () => {
      const r = await (intent === "issue" ? issueInvoice(fd) : saveDraft(fd));
      if (!r.ok) { toast(r.error, "error"); return; }
      toast(intent === "issue" ? "Invoice issued." : "Draft saved.", "success");
      router.push(`/admin/invoices/${(r as { id: number }).id}`);
    });
  };

  return (
    <form className="stack" aria-busy={pending} onSubmit={(e) => { e.preventDefault(); const sub = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null; submit(e.currentTarget, sub?.value === "issue" ? "issue" : "draft"); }}>
      <fieldset disabled={pending} className="bare stack">
        <div className="card form-grid">
          <label className="field span-2"><span>Patient</span>
            <select name="patientId" required defaultValue={initial.patientId ?? ""}>
              <option value="" disabled>Choose a patient</option>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code}){p.phone ? `, ${p.phone}` : ""}</option>)}
            </select>
          </label>
          <label className="field"><span>Issue date</span><input type="date" name="issueDate" required defaultValue={initial.issueDate} /></label>
          <label className="field"><span>Due date (optional)</span><input type="date" name="dueDate" defaultValue={initial.dueDate ?? ""} /></label>
        </div>

        <div className="card flush table-wrap">
          <table className={`table items-table ${css.items}`}>
            <caption className="sr-only">Line items</caption>
            <thead><tr><th scope="col">Service</th><th scope="col">Description</th><th scope="col" className="num">Qty</th><th scope="col" className="num">Unit price (₹)</th><th scope="col" className="num">Discount (₹)</th><th scope="col">GST</th><th scope="col">HSN/SAC</th><th scope="col" className="num">Amount</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>
              {rows.map((r, i) => {
                const line = items[i] ? totals?.lines[valid.indexOf(items[i]!)] : undefined;
                return (
                  <tr key={r.key}>
                    <td>
                      <select aria-label={`Service for line ${i + 1}`} value={r.treatmentId} onChange={(e) => pickTreatment(r.key, e.target.value)}>
                        <option value="">Free text</option>
                        {treatments.map((t) => <option key={t.id} value={t.id}>{t.code ? `${t.code} · ${t.name}` : t.name}</option>)}
                      </select>
                    </td>
                    <td><input aria-label={`Description for line ${i + 1}`} value={r.description} maxLength={300} onChange={(e) => set(r.key, { description: e.target.value })} required /></td>
                    <td><input aria-label={`Quantity for line ${i + 1}`} className={css.n} inputMode="decimal" value={r.qty} onChange={(e) => set(r.key, { qty: e.target.value })} /></td>
                    <td><input aria-label={`Unit price for line ${i + 1}`} className={css.n} inputMode="decimal" value={r.unit} placeholder="0.00" onChange={(e) => set(r.key, { unit: e.target.value })} /></td>
                    <td><input aria-label={`Discount for line ${i + 1}`} className={css.n} inputMode="decimal" value={r.discount} placeholder="0.00" onChange={(e) => set(r.key, { discount: e.target.value })} /></td>
                    <td>
                      <select aria-label={`GST rate for line ${i + 1}`} value={r.gstRate} onChange={(e) => set(r.key, { gstRate: e.target.value })}>
                        {GST_RATES.map((g) => <option key={g} value={g}>{g}%</option>)}
                      </select>
                    </td>
                    <td><input aria-label={`HSN/SAC for line ${i + 1}`} className={css.n} inputMode="numeric" maxLength={8} value={r.hsnSac} onChange={(e) => set(r.key, { hsnSac: e.target.value })} /></td>
                    <td className="num">{line ? rupees(line.total) : <span className="meta">{r.description || r.unit ? "Check line" : "—"}</span>}</td>
                    <td><button type="button" className="btn ghost sm" aria-label={`Remove line ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>Remove</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="row between">
          <button type="button" className="btn" onClick={() => setRows((rs) => [...rs, blank()])} disabled={rows.length >= 100}>Add line</button>
          {totals && (
            <dl className="totals" aria-live="polite">
              <dt>Subtotal</dt><dd>{rupees(totals.subtotalPaise)}</dd>
              <dt>Discount</dt><dd>{totals.discountPaise ? `- ${rupees(totals.discountPaise)}` : rupees(0)}</dd>
              <dt>GST</dt><dd>{rupees(totals.taxPaise)}</dd>
              <dt className="grand">Total</dt><dd className="grand">{rupees(totals.totalPaise)}</dd>
            </dl>
          )}
        </div>
        <div className="card">
          <label className="field"><span>Notes (printed on the invoice)</span><textarea name="notes" rows={3} maxLength={2000} defaultValue={initial.notes ?? ""} /></label>
        </div>
        <div className="row">
          <button className="btn" name="intent" value="draft">Save draft</button>
          <button className="btn primary" name="intent" value="issue">Issue invoice</button>
        </div>
      </fieldset>
    </form>
  );
}
