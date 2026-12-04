export type SiteMode = "coming_soon" | "beta" | "full";

export const SITE_MODE: SiteMode =
  (process.env.NEXT_PUBLIC_SITE_MODE as SiteMode) || "coming_soon";

export const PROD_ORIGIN = "https://www.siridental.clinic";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || PROD_ORIGIN).replace(/\/$/, "");

export const isBeta = SITE_MODE === "beta";
export const isComingSoon = SITE_MODE === "coming_soon";

export const BUSINESS = {
  name: "Siri Dental",
  tagline: "Calm dental care in Hyderabad.",
  street: "Road No. 00, Placeholder Colony",
  locality: "Hyderabad",
  region: "Telangana",
  postalCode: "500000",
  country: "IN",
  phone: "+91 00000 00000",
  phoneHref: "tel:+910000000000",
  whatsapp: "https://wa.me/910000000000",
  hours: [{ days: "Mon to Sat", time: "10:00 to 20:00" }],
  openingHoursSpec: [{ dayOfWeek: ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"], opens: "10:00", closes: "20:00" }],
  geo: { lat: 17.385, lng: 78.4867 },
  sameAs: [] as string[],
};

export const absUrl = (path = "/") => `${PROD_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;
export const selfUrl = (path = "/") => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

export function isLiveInComingSoon(pathname: string): boolean {
  if (pathname === "/") return true;
  return [
    /^\/blogs(\/|$)/, /^\/privacy$/, /^\/terms$/, /^\/medical-disclaimer$/, /^\/treatments$/, /^\/contact$/,
    /^\/sitemap\.xml$/, /^\/robots\.txt$/, /^\/rss\.xml$/, /^\/manifest\.webmanifest$/,
    /^\/(icon|apple-icon|favicon|opengraph-image)/, /^\/api\//, /^\/_next\//, /^\/assets\//,
  ].some((r) => r.test(pathname));
}
