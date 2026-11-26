"use client";

export default function AdminError({ reset, error }: { reset: () => void; error: Error & { digest?: string } }) {
  return (
    <div className="center-page">
      <div className="card narrow" role="alert">
        <p className="eyebrow">Something went wrong</p>
        <h1>This page could not load</h1>
        <p className="sub">Your work is safe. Try again, or go back to the overview.{error.digest ? ` Reference: ${error.digest}` : ""}</p>
        <div className="row">
          <button type="button" className="btn primary" onClick={reset}>Try again</button>
          <a className="btn" href="/admin">Overview</a>
        </div>
      </div>
    </div>
  );
}
