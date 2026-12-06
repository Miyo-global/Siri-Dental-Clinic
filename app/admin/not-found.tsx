import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="center-page">
      <div className="card narrow">
        <p className="eyebrow">Not found</p>
        <h1>We could not find that page</h1>
        <p className="sub">It may have been moved or deleted, or it is outside the records your role can see.</p>
        <p><Link className="btn primary" href="/admin">Back to overview</Link></p>
      </div>
    </div>
  );
}
