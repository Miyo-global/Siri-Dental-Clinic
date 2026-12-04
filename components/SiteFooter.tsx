import { LogoMark } from "./Logo";
import { BUSINESS } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer>
      <div className="wrap">
        <a className="brand" href="/"><LogoMark />Siri Dental</a>
        <address>
          {BUSINESS.street}, {BUSINESS.locality}, {BUSINESS.region} {BUSINESS.postalCode}
          <br /><a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>
        </address>
        <nav aria-label="Footer">
          <ul>
            <li><a href="/treatments">Treatments</a></li>
            <li><a href="/contact">Contact</a></li>
            <li><a href="/blogs">Blog</a></li>
            <li><a href="/privacy">Privacy</a></li>
            <li><a href="/terms">Terms</a></li>
            <li><a href="/medical-disclaimer">Medical disclaimer</a></li>
          </ul>
        </nav>
        <span>&copy; {new Date().getFullYear()} Siri Dental</span>
      </div>
    </footer>
  );
}
