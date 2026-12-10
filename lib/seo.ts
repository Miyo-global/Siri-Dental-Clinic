import type { Metadata } from "next";
import { absUrl, BUSINESS, isBeta, PROD_ORIGIN } from "./site";

export const SUFFIX = " | Siri Dental";
export const DEFAULT_OG = "/og-default.jpg";

export function fullTitle(page: string): string {
  if (page.includes("Siri Dental")) return page.length <= 60 ? page : page.slice(0, 59).trimEnd() + "…";
  const room = 60 - SUFFIX.length;
  if (page.length <= room) return page + SUFFIX;
  const short = " | Siri Dental";
  if (page.length <= 60 - short.length) return page + short;
  return page.slice(0, 60).trimEnd();
}

export function fitDescription(text: string, filler = " Calm, clear and dentist reviewed.", min = 140, max = 160): string {
  let out = text.trim();
  if (out.length < min) out = (out + filler).trim();
  if (out.length > max) out = out.slice(0, max - 1).replace(/\s+\S*$/, "") + ".";
  return out;
}

type BuildMeta = {
  title: string;
  absoluteTitle?: boolean;
  description: string;
  path: string;
  canonical?: string | null;
  image?: string | null;
  imageAlt?: string | null;
  type?: "website" | "article";
  robots?: string | null;
  article?: { publishedTime?: string; modifiedTime?: string; section?: string; tags?: string[]; authors?: string[] };
};

export function buildMetadata(m: BuildMeta): Metadata {
  const title = m.absoluteTitle ? m.title : fullTitle(m.title);
  const url = m.canonical || absUrl(m.path);
  const img = m.image ? (m.image.startsWith("http") ? m.image : absUrl(m.image)) : absUrl(DEFAULT_OG);
  const alt = m.imageAlt || "Siri Dental, calm dental care across Andhra Pradesh and Telangana";
  const robotsStr = isBeta ? "noindex,nofollow" : (m.robots || "index,follow");
  const index = !robotsStr.includes("noindex");
  const follow = !robotsStr.includes("nofollow");
  return {
    title: { absolute: title },
    description: fitDescription(m.description),
    alternates: { canonical: url },
    robots: { index, follow, googleBot: { index, follow, "max-image-preview": "large" } },
    openGraph: {
      type: m.type || "website",
      title, description: fitDescription(m.description), url,
      siteName: "Siri Dental", locale: "en_IN",
      images: [{ url: img, width: 1200, height: 630, alt }],
      ...(m.type === "article" && m.article ? {
        publishedTime: m.article.publishedTime, modifiedTime: m.article.modifiedTime,
        section: m.article.section, tags: m.article.tags, authors: m.article.authors,
      } : {}),
    },
    twitter: { card: "summary_large_image", title, description: fitDescription(m.description), images: [{ url: img, alt }] },
  };
}

const ORG_ID = `${PROD_ORIGIN}/#organization`;

export function orgJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": ["Dentist", "MedicalBusiness", "LocalBusiness"],
      "@id": ORG_ID,
      name: BUSINESS.name,
      url: `${PROD_ORIGIN}/`,
      logo: absUrl("/logo.png"),
      image: absUrl(DEFAULT_OG),
      description: "Calm dental care across Andhra Pradesh and Telangana. No rush, no surprises, every step explained before we begin.",
      telephone: BUSINESS.phone,
      priceRange: "₹₹",
      address: {
        "@type": "PostalAddress", streetAddress: BUSINESS.street, addressLocality: BUSINESS.locality,
        addressRegion: BUSINESS.region, postalCode: BUSINESS.postalCode, addressCountry: BUSINESS.country,
      },
      geo: { "@type": "GeoCoordinates", latitude: BUSINESS.geo.lat, longitude: BUSINESS.geo.lng },
      openingHoursSpecification: BUSINESS.openingHoursSpec.map((o) => ({ "@type": "OpeningHoursSpecification", ...o })),
      sameAs: BUSINESS.sameAs,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${PROD_ORIGIN}/#website`,
      name: "Siri Dental",
      url: `${PROD_ORIGIN}/`,
      inLanguage: "en-IN",
      publisher: { "@id": ORG_ID },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${PROD_ORIGIN}/blogs/search?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
  ];
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absUrl(it.path) })),
  };
}

export type PersonLd = { name: string; slug: string; credentials?: string | null; speciality?: string | null; sameAs?: string[] | null; photo?: string | null };

export function personJsonLd(a: PersonLd) {
  return {
    "@type": "Person",
    "@id": absUrl(`/blogs/author/${a.slug}#person`),
    name: a.name,
    url: absUrl(`/blogs/author/${a.slug}`),
    jobTitle: a.speciality || "Dentist",
    ...(a.credentials ? { hasCredential: { "@type": "EducationalOccupationalCredential", credentialCategory: "degree", name: a.credentials } } : {}),
    worksFor: { "@id": ORG_ID },
    ...(a.photo ? { image: a.photo } : {}),
    ...(a.sameAs?.length ? { sameAs: a.sameAs } : {}),
  };
}

/** The shared team profile ("Siri Dental team", "Admin") writes as the clinic, not as a person. */
export const isOrgAuthor = (name: string) => /^(siri(\s+dental)?\s+)?(admin|administrator|team|editorial)$/i.test(name.trim());

/** Name to print for an author: the team label for the shared profile, the person otherwise. */
export const authorName = (name: string) => (isOrgAuthor(name) ? "Siri Dental team" : name);

/** JSON-LD for an author or reviewer: the shared profile points at the clinic's Organization node. */
export const authorJsonLd = (a: PersonLd) => (isOrgAuthor(a.name) ? { "@id": ORG_ID } : personJsonLd(a));

export const ld = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
