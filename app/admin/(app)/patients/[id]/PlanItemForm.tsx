"use client";

import { useRef } from "react";
import { addPlanItem } from "../../../_actions/patients";
import { ActionForm } from "../../../_components/ActionForm";

type T = { id: number; name: string; category: string; pricePaise: number };

/** Add-to-plan form. Picking a treatment fills in its catalogue price, which staff can still change. */
export function PlanItemForm({ patientId, treatments, doctors, defaultDoctor }: {
  patientId: number; treatments: T[]; doctors: { id: number; name: string }[]; defaultDoctor: number | null;
}) {
  const price = useRef<HTMLInputElement>(null);
  const cats = [...new Set(treatments.map((t) => t.category))];
  return (
    <ActionForm action={addPlanItem} success="Added to the plan." reset className="row-form" label="Add plan item">
      <input type="hidden" name="patientId" value={patientId} />
      <label className="field grow"><span>Treatment</span>
        <select name="treatmentId" defaultValue="" onChange={(e) => {
          const t = treatments.find((x) => x.id === Number(e.target.value));
          if (price.current) price.current.value = t ? (t.pricePaise / 100).toFixed(2) : "";
        }}>
          <option value="">Custom item (type a title)</option>
          {cats.map((c) => <optgroup key={c} label={c}>{treatments.filter((t) => t.category === c).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
        </select>
      </label>
      <label className="field"><span>Title (optional)</span><input name="title" maxLength={160} placeholder="Defaults to the treatment" /></label>
      <label className="field"><span>Tooth (FDI)</span><input name="tooth" maxLength={60} placeholder="36 or 11, 21" inputMode="numeric" /></label>
      <label className="field"><span>Doctor</span>
        <select name="doctorId" defaultValue={defaultDoctor ?? ""}><option value="">Not assigned</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      </label>
      <label className="field"><span>Price (₹)</span><input ref={price} name="price" inputMode="decimal" placeholder="0.00" /></label>
      <button className="btn primary">Add to plan</button>
    </ActionForm>
  );
}
