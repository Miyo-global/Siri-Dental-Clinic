import { LogoMark } from "./Logo";
import { BUSINESS } from "@/lib/site";
import { TREATMENTS, treatmentTitle } from "@/lib/miyapur";

export function SiteFooter() {
  return (
    <>
      <footer className="site-foot">
        <div className="foot-cols">
          <div>
            <a className="brand" href="/"><LogoMark />Siri Dental Hospital</a>
            <address>
              Shop No 8 and 9, Mamata Estate,<br />Beside Axis Bank, Allwyn X Roads,<br />Miyapur, Hyderabad, Telangana {BUSINESS.postalCode}
            </address>
            <p>Phone and WhatsApp: <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a></p>
          </div>
          <nav aria-label="Treatments">
            <h2>Treatments</h2>
            <ul>{TREATMENTS.map((t) => <li key={t.slug}><a href={`/treatments/${t.slug}`}>{treatmentTitle(t)}</a></li>)}</ul>
          </nav>
          <nav aria-label="Quick links">
            <h2>Quick links</h2>
            <ul>
              <li><a href="/dentist-in-miyapur">Dentist in Miyapur</a></li>
              <li><a href="/dentist-in-madinaguda">Dentist in Madinaguda</a></li>
              <li><a href="/treatments">Treatments</a></li>
              <li><a href="/blogs">Blog</a></li>
              <li><a href="/book">Book a Visit</a></li>
              <li><a href="/contact">Contact</a></li>
            </ul>
          </nav>
          <div>
            <h2>Areas we serve</h2>
            <ul>{BUSINESS.areas.map((a) => <li key={a}>{a}</li>)}</ul>
          </div>
        </div>
        <p className="foot-disclaimer">This website gives general information about dental health. It is not a diagnosis and it does not promise any result. If you have severe swelling, trouble breathing or swallowing, or heavy bleeding, go to the nearest hospital emergency department straight away.</p>
        <div className="foot-bar">
          <span>&copy; {new Date().getFullYear()} Siri Dental Hospital, Miyapur. All rights reserved.</span>
          <span><a href="/privacy">Privacy Policy</a> | <a href="/terms">Terms of Use</a> | <a href="/medical-disclaimer">Medical Disclaimer</a></span>
        </div>
      </footer>
      <nav className="mbar" aria-label="Quick actions">
        <a href={BUSINESS.phoneHref}>Call</a>
        <a href="/book">Book</a>
        <a href={BUSINESS.maps} target="_blank" rel="noopener noreferrer">Directions</a>
      </nav>
    </>
  );
}
