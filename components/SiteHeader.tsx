import { LogoMark } from "./Logo";
import { BUSINESS } from "@/lib/site";

type Key = "blog" | "treatments" | "contact" | "miyapur" | "madinaguda" | "book" | "about" | "locations" | "doctors";

const LINKS: { href: string; label: string; key: Key }[] = [
  { href: "/treatments", label: "Treatments", key: "treatments" },
  { href: "/dentist-in-miyapur", label: "Dentist in Miyapur", key: "miyapur" },
  { href: "/dentist-in-madinaguda", label: "Dentist in Madinaguda", key: "madinaguda" },
  { href: "/blogs", label: "Blog", key: "blog" },
  { href: "/contact", label: "Contact", key: "contact" },
];

export function SiteHeader({ current }: { current?: Key }) {
  const items = LINKS.map((l) => (
    <li key={l.href}><a href={l.href} aria-current={l.key === current ? "page" : undefined}>{l.label}</a></li>
  ));
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="env" aria-hidden="true" />
      <header>
        <nav className="nav" aria-label="Main">
          <a className="brand" href="/" aria-label="Siri Dental Hospital home"><LogoMark />Siri Dental Hospital</a>
          <ul>{items}</ul>
          <div className="nav-cta">
            <a className="nav-phone" href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>
            <a className="btn btn-primary" href="/book">Book a Visit</a>
          </div>
          <details className="nav-menu">
            <summary aria-label="Menu">Menu</summary>
            <ul>{items}<li><a href={BUSINESS.phoneHref}>Call {BUSINESS.phone}</a></li></ul>
          </details>
        </nav>
      </header>
    </>
  );
}
