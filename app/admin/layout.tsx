import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Inter } from "next/font/google";
import { Toaster } from "./_components/toast";
import { Motion } from "./_components/Motion";
import "./tw.css";
import "./admin.css";

const crm = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap", variable: "--font-crm" });

export const metadata: Metadata = {
  title: { default: "Siri Dental CRM", template: "%s | Siri Dental CRM" },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export const dynamic = "force-dynamic";

// With no saved choice, follow the device setting before first paint.
const THEME_BOOT = `(function(){try{var e=document.currentScript.parentElement;if(!e.getAttribute('data-theme')&&matchMedia('(prefers-color-scheme: dark)').matches)e.setAttribute('data-theme','dark')}catch(_){}})()`;

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  const saved = (await cookies()).get("adm-theme")?.value;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const theme = saved === "dark" || saved === "light" ? saved : undefined;
  return (
    // The boot script may add data-theme before React hydrates; that difference is expected.
    <div className={`adm ${crm.variable}`} data-theme={theme} suppressHydrationWarning>
      {!theme && <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />}
      <Motion>{children}</Motion>
      <Toaster />
    </div>
  );
}
