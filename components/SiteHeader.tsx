import { LogoMark } from "./Logo";

export function SiteHeader({ current }: { current?: "blog" | "treatments" | "contact" | "locations" | "doctors" | "about" | "book" }) {
  const links = [
    { href: "/treatments", label: "Treatments", key: "treatments" },
    { href: "/locations", label: "Locations", key: "locations" },
    { href: "/doctors", label: "Doctors", key: "doctors" },
    { href: "/about", label: "About", key: "about" },
    { href: "/blogs", label: "Blog", key: "blog" },
    { href: "/contact", label: "Contact", key: "contact" },
  ];
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="env" aria-hidden="true" />
      <header>
        <nav className="nav" aria-label="Main">
          <a className="brand" href="/" aria-label="Siri Dental home"><LogoMark />Siri Dental</a>
          <ul>
            {links.map((l) => (
              <li key={l.href}><a href={l.href} aria-current={"key" in l && l.key === current ? "page" : undefined}>{l.label}</a></li>
            ))}
          </ul>
          <a className="btn btn-primary" href="/book">Book a visit</a>
        </nav>
      </header>
    </>
  );
}
