import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { MiyapurHome } from "@/components/MiyapurHome";
import { buildMetadata } from "@/lib/seo";
import { isComingSoon } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "Dentist in Miyapur and Madinaguda | Siri Dental Hospital",
  absoluteTitle: true,
  description: "Siri Dental Hospital, Allwyn X Roads, Miyapur, beside Axis Bank. Braces, root canal, implants, cleaning and kids dentistry. Call or WhatsApp 78420 46626.",
  path: "/",
});

export default function Home() {
  return isComingSoon ? <ComingSoon /> : <MiyapurHome />;
}
