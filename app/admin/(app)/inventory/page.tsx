import Link from "next/link";
import { asc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { rupees } from "@/lib/crm/format";
import { lowStock } from "@/lib/crm/clinical";
import { adjustStock, saveInventoryItem } from "../../_actions/ops";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Inventory", robots: { index: false, follow: false } };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const s = await requireStaff();
  const sp = await searchParams;
  const manage = can(s.role, "crm.settings");
  if (!manage && !can(s.role, "appointments.edit")) return <Denied what="inventory" />;
  const items = await db().select().from(schema.inventoryItems).orderBy(asc(schema.inventoryItems.name));
  const et = manage ? items.find((i) => i.id === Number(sp.edit)) : undefined;
  const low = items.filter(lowStock);
  return (
    <>
      <PageHead eyebrow="Clinic" title="Inventory" sub={low.length ? `${low.length} ${low.length === 1 ? "item is" : "items are"} at or below the minimum.` : "Stock of consumables. Record what comes in and what is used."} />
      <section className="card stack" aria-label="Stock">
        {items.length === 0 ? <Empty title="No items yet">{manage ? "Add the first item below." : "Ask a manager to add items."}</Empty> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Inventory table">
            <table className="table">
              <thead><tr><th scope="col">Item</th><th scope="col" className="num">In stock</th><th scope="col" className="num">Minimum</th><th scope="col" className="num">Unit cost</th><th scope="col">Stock in or used</th>{manage && <th scope="col"><span className="sr-only">Edit</span></th>}</tr></thead>
              <tbody>{items.map((i) => (
                <tr key={i.id}>
                  <td>{i.name} {lowStock(i) && <Pill tone="warning" icon="!">Low</Pill>}</td>
                  <td className="num">{i.qty} {i.unit}</td>
                  <td className="num">{i.minQty || ""}</td>
                  <td className="num">{i.costPaise ? rupees(i.costPaise) : ""}</td>
                  <td><ActionForm action={adjustStock} className="inline" success="Stock updated." reset><input type="hidden" name="id" value={i.id} /><label className="sr-only" htmlFor={`q-${i.id}`}>Change for {i.name}, use minus for used</label><input id={`q-${i.id}`} name="delta" type="number" required className="sm" style={{ width: 80 }} placeholder="+10 / -2" /><button className="btn sm">Apply</button></ActionForm></td>
                  {manage && <td><Link className="btn sm" href={`/admin/inventory?edit=${i.id}#item-form`}>Edit</Link></td>}
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      {manage && (
        <section className="card stack" aria-labelledby="item-form">
          <h2 id="item-form">{et ? `Edit ${et.name}` : "Add an item"}</h2>
          <ActionForm key={et?.id ?? "new"} action={saveInventoryItem} success="Item saved." reset={!et} redirectTo={et ? "/admin/inventory" : undefined} label="Inventory item">
            {et && <input type="hidden" name="id" value={et.id} />}
            <div className="form-grid">
              <label className="field"><span>Name</span><input name="name" required maxLength={120} defaultValue={et?.name} /></label>
              <label className="field"><span>Unit</span><input name="unit" required maxLength={20} defaultValue={et?.unit ?? "pcs"} /></label>
              <label className="field"><span>Quantity</span><input name="qty" type="number" min={0} required defaultValue={et?.qty ?? 0} /></label>
              <label className="field"><span>Minimum (alert at)</span><input name="minQty" type="number" min={0} defaultValue={et?.minQty ?? 0} /></label>
              <label className="field"><span>Unit cost (₹)</span><input name="cost" inputMode="decimal" defaultValue={et ? (et.costPaise / 100).toFixed(2) : ""} /></label>
            </div>
            <div><button className="btn primary">Save item</button></div>
          </ActionForm>
        </section>
      )}
    </>
  );
}
