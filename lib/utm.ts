/** First-touch attribution: UTM tags, ad click ids, landing path and outside referrer, kept for the browser session. */
export type Utm = {
  source?: string; medium?: string; campaign?: string; term?: string; content?: string;
  gclid?: string; fbclid?: string; landing?: string; referrer?: string;
};

type Store = Pick<Storage, "getItem" | "setItem">;

export const UTM_KEY = "sd-utm";
const TAGS = ["source", "medium", "campaign", "term", "content"] as const;
const cut = (v: string, n = 200) => v.trim().slice(0, n);

/** Returns the stored first touch, or records this visit as the first touch. */
export function captureUtm(href: string, referrer: string, store: Store): Utm {
  const saved = store.getItem(UTM_KEY);
  if (saved) {
    try { return JSON.parse(saved) as Utm; } catch { /* corrupt entry: record again */ }
  }
  const url = new URL(href);
  const q = url.searchParams;
  const out: Utm = {};
  for (const t of TAGS) { const v = q.get(`utm_${t}`); if (v?.trim()) out[t] = cut(v); }
  for (const k of ["gclid", "fbclid"] as const) { const v = q.get(k); if (v?.trim()) out[k] = cut(v, 500); }
  out.landing = url.pathname;
  if (referrer) {
    try {
      const r = new URL(referrer);
      if (r.host !== url.host) out.referrer = cut(r.origin + r.pathname, 500);
    } catch { /* not a URL */ }
  }
  store.setItem(UTM_KEY, JSON.stringify(out));
  return out;
}

/** Browser only. Safe to call on every page: the first call in a session wins. */
export function getUtm(): Utm {
  if (typeof window === "undefined") return {};
  try { return captureUtm(window.location.href, document.referrer, window.sessionStorage); } catch { return {}; }
}
