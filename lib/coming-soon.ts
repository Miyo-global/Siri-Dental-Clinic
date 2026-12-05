/** Features that are planned but not live yet. Every button for them shows this toast instead of acting. */
export const SOON = {
  connector: "This needs the vendor connection set up first. Coming soon.",
  feature: "This is coming soon.",
} as const;

export type SoonKey = keyof typeof SOON;

export function comingSoon(key: SoonKey = "feature"): { ok: false; soon: true; message: string } {
  return { ok: false, soon: true, message: SOON[key] };
}
