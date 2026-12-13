import Link from "next/link";

/** Shown with HTTP 403 when Denied (forbidden()) runs on a page the role may not open. */
export default function AdminForbidden() {
  return (
    <div className="card denied" role="alert">
      <p className="eyebrow">Permission needed</p>
      <h1>You cannot open this page</h1>
      <p className="sub">Your role does not include this. Ask an admin if you need access.</p>
      <p><Link className="btn" href="/admin">Back to overview</Link></p>
    </div>
  );
}
