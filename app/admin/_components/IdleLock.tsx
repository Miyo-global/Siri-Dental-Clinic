"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/admin/auth-client";

const IDLE_MS = 15 * 60 * 1000;

/** Signs the person out after 15 minutes without input. Activity in any tab of the CRM keeps every tab alive. */
export function IdleLock() {
  useEffect(() => {
    const KEY = "sd-last-activity";
    const touch = () => localStorage.setItem(KEY, String(Date.now()));
    touch();
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    let last = 0;
    const onAct = () => { const n = Date.now(); if (n - last > 5000) { last = n; touch(); } };
    events.forEach((e) => window.addEventListener(e, onAct, { passive: true }));
    const t = window.setInterval(async () => {
      if (Date.now() - Number(localStorage.getItem(KEY) || 0) < IDLE_MS) return;
      window.clearInterval(t);
      await authClient.signOut().catch(() => null);
      window.location.href = "/admin/login?idle=1";
    }, 30000);
    return () => { window.clearInterval(t); events.forEach((e) => window.removeEventListener(e, onAct)); };
  }, []);
  return null;
}
