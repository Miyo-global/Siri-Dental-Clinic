"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { LEAD_SOURCES } from "@/lib/crm/format";
import { GENDERS } from "@/lib/crm/patient-utils";
import { toast } from "../../_components/toast";

type Dup = { id: number; name: string; code: string };
type R = { ok: true; id?: number; duplicate?: Dup } | { ok: false; error: string };
export type PatientValues = {
  id?: number; name?: string; phone?: string | null; email?: string | null; dob?: string | null; gender?: string | null;
  address?: string | null; allergies?: string | null; medicalNotes?: string | null; doctorId?: number | null;
  source?: string | null; referredBy?: string | null; tags?: string[]; whatsappConsent?: boolean;
};

export function PatientForm({ action, doctors, initial = {} }: {
  action: (fd: FormData) => Promise<R>;
  doctors: { id: number; name: string }[];
  initial?: PatientValues;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dup, setDup] = useState<Dup | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const submit = (allowDuplicate: boolean) => {
    if (!form.current?.reportValidity()) return;
    const fd = new FormData(form.current);
    if (allowDuplicate) fd.set("allowDuplicate", "1");
    start(async () => {
      try {
        const r = await action(fd);
        if (!r.ok) return void toast(r.error, "error");
        if (r.duplicate) return void setDup(r.duplicate);
        toast(initial.id ? "Patient saved." : "Patient created.", "success");
        router.push(`/admin/patients/${r.id ?? initial.id}`);
      } catch {
        toast("Something went wrong. Please try again.", "error");
      }
    });
  };

  return (
    <form ref={form} className="card" aria-busy={pending} onSubmit={(e) => { e.preventDefault(); submit(false); }}>
      <fieldset disabled={pending} className="bare">
        {initial.id && <input type="hidden" name="id" value={initial.id} />}
        <div className="form-grid">
          <label className="field span-2"><span>Full name</span><input name="name" required maxLength={120} defaultValue={initial.name} autoComplete="off" /></label>
          <label className="field"><span>Phone</span><input name="phone" type="tel" inputMode="tel" defaultValue={initial.phone ?? ""} placeholder="98765 43210" /></label>
          <label className="field"><span>Email</span><input name="email" type="email" defaultValue={initial.email ?? ""} /></label>
          <label className="field"><span>Date of birth</span><input name="dob" type="date" defaultValue={initial.dob ?? ""} max={new Date().toISOString().slice(0, 10)} /></label>
          <label className="field"><span>Gender</span>
            <select name="gender" defaultValue={initial.gender ?? ""}><option value="">Not recorded</option>{GENDERS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
          </label>
          <label className="field span-2"><span>Address</span><textarea name="address" rows={2} maxLength={500} defaultValue={initial.address ?? ""} /></label>
          <label className="field"><span>Allergies</span><textarea name="allergies" rows={2} maxLength={1000} defaultValue={initial.allergies ?? ""} placeholder="For example penicillin, latex" /></label>
          <label className="field"><span>Medical notes</span><textarea name="medicalNotes" rows={2} maxLength={2000} defaultValue={initial.medicalNotes ?? ""} placeholder="For example diabetes, blood thinners, pregnancy" /></label>
          <label className="field"><span>Doctor</span>
            <select name="doctorId" defaultValue={initial.doctorId ?? ""}><option value="">Not assigned</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </label>
          <label className="field"><span>How they found us</span>
            <select name="source" defaultValue={initial.source ?? ""}><option value="">Not recorded</option>{LEAD_SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          </label>
          <label className="field"><span>Referred by</span><input name="referredBy" maxLength={120} defaultValue={initial.referredBy ?? ""} /></label>
          <label className="field"><span>Tags</span><input name="tags" maxLength={500} defaultValue={initial.tags?.join(", ") ?? ""} aria-describedby="tags-hint" /><small id="tags-hint" className="hint">Separate with commas, for example vip, ortho.</small></label>
          <label className="check span-2"><input type="checkbox" name="whatsappConsent" defaultChecked={initial.whatsappConsent} /><span>Patient agreed to receive WhatsApp messages from the clinic</span></label>
        </div>
        {dup && (
          <div className="card" role="alert">
            <p><strong>A patient with this phone number already exists:</strong> <Link className="strong" href={`/admin/patients/${dup.id}`}>{dup.name} ({dup.code})</Link></p>
            <p className="hint">Families often share one number. Create a separate record only if this is a different person.</p>
            <div className="row">
              <Link className="btn primary" href={`/admin/patients/${dup.id}`}>Open existing patient</Link>
              <button type="button" className="btn" onClick={() => submit(true)}>Create anyway</button>
            </div>
          </div>
        )}
        <div className="row">
          <button className="btn primary">{initial.id ? "Save changes" : "Create patient"}</button>
          <Link className="btn ghost" href={initial.id ? `/admin/patients/${initial.id}` : "/admin/patients"}>Cancel</Link>
        </div>
      </fieldset>
    </form>
  );
}
