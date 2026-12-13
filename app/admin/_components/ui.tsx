import Link from "next/link";
import { forbidden } from "next/navigation";
import type { ReactNode } from "react";

export const STATUS: Record<string, { label: string; tone: string; icon: string }> = {
  draft: { label: "Draft", tone: "neutral", icon: "○" },
  in_review: { label: "In review", tone: "warning", icon: "!" },
  approved: { label: "Approved", tone: "success", icon: "✓" },
  scheduled: { label: "Scheduled", tone: "info", icon: "◷" },
  published: { label: "Published", tone: "success", icon: "●" },
  archived: { label: "Archived", tone: "neutral", icon: "▢" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: "neutral", icon: "•" };
  return <span className={`badge tone-${s.tone}`}><span aria-hidden>{s.icon}</span>{s.label}</span>;
}

export function Pill({ tone, icon, children }: { tone: "success" | "warning" | "error" | "info" | "neutral"; icon: string; children: ReactNode }) {
  return <span className={`badge tone-${tone}`}><span aria-hidden>{icon}</span>{children}</span>;
}

export function PageHead({ eyebrow, title, sub, actions }: { eyebrow?: string; title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {actions && <div className="head-actions">{actions}</div>}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <svg aria-hidden viewBox="0 0 64 64" width="56" height="56"><circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M22 34c3 4 7 6 10 6s7-2 10-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      <h2>{title}</h2>
      {children && <div className="sub">{children}</div>}
    </div>
  );
}

/**
 * "Permission needed". As a whole page it answers 403 (forbidden() renders app/admin/(app)/forbidden.tsx).
 * Pass inline for a section inside a page the person may otherwise see.
 */
export function Denied({ what = "this page", inline = false }: { what?: string; inline?: boolean }) {
  if (!inline) forbidden();
  return (
    <div className="card denied" role="alert">
      <p className="eyebrow">Permission needed</p>
      <h1>You cannot open {what}</h1>
      <p className="sub">Your role does not include this. Ask an admin if you need access.</p>
      <p><Link className="btn" href="/admin">Back to overview</Link></p>
    </div>
  );
}
