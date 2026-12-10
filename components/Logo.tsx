/** Brand logo. "compact" = tooth + SIRI + DENTAL HOSPITAL; "full" adds the tagline. */
export function Logo({ variant = "compact", height = 50 }: { variant?: "compact" | "full"; height?: number }) {
  const [src, ratio] = variant === "full" ? ["/logo.svg", 648 / 331.5] : ["/logo-compact.svg", 648 / 245.8];
  return <img className="logo" src={src} alt="Siri Dental Hospital" height={height} width={Math.round(height * ratio)} />;
}
