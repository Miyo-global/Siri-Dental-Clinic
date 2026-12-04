import { ForgotForm } from "./ForgotForm";

export const metadata = { title: "Forgot password", robots: { index: false, follow: false } };

export default function ForgotPage() {
  return (
    <main id="main" className="center-page">
      <div className="card narrow auth-card">
        <p className="eyebrow">Siri Dental Streamline OS</p>
        <h1>Forgot password</h1>
        <ForgotForm />
      </div>
    </main>
  );
}
