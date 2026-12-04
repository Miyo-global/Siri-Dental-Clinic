export type SiteMode = "coming_soon" | "beta" | "full";

export const SITE_MODE: SiteMode =
  (process.env.NEXT_PUBLIC_SITE_MODE as SiteMode) || "coming_soon";

export const PROD_ORIGIN = "https://www.siridental.clinic";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || PROD_ORIGIN).replace(/\/$/, "");

export const isBeta = SITE_MODE === "beta";
export const isComingSoon = SITE_MODE === "coming_soon";

// Contact details as published on siridental.com (read 2026-12-04). The street address is the first branch on that list.
export const BUSINESS = {
  name: "Siri Dental",
  tagline: "Calm dental care across Andhra Pradesh and Telangana.",
  street: "Near Old Palnadu Bus Stand, Palnadu Road",
  locality: "Narasaraopet",
  region: "Andhra Pradesh",
  postalCode: "522601",
  country: "IN",
  phone: "+91 99667 82031",
  phoneHref: "tel:+919966782031",
  email: "info@siridental.com",
  whatsapp: "https://wa.me/919966782031",
  hours: [{ days: "All days", time: "9:30 AM to 9:00 PM" }],
  openingHoursSpec: [{ dayOfWeek: ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"], opens: "09:30", closes: "21:00" }],
  geo: { lat: 16.2346, lng: 80.0479 },
  sameAs: [] as string[],
  branches: 15,
};

export const absUrl = (path = "/") => `${PROD_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;
export const selfUrl = (path = "/") => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

export function isLiveInComingSoon(pathname: string): boolean {
  if (pathname === "/") return true;
  return [
    /^\/blogs(\/|$)/, /^\/privacy$/, /^\/terms$/, /^\/medical-disclaimer$/, /^\/treatments$/, /^\/contact$/, /^\/locations$/, /^\/doctors$/, /^\/about$/, /^\/book$/,
    /^\/sitemap\.xml$/, /^\/robots\.txt$/, /^\/rss\.xml$/, /^\/manifest\.webmanifest$/,
    /^\/(icon|apple-icon|favicon|opengraph-image)/, /^\/api\//, /^\/_next\//, /^\/assets\//,
  ].some((r) => r.test(pathname));
}
