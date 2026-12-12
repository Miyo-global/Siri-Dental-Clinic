import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff, pgId } from "@/lib/admin/guard";
import { Denied, PageHead } from "../../../../_components/ui";
import { InvoiceEditor } from "../../InvoiceEditor";
import { editorOptions } from "../../query";

export const metadata = { title: "Edit invoice", robots: { index: false, follow: false } };

export default async function EditInvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pq?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "invoices.edit")) return <Denied what="the invoice editor" />;
  const id = pgId((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [inv] = await db().select().from(schema.invoices).where(eq(schema.invoices.id, id));
  if (!inv) notFound();
  if (inv.status !== "draft") redirect(`/admin/invoices/${id}`);
  const sp = await searchParams;
  const { patients, treatments } = await editorOptions(sp.pq, inv.patientId);
  return (
    <>
      <PageHead eyebrow="Billing" title="Edit draft invoice" actions={<Link className="btn ghost" href={`/admin/invoices/${id}`}>Cancel</Link>} />
      <form className="filters card" role="search" aria-label="Find a patient">
        <label className="field"><span>Find patient by ID, phone or name</span><input name="pq" type="search" defaultValue={sp.pq} /></label>
        <button className="btn">Search</button>
      </form>
      <InvoiceEditor
        initial={{ id, patientId: inv.patientId, issueDate: inv.issueDate, dueDate: inv.dueDate, notes: inv.notes, items: inv.items }}
        patients={patients}
        treatments={treatments}
      />
    </>
  );
}
