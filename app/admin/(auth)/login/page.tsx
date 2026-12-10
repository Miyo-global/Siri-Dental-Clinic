import { redirect } from "next/navigation";
import { demoLogins, getStaff } from "@/lib/auth";
import { ROLE_LABEL, type Role } from "@/lib/permissions";

// Shown beside the form so staff know which account to use. Everyone signs in with their own password.
const ROLE_HINT: [Role, string][] = [
  ["owner", "The whole clinic, staff and settings"],
  ["admin", "Everything except the owner account"],
  ["manager", "Branches, staff below them, reports"],
  ["receptionist", "Front desk: leads, bookings, check-in, invoices"],
  ["doctor", "Their own patients, visits and notes"],
  ["assistant", "Patients of their branch, chairside"],
  ["marketing", "Leads, campaigns, reports and the blog"],
  ["support", "Streamline OS team, read only, logged"],
  ["editor", "Publishes and manages the blog"],
  ["reviewer", "Checks posts before they go live"],
  ["writer", "Drafts blog posts"],
];
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string; setup?: string; idle?: string; reset?: string }> }) {
  if (await getStaff().catch(() => null)) redirect("/admin");
  const sp = await searchParams;
  const demo = Object.keys(await demoLogins()).map((role) => ({ role, label: role === "support" ? "Support" : ROLE_LABEL[role as Role] ?? role }));
  return (
    <main id="main" className="center-page auth-split">
      <aside className="auth-brand" aria-label="Who signs in here">
        <p className="auth-logo"><img className="brand-mark" src="/icon.svg" alt="" aria-hidden /> Siri Dental <small>Clinic CRM</small></p>
        <h2>One sign-in for every role</h2>
        <p>Use your own email or mobile. What you see after signing in depends on your role.</p>
        <ul className="auth-roles">
          {ROLE_HINT.map(([r, hint]) => <li key={r}><strong>{ROLE_LABEL[r]}</strong><span>{hint}</span></li>)}
        </ul>
      </aside>
      <div className="card narrow auth-card">
        <p className="eyebrow">Siri Dental Streamline OS</p>
        <h1>Sign in</h1>
        {sp.expired && <p className="banner tone-info" role="status"><span aria-hidden>i</span>Your session ended. Please sign in again.</p>}
        {sp.idle && <p className="banner tone-info" role="status"><span aria-hidden>i</span>You were signed out after 15 minutes without activity.</p>}
        {sp.reset && <p className="banner tone-success" role="status"><span aria-hidden>✓</span>Password changed. Sign in with the new one.</p>}
        {sp.setup && <p className="banner tone-success" role="status"><span aria-hidden>✓</span>Account created. Sign in to continue.</p>}
        <LoginForm demo={demo} />
      </div>
    </main>
  );
}
