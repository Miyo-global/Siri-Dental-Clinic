export type SiteMode = "coming_soon" | "beta" | "full";

export const SITE_MODE: SiteMode =
  (process.env.NEXT_PUBLIC_SITE_MODE as SiteMode) || "coming_soon";

export const PROD_ORIGIN = "https://www.siridental.clinic";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || PROD_ORIGIN).replace(/\/$/, "");

export const isBeta = SITE_MODE === "beta";
export const isComingSoon = SITE_MODE === "coming_soon";

// Siri Dental Hospital, Miyapur. Facts from the clinic sample content of 10 Dec 2026.
// Opening hours are not published until the clinic confirms the closing time (8:30 PM or 9:00 PM).
export const BUSINESS = {
  name: "Siri Dental Hospital",
  tagline: "Dentist in Miyapur and Madinaguda, at Allwyn X Roads.",
  street: "Shop No 8 and 9, Mamata Estate, Beside Axis Bank, Allwyn X Roads, Miyapur",
  locality: "Hyderabad",
  region: "Telangana",
  postalCode: "500049",
  country: "IN",
  address: "Shop No 8 and 9, Mamata Estate, Beside Axis Bank, Allwyn X Roads, Miyapur, Hyderabad, Telangana 500049",
  phone: "78420 46626",
  phoneIntl: "+91 78420 46626",
  phoneHref: "tel:+917842046626",
  whatsapp: "https://wa.me/917842046626",
  maps: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Siri Dental Hospital, Mamata Estate, Beside Axis Bank, Allwyn X Roads, Miyapur, Hyderabad 500049")}`,
  // True figure only; checked on Google 9 to 10 Dec 2026. Update when it changes, never invent it.
  rating: { value: "4.7", count: 172 },
  areas: ["Miyapur", "Madinaguda", "Hafeezpet", "Allwyn X Roads"],
};

export const absUrl = (path = "/") => `${PROD_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;
export const selfUrl = (path = "/") => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

export function isLiveInComingSoon(pathname: string): boolean {
  if (pathname === "/") return true;
  return [
    /^\/blogs(\/|$)/, /^\/privacy$/, /^\/terms$/, /^\/medical-disclaimer$/, /^\/treatments(\/|$)/, /^\/dentist-in-(miyapur|madinaguda)$/, /^\/contact$/, /^\/locations$/, /^\/doctors$/, /^\/about$/, /^\/book$/,
    /^\/sitemap\.xml$/, /^\/robots\.txt$/, /^\/rss\.xml$/, /^\/manifest\.webmanifest$/,
    /^\/(icon|apple-icon|favicon|opengraph-image|logo)/, /^\/api\//, /^\/_next\//, /^\/assets\//,
  ].some((r) => r.test(pathname));
}
