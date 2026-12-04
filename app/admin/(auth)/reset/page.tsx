import { ResetForm } from "./ResetForm";

export const metadata = { title: "Choose a new password", robots: { index: false, follow: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <main id="main" className="center-page">
      <div className="card narrow auth-card">
        <p className="eyebrow">Siri Dental Streamline OS</p>
        <h1>Choose a new password</h1>
        {sp.token && !sp.error ? <ResetForm token={sp.token} /> : (
          <p className="banner tone-error" role="alert"><span aria-hidden>✕</span>This reset link is invalid or has expired. <a href="/admin/forgot">Ask for a new one</a>.</p>
        )}
      </div>
    </main>
  );
}
