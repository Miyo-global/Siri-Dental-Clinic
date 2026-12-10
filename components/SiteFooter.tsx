import { LogoMark } from "./Logo";
import { BUSINESS } from "@/lib/site";
import { TREATMENTS, treatmentTitle } from "@/lib/miyapur";

const ul = { listStyle: "none", margin: "8px 0 0", padding: 0, display: "grid", gap: 6 } as const;

export function SiteFooter() {
  return (
    <>
      <div className="mbar" role="group" aria-label="Quick actions">
        <a className="btn btn-ghost" href={BUSINESS.phoneHref}>Call</a>
        <a className="btn btn-primary" href="/book">Book</a>
        <a className="btn btn-ghost" href={BUSINESS.maps} target="_blank" rel="noopener noreferrer">Directions</a>
      </div>
      <footer>
        <div className="wrap" style={{ alignItems: "flex-start" }}>
          <div>
            <a className="brand" href="/"><LogoMark />Siri Dental Hospital</a>
            <address style={{ fontStyle: "normal", marginTop: 10 }}>
              Shop No 8 and 9, Mamata Estate,<br />Beside Axis Bank, Allwyn X Roads,<br />Miyapur, Hyderabad, Telangana {BUSINESS.postalCode}
              <br />Phone and WhatsApp: <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>
            </address>
          </div>
          <div><b>Treatments</b><ul style={ul}>{TREATMENTS.map((t) => <li key={t.slug}><a href={`/treatments/${t.slug}`}>{treatmentTitle(t)}</a></li>)}</ul></div>
          <div><b>Quick links</b><ul style={ul}>
            <li><a href="/dentist-in-miyapur">Dentist in Miyapur</a></li>
            <li><a href="/dentist-in-madinaguda">Dentist in Madinaguda</a></li>
            <li><a href="/treatments">Treatments</a></li>
            <li><a href="/blogs">Blog</a></li>
            <li><a href="/book">Book a Visit</a></li>
            <li><a href="/contact">Contact</a></li>
          </ul></div>
          <div><b>Areas we serve</b><ul style={ul}>{BUSINESS.areas.map((a) => <li key={a}>{a}</li>)}</ul></div>
        </div>
        <p style={{ maxWidth: "90ch", margin: "28px 0 0" }}>This website gives general information about dental health. It is not a diagnosis and it does not promise any result. If you have severe swelling, trouble breathing or swallowing, or heavy bleeding, go to the nearest hospital emergency department straight away.</p>
        <div className="wrap" style={{ marginTop: 20 }}>
          <span>&copy; {new Date().getFullYear()} Siri Dental Hospital, Miyapur. All rights reserved.</span>
          <span><a href="/privacy">Privacy Policy</a> | <a href="/terms">Terms of Use</a> | <a href="/medical-disclaimer">Medical Disclaimer</a></span>
        </div>
      </footer>
    </>
  );
}
