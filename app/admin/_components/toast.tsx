"use client";

import { Toaster as Sonner, toast as sonner } from "sonner";

type Tone = "success" | "error" | "info" | "warning";

export function toast(msg: string, tone: Tone = "success") {
  sonner[tone](msg, { duration: tone === "error" ? 9000 : 4500 });
}

export function Toaster() {
  return <Sonner position="bottom-right" closeButton richColors={false} visibleToasts={4} toastOptions={{ className: "adm-toast" }} />;
}
