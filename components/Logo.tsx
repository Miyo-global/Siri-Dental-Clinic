export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="none" stroke="currentColor" strokeWidth="3.5" />
      <path d="M32 12c7 10 12 17 12 24a12 12 0 0 1-24 0c0-7 5-14 12-24z" fill="currentColor" />
    </svg>
  );
}
