import Script from "next/script";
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
      <Script src="https://www.googletagmanager.com/gtm.js?id=GTM-K6RZ8JVX" strategy="afterInteractive" />
      <Script id="gtag-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}
      </Script>
      <JsonLd data={orgJsonLd()} />
      {children}
      <CookieNotice />
      <ChatWidget />
      <SiteToast />
      {isBeta ? <BetaChrome /> : null}
    </>
  );
}
