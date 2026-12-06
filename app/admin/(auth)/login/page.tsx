import { redirect } from "next/navigation";
import { demoLogins, getStaff } from "@/lib/auth";
import { ROLE_LABEL, type Role } from "@/lib/permissions";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string; setup?: string; idle?: string; reset?: string }> }) {
  if (await getStaff().catch(() => null)) redirect("/admin");
  const sp = await searchParams;
  const demo = Object.keys(await demoLogins()).map((role) => ({ role, label: role === "support" ? "Support" : ROLE_LABEL[role as Role] ?? role }));
  return (
    <main id="main" className="center-page">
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
