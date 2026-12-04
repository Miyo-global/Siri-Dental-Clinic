import { JsonLd } from "@/components/JsonLd";
import { BetaChrome } from "@/components/BetaChrome";
import { CookieNotice } from "@/components/CookieNotice";
import { SiteToast } from "@/components/site/SiteToast";
import { ChatWidget } from "@/components/site/ChatWidget";
import { orgJsonLd } from "@/lib/seo";
import { isBeta } from "@/lib/site";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={orgJsonLd()} />
      {children}
      <CookieNotice />
      <ChatWidget />
      <SiteToast />
      {isBeta ? <BetaChrome /> : null}
    </>
  );
}
