import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { Nav, type NavItem } from "../_components/Nav";
import { SignOut } from "../_components/SignOut";

const ROLE_LABEL = { writer: "Writer", reviewer: "Reviewer", editor: "Editor", admin: "Admin" } as const;

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(schema.posts).where(eq(schema.posts.status, "in_review"));
  const items: (NavItem & { show: boolean })[] = [
    { href: "/admin", label: "Overview", show: true },
    { href: "/admin/posts", label: "Posts", show: true },
    { href: "/admin/workflow", label: "Workflow", show: true },
    { href: "/admin/review", label: "Review queue", badge: n, show: can(s.role, "post.review") },
    { href: "/admin/calendar", label: "Calendar", show: true },
    { href: "/admin/media", label: "Media", show: true },
    { href: "/admin/categories", label: "Categories", show: true },
    { href: "/admin/tags", label: "Tags", show: true },
    { href: "/admin/authors", label: "Authors", show: true },
    { href: "/admin/redirects", label: "Redirects", show: can(s.role, "redirects.manage") },
    { href: "/admin/feedback", label: "Feedback", show: can(s.role, "feedback.view") },
    { href: "/admin/audit", label: "Audit log", show: can(s.role, "audit.view") },
    { href: "/admin/settings", label: "Settings", show: can(s.role, "settings.manage") },
  ];
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="side">
        <Link href="/admin" className="brand">
          <span className="brand-mark" aria-hidden>S</span>
          <span><strong>Siri Dental</strong><small>Blog studio</small></span>
        </Link>
        <details className="side-menu" open>
          <summary>Menu</summary>
          <Nav items={items.filter((i) => i.show).map(({ show: _s, ...i }) => i)} />
        </details>
      </aside>
      <div className="frame">
        <header className="top">
          <Link href="/admin/posts/new" className="btn primary sm">New post</Link>
          <div className="who">
            <span className="who-name">{s.name}</span>
            <span className="who-role">{ROLE_LABEL[s.role]}</span>
          </div>
          <Link href="/admin/security" className="btn ghost sm">Security</Link>
          <SignOut />
        </header>
        {!s.mfa && (
          <div className="banner tone-warning" role="note">
            <span aria-hidden>!</span>
            <p><strong>Two-step sign-in is off.</strong> Turn it on to protect patient-facing content. Publishing stays locked until you do. <Link href="/admin/security">Set it up now</Link></p>
          </div>
        )}
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
