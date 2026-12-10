"use client";
import { useState } from "react";
import { TREATMENTS, treatmentTitle } from "@/lib/miyapur";
import { postLead } from "./LeadForm";
import styles from "./site.module.css";

const TIMES = ["Any time", "Morning", "Afternoon", "Evening"];

/** Short callback form: name and phone first, no medical records (DPDP Act 2023: collect only what the callback needs). */
export function CallbackForm({ id = "callback", treatment = "" }: { id?: string; treatment?: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const fd = new FormData(f);
    const val = (k: string) => String(fd.get(k) || "").trim();
    const name = val("name"), phone = val("phone");
    const problem =
      name.length < 2 ? ["name", "Please tell us your name."] :
      phone.replace(/\D/g, "").length < 10 ? ["phone", "Please enter a 10-digit mobile number."] :
      fd.get("consent") !== "on" ? ["consent", "Please tick the box so we can call you back."] : null;
    if (problem) {
      setError(problem[1]);
      (f.elements.namedItem(problem[0]) as HTMLElement).focus();
      return;
    }
    setError("");
    setState("sending");
    const r = await postLead({
      name, phone, source: "website",
      service: val("service") || undefined,
      message: `Callback request. Preferred time: ${val("time") || "Any time"}`,
      company: val("company"),
    });
    if (r.ok) setState("done");
    else { setState("idle"); setError(r.error || "Something went wrong. Please call or WhatsApp us."); }
  }

  if (state === "done") {
    return (
      <div id={id} className={styles.formDone} role="status" tabIndex={-1} ref={(el) => el?.focus()}>
        <h3>Request sent</h3>
        <p>Thank you. We will call you back to confirm a time.</p>
      </div>
    );
  }

  return (
    <form id={id} className={styles.form} onSubmit={submit} noValidate aria-describedby={`${id}-err`}>
      <div className={styles.two}>
        <label>Name<input name="name" autoComplete="name" required placeholder="Your name" /></label>
        <label>Phone number<input name="phone" type="tel" autoComplete="tel" inputMode="tel" required placeholder="10-digit mobile" /></label>
      </div>
      <div className={styles.two}>
        <label>Treatment you are asking about
          <select name="service" defaultValue={treatment}>
            <option value="">Not sure, a check-up</option>
            {TREATMENTS.map((t) => <option key={t.slug} value={treatmentTitle(t)}>{t.name}</option>)}
          </select>
        </label>
        <label>Preferred time
          <select name="time" defaultValue="Any time">{TIMES.map((t) => <option key={t}>{t}</option>)}</select>
        </label>
      </div>
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.hp} />
      <label className={styles.check}>
        <input type="checkbox" name="consent" required />
        <span>Siri Dental Hospital may call or WhatsApp me about this visit.</span>
      </label>
      <p id={`${id}-err`} className={styles.err} role="alert" aria-live="assertive">{error}</p>
      <div><button className="btn btn-primary" type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending..." : "Request Callback"}</button></div>
      <p className={styles.fine}>We use your number only to call you back about your visit. Read our <a href="/privacy">Privacy Policy</a>.</p>
    </form>
  );
}
