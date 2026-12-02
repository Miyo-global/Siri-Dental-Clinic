"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

const KEY = "sd-mfa-banner-hidden";
const subscribe = () => () => {};

/** Two-step sign-in reminder. Dismissing hides it for this browser session only. */
export function MfaBanner() {
  const hiddenStored = useSyncExternalStore(subscribe, () => sessionStorage.getItem(KEY) === "1", () => false);
  const [hidden, setHidden] = useState(false);
  if (hiddenStored || hidden) return null;
  return (
    <div className="banner tone-warning" role="note">
      <span aria-hidden>!</span>
      <p><strong>Two-step sign-in is off.</strong> Turn it on to protect patient-facing content. Publishing stays locked until you do. <Link href="/admin/security">Set it up now</Link></p>
      <button type="button" className="x" aria-label="Hide this reminder until next sign-in" onClick={() => { sessionStorage.setItem(KEY, "1"); setHidden(true); }}>×</button>
    </div>
  );
}
