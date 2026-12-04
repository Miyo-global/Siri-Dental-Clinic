/** Features that are planned but not live yet. Every button for them shows this toast instead of acting. */
export const SOON = {
  booking: "Online booking is coming soon. For now, call or WhatsApp us and we will fix a time.",
  appointments: "Coming soon: online booking and the appointment calendar. Nothing was booked.",
  connector: "This needs the vendor connection set up first. Coming soon.",
  feature: "This is coming soon.",
} as const;

export type SoonKey = keyof typeof SOON;

export function comingSoon(key: SoonKey = "feature"): { ok: false; soon: true; message: string } {
  return { ok: false, soon: true, message: SOON[key] };
}
