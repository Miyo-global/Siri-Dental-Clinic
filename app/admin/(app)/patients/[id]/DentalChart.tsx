"use client";

import { useState } from "react";
import { FDI_CHILD_LOWER, FDI_CHILD_UPPER, SURFACES, TOOTH_CONDITIONS, conditionLabel } from "@/lib/crm/clinical";
import { FDI_LOWER, FDI_UPPER } from "@/lib/crm/patient-utils";
import { saveToothCondition } from "../../../_actions/clinical";
import { ActionForm } from "../../../_components/ActionForm";
import css from "../patients.module.css";

export type ToothInfo = { condition: string; surfaces: string | null; note: string | null; at: string };

/** FDI odontogram. Click teeth to select them, then record one finding for all selected teeth. */
export function DentalChart({ patientId, state, planned, editable, child: startChild }: {
  patientId: number; state: Record<number, ToothInfo>; planned: number[]; editable: boolean; child: boolean;
}) {
  const [child, setChild] = useState(startChild);
  const [sel, setSel] = useState<number[]>([]);
  const toggle = (n: number) => setSel((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]));
  const tooth = (n: number) => {
    const st = state[n];
    const label = `Tooth ${n}: ${st ? `${conditionLabel(st.condition)}${st.surfaces ? `, surfaces ${st.surfaces}` : ""}` : "no finding"}${planned.includes(n) ? ", in the plan" : ""}`;
    const cls = [css.tooth, st ? css[`c_${st.condition}`] : "", planned.includes(n) ? css.planned : ""].join(" ");
    const short = st ? TOOTH_CONDITIONS.find((c) => c.id === st.condition)?.short : "";
    return (
      <li key={n}>
        {editable ? (
          <button type="button" className={cls} aria-pressed={sel.includes(n)} aria-label={label} title={st?.note ?? label} onClick={() => toggle(n)}>
            <span>{n}</span>{short ? <small>{short}</small> : null}
          </button>
        ) : (
          <span className={cls} role="img" aria-label={label} title={st?.note ?? label}><span>{n}</span>{short ? <small>{short}</small> : null}</span>
        )}
      </li>
    );
  };
  const [up, low] = child ? [FDI_CHILD_UPPER, FDI_CHILD_LOWER] : [FDI_UPPER, FDI_LOWER];
  return (
    <div className="stack">
      <div className="row between">
        <div className="seg" role="group" aria-label="Dentition">
          <button type="button" className="btn sm" aria-pressed={!child} onClick={() => { setChild(false); setSel([]); }}>Adult</button>
          <button type="button" className="btn sm" aria-pressed={child} onClick={() => { setChild(true); setSel([]); }}>Child</button>
        </div>
        {editable && <span className="meta" aria-live="polite">{sel.length ? `Selected: ${sel.join(", ")}` : "Tap teeth to select"}</span>}
      </div>
      <div className={css.odonto} role="group" aria-label={`${child ? "Child" : "Adult"} tooth chart, FDI numbering`}>
        <span className="meta">Upper (patient&apos;s right on the left)</span>
        <ul className={css.arch} style={{ gridTemplateColumns: `repeat(${up.length}, minmax(0, 1fr))` }} data-half={up.length / 2}>{up.map(tooth)}</ul>
        <ul className={css.arch} style={{ gridTemplateColumns: `repeat(${low.length}, minmax(0, 1fr))` }} data-half={low.length / 2}>{low.map(tooth)}</ul>
        <span className="meta">Lower. Outlined blue: in the treatment plan.</span>
      </div>
      <ul className={css.legend} aria-label="Legend">
        {TOOTH_CONDITIONS.filter((c) => c.id !== "healthy").map((c) => <li key={c.id}><i className={css[`c_${c.id}`]} aria-hidden />{c.short} {c.label}</li>)}
      </ul>
      {editable && (
        <ActionForm action={saveToothCondition} success="Chart updated." label="Record a finding" className="row-form">
          <input type="hidden" name="patientId" value={patientId} />
          <label className="field"><span>Teeth (FDI)</span><input name="teeth" value={sel.join(", ")} onChange={(e) => setSel(e.target.value.split(/[\s,]+/).map(Number).filter(Boolean))} placeholder="16, 26" inputMode="numeric" required /></label>
          <label className="field"><span>Finding</span><select name="condition" defaultValue="caries">{TOOTH_CONDITIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
          <fieldset className="field"><legend>Surfaces</legend><div className="row">{SURFACES.map((x) => <label key={x.id} className="check" title={x.label}><input type="checkbox" name="surface" value={x.id} /><span>{x.id}<span className="sr-only"> {x.label}</span></span></label>)}</div></fieldset>
          <label className="field grow"><span>Note (optional)</span><input name="note" maxLength={500} /></label>
          <button className="btn primary">Save finding</button>
        </ActionForm>
      )}
    </div>
  );
}
