"use client";

/** Flips light and dark. The icon follows data-theme through CSS, so there is no client state to sync. */
export function ThemeToggle() {
  return (
    <button
      type="button"
      className="btn ghost sm theme-toggle"
      aria-label="Switch between light and dark mode"
      title="Switch between light and dark mode"
      onClick={() => {
        const root = document.querySelector(".adm");
        const next = root?.getAttribute("data-theme") === "dark" ? "light" : "dark";
        root?.setAttribute("data-theme", next);
        document.cookie = `adm-theme=${next}; path=/; max-age=31536000; samesite=lax`;
      }}
    >
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path className="i-moon" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        <g className="i-sun"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></g>
      </svg>
    </button>
  );
}
