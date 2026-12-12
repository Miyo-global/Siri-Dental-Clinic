"use client";

import { useState } from "react";
import { savePrescription } from "../../../_actions/clinical";
import { ActionForm } from "../../../_components/ActionForm";

const COMMON = ["Amoxicillin 500 mg", "Amoxicillin + Clavulanic acid 625 mg", "Metronidazole 400 mg", "Ibuprofen 400 mg", "Paracetamol 650 mg", "Aceclofenac + Paracetamol", "Chlorhexidine 0.2% mouthwash", "Pantoprazole 40 mg"];

/** New prescription with as many medicine rows as needed. */
export function RxForm({ patientId, doctors, defaultDoctor }: { patientId: number; doctors: { id: number; name: string }[]; defaultDoctor: number | null }) {
  const [rows, setRows] = useState(1);
  return (
    <details>
      <summary>Write a prescription</summary>
      <ActionForm action={savePrescription} success="Prescription saved." redirectTo={`/admin/patients/${patientId}/prescriptions/{id}`} label="New prescription">
        <input type="hidden" name="patientId" value={patientId} />
        <datalist id="rx-common">{COMMON.map((c) => <option key={c} value={c} />)}</datalist>
        <label className="field"><span>Doctor</span><select name="doctorId" defaultValue={defaultDoctor ?? ""}><option value="">Not set</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        {Array.from({ length: rows }, (_, i) => (
          <fieldset key={i} className="form-grid">
            <legend className="meta">Medicine {i + 1}</legend>
            <label className="field"><span>Medicine</span><input name="drug" list="rx-common" maxLength={120} required={i === 0} /></label>
            <label className="field"><span>Dose</span><input name="dose" maxLength={60} placeholder="1 tablet" /></label>
            <label className="field"><span>How often</span><input name="freq" maxLength={60} placeholder="1-0-1 after food" /></label>
            <label className="field"><span>Days</span><input name="days" type="number" min={1} max={365} /></label>
            <label className="field span-2"><span>Note</span><input name="rxnote" maxLength={200} /></label>
          </fieldset>
        ))}
        <div><button type="button" className="btn sm" onClick={() => setRows((r) => Math.min(r + 1, 12))}>Add another medicine</button></div>
        <label className="field"><span>Advice (optional)</span><textarea name="advice" rows={2} maxLength={1000} placeholder="Soft diet for 24 hours. Do not rinse today." /></label>
        <div><button className="btn primary">Save and print</button></div>
      </ActionForm>
    </details>
  );
}
