import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({ title: "Medical disclaimer", path: "/medical-disclaimer", description: "Siri Dental articles are general dental information reviewed by our dentists. They are not a diagnosis, and no treatment result is ever promised or guaranteed." });

export default function Disclaimer() {
  return (
    <LegalPage eyebrow="Legal" title="Medical disclaimer" path="/medical-disclaimer" updated="2026-11-26">
      <p>Everything on this website is general information about dental health. It is written by our team and reviewed by a qualified dentist before it is published.</p>
      <h2>Not a diagnosis</h2>
      <p>No article can tell what is happening in your own mouth. Only an examination can. If you have pain, swelling or bleeding, please see a dentist.</p>
      <h2>No promised results</h2>
      <p>Every person heals and responds to treatment differently. We never promise a cure or a guaranteed outcome.</p>
      <h2>Emergencies</h2>
      <p>For severe swelling, trouble breathing or swallowing, or heavy bleeding, go to the nearest hospital emergency department straight away.</p>
    </LegalPage>
  );
}
