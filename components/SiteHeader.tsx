import { LogoMark } from "./Logo";
import { isComingSoon } from "@/lib/site";

export function SiteHeader({ current }: { current?: "blog" }) {
  const home = isComingSoon ? [] : [
    { href: "/#treatments", label: "Treatments" },
    { href: "/#visit-steps", label: "Your visit" },
  ];
  const links = [...home, { href: "/blogs", label: "Blog", key: "blog" }, ...(isComingSoon ? [] : [{ href: "/#visit-us", label: "Find us" }])];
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
          <a className="btn btn-primary" href={isComingSoon ? "/#notify" : "/#book"}>{isComingSoon ? "Get notified" : "Book a visit"}</a>
        </nav>
      </header>
    </>
  );
}
