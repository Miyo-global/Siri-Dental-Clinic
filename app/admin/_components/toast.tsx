"use client";

import { useEffect, useState } from "react";

type Tone = "success" | "error" | "info" | "warning";
type Toast = { id: number; msg: string; tone: Tone };

export function toast(msg: string, tone: Tone = "success") {
  window.dispatchEvent(new CustomEvent("adm-toast", { detail: { msg, tone } }));
}

const ICON: Record<Tone, string> = { success: "✓", error: "✕", info: "i", warning: "!" };
const LABEL: Record<Tone, string> = { success: "Done", error: "Problem", info: "Note", warning: "Warning" };

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { msg, tone } = (e as CustomEvent<{ msg: string; tone: Tone }>).detail;
      const id = ++n;
      setItems((xs) => [...xs.slice(-3), { id, msg, tone }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), tone === "error" ? 9000 : 4500);
    };
    window.addEventListener("adm-toast", on);
    return () => window.removeEventListener("adm-toast", on);
  }, []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast tone-${t.tone}`}>
          <span className="ico" aria-hidden>{ICON[t.tone]}</span>
          <span><strong>{LABEL[t.tone]}:</strong> {t.msg}</span>
          <button type="button" className="x" aria-label="Dismiss" onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))}>×</button>
        </div>
      ))}
    </div>
  );
}
