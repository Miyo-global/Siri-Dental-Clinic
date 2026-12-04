"use client";
import { useEffect, useState } from "react";
import styles from "./site.module.css";

/** Event name shared with the plain-JS legacy home (app/_legacy-home/home.js). */
export const TOAST_EVENT = "sd-toast";

export function siteToast(message: string) {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: message }));
}

export function SiteToast() {
  const [items, setItems] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const text = String((e as CustomEvent).detail || "");
      if (!text) return;
      const id = ++n;
      setItems((xs) => [...xs.filter((x) => x.text !== text), { id, text }].slice(-3));
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 7000);
    };
    window.addEventListener(TOAST_EVENT, on);
    return () => window.removeEventListener(TOAST_EVENT, on);
  }, []);
  // The live region is always in the DOM so screen readers announce new messages.
  return (
    <div className={styles.toasts} role="status" aria-live="polite">
      {items.map((t) => (
        <p key={t.id} className={styles.toast}>
          <span>{t.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))}>&times;</button>
        </p>
      ))}
    </div>
  );
}
