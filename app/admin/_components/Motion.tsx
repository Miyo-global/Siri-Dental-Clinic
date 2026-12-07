"use client";

import { MotionConfig } from "motion/react";

/** Every animation in the CRM honours the device's reduce-motion setting. */
export function Motion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
