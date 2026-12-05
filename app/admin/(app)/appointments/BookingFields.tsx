"use client";

import { useEffect, useState } from "react";
import { DURATIONS, time12 } from "@/lib/crm/appointments";
import css from "./calendar.module.css";

type Opt = { id: number; name: string };
type Doc = Opt & { branchIds: number[] };

/**
 * Branch, doctor, date, length and time for a visit. Shows the free start times for the choice
 * and fills the time box when one is picked; staff can still type any time.
 */
export function BookingFields({ branches, doctors, initial, excludeId, minDay }: {
  branches: Opt[]; doctors: Doc[]; excludeId?: number; minDay?: string;
  initial: { branchId?: number | null; doctorId?: number | null; day: string; time?: string; duration?: number };
}) {
  const [branchId, setBranch] = useState<number>(initial.branchId ?? (branches.length === 1 ? branches[0]!.id : 0));
  const [doctorId, setDoctor] = useState<number>(initial.doctorId ?? 0);
  const [day, setDay] = useState(initial.day);
  const [duration, setDuration] = useState(initial.duration ?? 30);
  const [time, setTime] = useState(initial.time ?? "");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [note, setNote] = useState("");

  const docs = doctors.filter((d) => !branchId || !d.branchIds.length || d.branchIds.includes(branchId));

  useEffect(() => {
    if (!branchId || !day) return;
    const ctl = new AbortController();
    const q = new URLSearchParams({ branch: String(branchId), day, duration: String(duration) });
    if (doctorId) q.set("doctor", String(doctorId));
    if (excludeId) q.set("exclude", String(excludeId));
    fetch(`/admin/appointments/slots?${q}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((d: { slots?: string[]; error?: string }) => { setSlots(d.slots ?? []); setNote(d.error ?? ""); })
      .catch((e) => { if ((e as Error).name !== "AbortError") { setSlots(null); setNote("Could not load free times. You can still type a time."); } });
    return () => ctl.abort();
  }, [branchId, doctorId, day, duration, excludeId]);

  return (
    <>
      <label className="field"><span>Branch</span>
        <select name="branchId" required value={branchId || ""} onChange={(e) => {
          const next = Number(e.target.value);
          setBranch(next); setSlots(null);
          // Drop a doctor who does not work at the new branch, so the times shown match the doctor sent.
          const doc = doctors.find((d) => d.id === doctorId);
          if (doc && doc.branchIds.length && !doc.branchIds.includes(next)) setDoctor(0);
        }}>
          <option value="" disabled>Pick a branch</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <label className="field"><span>Doctor</span>
        <select name="doctorId" value={doctorId || ""} onChange={(e) => setDoctor(Number(e.target.value))}>
          {doctors.length !== 1 && <option value="">Any doctor (assign later)</option>}
          {docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <label className="field"><span>Date</span><input type="date" name="day" required min={minDay} value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <label className="field"><span>Length</span>
        <select name="duration" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
          {DURATIONS.map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`}</option>)}
        </select>
      </label>
      <label className="field"><span>Time (IST)</span><input type="time" name="time" required step={300} value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <div className="span-2" aria-live="polite">
        {!branchId ? <p className="meta">Pick a branch to see free times.</p>
          : slots === null ? <p className="meta">{note || "Loading free times..."}</p>
          : slots.length === 0 ? <p className="meta">{note || "No free times that day for this choice. Try another day or doctor, or type a time to override."}</p>
          : (
            <fieldset className={css.slots}>
              <legend className="meta">Free times {doctorId ? "for this doctor" : "at this branch"}</legend>
              {slots.map((t) => (
                <button key={t} type="button" className={`btn sm${t === time ? " primary" : ""}`} aria-pressed={t === time} onClick={() => setTime(t)}>{time12(t)}</button>
              ))}
            </fieldset>
          )}
      </div>
    </>
  );
}
