"use client";

import { Turnstile, turnstileToken } from "./Turnstile";import { useEffect, useRef, useState } from "react";
import { CATEGORIES, SERVICES, serviceBySlug } from "@/lib/services";
import { getUtm } from "@/lib/utm";
import styles from "./site.module.css";

type Branch = { id: number; name: string; state: string };

const pad = (n: number) => String(n).padStart(2, "0");
function istToday(offsetDays = 0): string {
  const d = new Date(Date.now() + 330 * 60000 + offsetDays * 864e5);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
function label12(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${h! % 12 || 12}:${pad(m!)} ${h! >= 12 ? "PM" : "AM"}`;
}
const digits = (v: string) => v.replace(/\D/g, "");

/** Pick a branch, a day and a free time; the clinic confirms by call or WhatsApp. */
export function BookingForm({ branches, id = "booking" }: { branches: Branch[]; id?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [branch, setBranch] = useState(branches.length === 1 ? String(branches[0]!.id) : "");
  const [day, setDay] = useState(istToday());
  const [slots, setSlots] = useState<string[] | null>(null);
  const [time, setTime] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [done, setDone] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const svc = new URLSearchParams(window.location.search).get("service");
    const f = form.current;
    if (f && serviceBySlug(svc ?? undefined)) (f.elements.namedItem("service") as HTMLSelectElement).value = svc!;
  }, []);

  useEffect(() => {
    if (!branch || !day) return;
    const ctl = new AbortController();
    fetch(`/api/booking?branch=${branch}&day=${day}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((d: { ok?: boolean; slots?: string[]; error?: string }) => {
        setSlots(d.slots ?? []);
        setLoadErr(d.ok === false ? d.error || "Could not load times." : "");
        setTime((t) => (d.slots ?? []).includes(t) ? t : "");
      })
      .catch((e) => { if ((e as Error).name !== "AbortError") { setSlots([]); setLoadErr("You seem to be offline. Please try again, or call us."); } });
    return () => ctl.abort();
  }, [branch, day, reload]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const fd = new FormData(f);
    const val = (k: string) => String(fd.get(k) || "").trim();
    const name = val("name"), phone = val("phone"), email = val("email");
    const problem =
      !branch ? ["branch", "Please pick a branch."] :
      !time ? ["day", "Please pick a time."] :
      name.length < 2 ? ["name", "Please tell us your name."] :
      digits(phone).length < 10 ? ["phone", "Please enter a 10-digit mobile number."] :
      email && !/^\S+@\S+\.\S+$/.test(email) ? ["email", "That email address does not look right."] :
      fd.get("consent") !== "on" ? ["consent", "Please tick the box so we can confirm your visit."] : null;
    if (problem) {
      setError(problem[1]!);
      (f.elements.namedItem(problem[0]!) as HTMLElement | null)?.focus();
      return;
    }
    setError("");
    setState("sending");
    try {
      const res = await fetch("/api/booking", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          branch: Number(branch), day, time, name, phone, email: email || undefined, service: val("service") || undefined,
          message: val("message") || undefined, consent: true, company: val("company"), "cf-turnstile-response": turnstileToken(f), utm: getUtm(), page: location.pathname + location.search, referrer: document.referrer,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string; field?: string };
      if (res.ok && d.ok) { setDone(d.message || "Thank you. We will confirm your visit soon."); setState("done"); return; }
      setState("idle");
      setError(d.error || "We could not send that just now. Please try again, or call us.");
      if (d.field === "time") { setTime(""); setReload((n) => n + 1); }
    } catch {
      setState("idle");
      setError("You seem to be offline. Please try again, or call us.");
    }
  }

  if (state === "done") {
    return (
      <div id={id} className={styles.formDone} role="status" tabIndex={-1} ref={(el) => el?.focus()}>
        <h3>Request received.</h3>
        <p>{done}</p>
      </div>
    );
  }

  return (
    <form id={id} ref={form} className={styles.form} onSubmit={submit} noValidate aria-describedby={`${id}-err`}>
      <div className={styles.two}>
        <label>Branch
          <select name="branch" required value={branch} onChange={(e) => { setBranch(e.target.value); setSlots(null); }}>
            <option value="" disabled>Pick a branch</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label>Day<input name="day" type="date" required min={istToday()} max={istToday(60)} value={day} onChange={(e) => { setDay(e.target.value); setSlots(null); }} /></label>
      </div>
      <fieldset className={styles.times} aria-describedby={`${id}-times`}>
        <legend>Time</legend>
        <p id={`${id}-times`} className={styles.fine} aria-live="polite">
          {!branch ? "Pick a branch to see free times." : slots === null ? "Loading free times..." : loadErr || (slots.length ? "Times are India time. We confirm every request." : "No free times that day. Please try the next day.")}
        </p>
        {branch && slots && slots.length > 0 && (
          <div className={styles.timeGrid}>
            {slots.map((t) => (
              <label key={t} className={styles.timeOpt}>
                <input type="radio" name="time" value={t} checked={time === t} onChange={() => setTime(t)} />
                <span>{label12(t)}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <div className={styles.two}>
        <label>Your name<input name="name" autoComplete="name" required placeholder="Full name" /></label>
        <label>Phone<input name="phone" type="tel" autoComplete="tel" inputMode="tel" required placeholder="10-digit mobile" /></label>
      </div>
      <div className={styles.two}>
        <label>Email <span className={styles.fine}>(optional)</span><input name="email" type="email" autoComplete="email" placeholder="you@example.com" /></label>
        <label>Treatment
          <select name="service" defaultValue="">
            <option value="">Not sure yet</option>
            {CATEGORIES.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {SERVICES.filter((x) => x.category === c.id).map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <label>Anything we should know? <span className={styles.fine}>(optional)</span><textarea name="message" maxLength={1000} placeholder="For example: tooth pain on the left, a little nervous" /></label>
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.hp} />
      <label className={styles.check}>
        <input type="checkbox" name="consent" required />
        <span>You can call me or message me on WhatsApp to confirm this visit.</span>
      </label>
      <p id={`${id}-err`} className={styles.err} role="alert" aria-live="assertive">{error}</p>
      <div>
        <Turnstile />
        <button className="btn btn-primary" type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending..." : "Request this time"}</button>
      </div>
      <p className={styles.fine}>Your details go only to Siri Dental. See our <a href="/privacy">privacy policy</a>.</p>
    </form>
  );
}
