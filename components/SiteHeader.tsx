import { LogoMark } from "./Logo";
import { BUSINESS } from "@/lib/site";

export function SiteHeader({ current }: { current?: "blog" | "treatments" | "contact" | "miyapur" | "madinaguda" | "about" | "book" }) {
  const links = [
    { href: "/treatments", label: "Treatments", key: "treatments" },
    { href: "/dentist-in-miyapur", label: "Dentist in Miyapur", key: "miyapur" },
    { href: "/dentist-in-madinaguda", label: "Dentist in Madinaguda", key: "madinaguda" },
    { href: "/blogs", label: "Blog", key: "blog" },
    { href: "/contact", label: "Contact", key: "contact" },
    { href: BUSINESS.phoneHref, label: BUSINESS.phone, key: "phone" },
  ];
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="env" aria-hidden="true" />
      <header>
        <nav className="nav" aria-label="Main">
          <a className="brand" href="/" aria-label="Siri Dental Hospital home"><LogoMark />Siri Dental Hospital</a>
          <ul>
            {links.map((l) => (
              <li key={l.href}><a href={l.href} aria-current={l.key === current ? "page" : undefined}>{l.label}</a></li>
            ))}
          </ul>
          <a className="btn btn-primary" href="/book">Book a Visit</a>
        </nav>
      </header>
    </>
  );
}
