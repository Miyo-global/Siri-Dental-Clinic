"use client";
import { useSyncExternalStore, useState } from "react";

const subscribe = () => () => {};
const read = () => !localStorage.getItem("sd-cookie-ok");

export function CookieNotice() {
  const needed = useSyncExternalStore(subscribe, read, () => false);
  const [dismissed, setDismissed] = useState(false);
  if (!needed || dismissed) return null;
  return (
    <div className="cookie" role="region" aria-label="Cookie notice">
      <span>We use essential cookies and Google Analytics to see how the site is used. No ads. <a href="/privacy">Privacy</a></span>
      <button className="btn btn-primary" type="button" onClick={() => { localStorage.setItem("sd-cookie-ok", "1"); setDismissed(true); }}>Got it</button>
    </div>
  );
}
