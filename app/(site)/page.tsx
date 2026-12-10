import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { LegacyHome } from "@/components/LegacyHome";
import { buildMetadata } from "@/lib/seo";
import { isComingSoon } from "@/lib/site";

export const metadata: Metadata = isComingSoon
  ? buildMetadata({ title: "Siri Dental Hospital, Miyapur | New website soon", absoluteTitle: true, description: "Siri Dental Hospital is a dental clinic at Allwyn X Roads, Miyapur, beside Axis Bank. Every step explained. Read our blog and get notified the day the new website opens.", path: "/" })
  : buildMetadata({ title: "Dentist in Miyapur and Madinaguda | Siri Dental Hospital", absoluteTitle: true, description: "Siri Dental Hospital, Allwyn X Roads, Miyapur, beside Axis Bank. Braces, root canal, implants, cleaning and kids dentistry. Call or WhatsApp 78420 46626.", path: "/", image: "/assets/hero-ending.jpg", imageAlt: "A mint dental chair in a quiet, sunlit treatment room" });

export default function Home() {
  return isComingSoon ? <ComingSoon /> : <LegacyHome />;
}
