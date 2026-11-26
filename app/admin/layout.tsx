import type { Metadata } from "next";
import { Toaster } from "./_components/toast";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Siri Dental Admin", template: "%s | Siri Dental Admin" },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export const dynamic = "force-dynamic";

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm">
      {children}
      <Toaster />
    </div>
  );
}
