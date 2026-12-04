import Link from "next/link";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { istDayKey } from "@/lib/admin/ist";
import { Denied, PageHead } from "../../../_components/ui";
import { InvoiceEditor } from "../InvoiceEditor";
import { editorOptions } from "../query";

export const metadata = { title: "New invoice", robots: { index: false, follow: false } };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ patient?: string; pq?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "invoices.edit")) return <Denied what="the invoice editor" />;
  const sp = await searchParams;
  const chosen = Number(sp.patient) > 0 ? Number(sp.patient) : undefined;
  const { patients, treatments } = await editorOptions(sp.pq, chosen);
  return (
    <>
      <PageHead eyebrow="Billing" title="New invoice" actions={<Link className="btn ghost" href="/admin/invoices">Back to invoices</Link>} />
      <form className="filters card" role="search" aria-label="Find a patient">
        {chosen && <input type="hidden" name="patient" value={chosen} />}
        <label className="field"><span>Find patient by ID, phone or name</span><input name="pq" type="search" defaultValue={sp.pq} placeholder="SD-00012 or 98480..." /></label>
        <button className="btn">Search</button>
        {sp.pq && <Link className="btn ghost" href={`/admin/invoices/new${chosen ? `?patient=${chosen}` : ""}`}>Show recent</Link>}
      </form>
      {sp.pq && patients.length === 0 && <p className="hint" role="status">No patients match. Check the ID or phone number.</p>}
      <InvoiceEditor initial={{ patientId: chosen, issueDate: istDayKey(new Date()), items: [] }} patients={patients} treatments={treatments} />
    </>
  );
}
