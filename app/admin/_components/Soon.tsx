"use client";

import type { ReactNode } from "react";
import { SOON, type SoonKey } from "@/lib/coming-soon";
import { toast } from "./toast";

/** A button for a feature that is not live yet. It never acts; it says so. */
export function SoonButton({ what = "feature", className = "btn", children }: { what?: SoonKey; className?: string; children: ReactNode }) {
  return (
    <button type="button" className={className} aria-describedby="soon-note" onClick={() => toast(SOON[what], "info")}>
      {children}
    </button>
  );
}
