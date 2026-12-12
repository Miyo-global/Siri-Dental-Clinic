import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { AUDIT_EVERY_VIEW, can, ROLE_LABEL, usesBlog } from "@/lib/permissions";
import { headers } from "next/headers";
import { audit } from "@/lib/audit";
import { requireStaff } from "@/lib/admin/guard";
import { appointmentScope } from "@/lib/crm/scope";
import { SideMenu, type NavItem } from "../_components/Nav";
import { ThemeToggle } from "../_components/ThemeToggle";
import { AccountMenu } from "../_components/AccountMenu";
import { CommandMenu } from "../_components/CommandMenu";
import { IdleLock } from "../_components/IdleLock";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  if (AUDIT_EVERY_VIEW.includes(s.role)) await audit(s, "support.page_view", "page", (await headers()).get("x-adm-path") ?? "/admin");
  const blog = usesBlog(s.role);
  const [[review], [fresh], [req]] = await Promise.all([
    blog ? db().select({ n: sql<number>`count(*)::int` }).from(schema.posts).where(eq(schema.posts.status, "in_review")) : Promise.resolve([{ n: 0 }]),
    can(s.role, "leads.view") ? db().select({ n: sql<number>`count(*)::int` }).from(schema.leads).where(and(eq(schema.leads.stage, "new"))) : Promise.resolve([{ n: 0 }]),
    can(s.role, "appointments.view") ? db().select({ n: sql<number>`count(*)::int` }).from(schema.appointments).where(and(eq(schema.appointments.status, "requested"), appointmentScope(s))) : Promise.resolve([{ n: 0 }]),
  ]);
  const requested = req.n || undefined;
  const C = "Clinic", G = "Growth", B = "Blog", A = "Admin";
  const items: (NavItem & { show: boolean })[] = [
    { href: "/admin", label: "Overview", show: true },
    { href: "/admin/notifications", label: "Notifications", show: can(s.role, "crm.view") },
    { href: "/admin/tasks", label: "Tasks", show: can(s.role, "crm.view") },
    { href: "/admin/patients", label: "Patients", group: C, show: can(s.role, "patients.view") },
    { href: "/admin/appointments", label: "Appointments", badge: requested, group: C, show: can(s.role, "appointments.view") },
    { href: "/admin/schedule", label: "Schedule board", group: C, show: can(s.role, "appointments.view") },
    { href: "/admin/recalls", label: "Recalls", group: C, show: can(s.role, "patients.view") },
    { href: "/admin/lab", label: "Lab work", group: C, show: can(s.role, "patients.clinical") },
    { href: "/admin/invoices", label: "Invoices", group: C, show: can(s.role, "invoices.view") },
    { href: "/admin/payments", label: "Payments", group: C, show: can(s.role, "invoices.view") },
    { href: "/admin/services", label: "Services", group: C, show: can(s.role, "crm.settings") || can(s.role, "invoices.view") },
    { href: "/admin/inventory", label: "Inventory", group: C, show: can(s.role, "crm.settings") || can(s.role, "appointments.edit") },
    { href: "/admin/expenses", label: "Expenses", group: C, show: can(s.role, "crm.settings") },
    { href: "/admin/leads", label: "Leads", badge: fresh.n, group: G, show: can(s.role, "leads.view") },
    { href: "/admin/inbox", label: "Inbox", group: G, show: can(s.role, "inbox.use") },
    { href: "/admin/campaigns", label: "Campaigns and templates", group: G, show: can(s.role, "campaigns.manage") },
    { href: "/admin/automations", label: "Automations", group: G, show: can(s.role, "automations.manage") },
    { href: "/admin/reports", label: "Reports", group: G, show: can(s.role, "reports.view") },
    { href: "/admin/reviews", label: "Reviews", group: G, show: can(s.role, "leads.view") },
    { href: "/admin/referrals", label: "Referrals", group: G, show: can(s.role, "patients.view") },
    { href: "/admin/memberships", label: "Memberships", group: G, show: can(s.role, "patients.view") },
    { href: "/admin/posts", label: "Posts", group: B, show: blog },
    { href: "/admin/workflow", label: "Workflow", group: B, show: blog },
    { href: "/admin/review", label: "Review queue", badge: review.n, group: B, show: can(s.role, "post.review") },
    { href: "/admin/calendar", label: "Content calendar", group: B, show: blog },
    { href: "/admin/media", label: "Media", group: B, show: blog },
    { href: "/admin/categories", label: "Categories", group: B, show: blog },
    { href: "/admin/tags", label: "Tags", group: B, show: blog },
    { href: "/admin/authors", label: "Authors", group: B, show: blog },
    { href: "/admin/redirects", label: "Redirects", group: B, show: can(s.role, "redirects.manage") },
    { href: "/admin/feedback", label: "Feedback", group: B, show: can(s.role, "feedback.view") },
    { href: "/admin/connectors", label: "Connectors", group: A, show: can(s.role, "connectors.manage") },
    { href: "/admin/webhooks", label: "Webhooks", group: A, show: can(s.role, "webhooks.manage") },
    { href: "/admin/clinic", label: "Clinic setup", group: A, show: can(s.role, "crm.settings") },
    { href: "/admin/forms", label: "Consent forms", group: A, show: can(s.role, "crm.settings") },
    { href: "/admin/audit", label: "Audit log", group: A, show: can(s.role, "audit.view") },
    { href: "/admin/staff", label: "Staff and roles", group: A, show: can(s.role, "users.manage") },
    { href: "/admin/settings", label: "Site settings", group: A, show: can(s.role, "settings.manage") },
    { href: "/admin/account", label: "My profile", group: A, show: true },
    { href: "/admin/help", label: "Help", group: A, show: true },
  ];
  const nav = items.filter((i) => i.show).map(({ show: _show, ...i }) => i);
  const actions = [
    can(s.role, "leads.edit") && { href: "/admin/leads/new", label: "New lead" },
    can(s.role, "patients.edit") && { href: "/admin/patients/new", label: "New patient" },
    can(s.role, "appointments.edit") && { href: "/admin/appointments/new", label: "New appointment" },
    can(s.role, "invoices.edit") && { href: "/admin/invoices/new", label: "New invoice" },
    blog && { href: "/admin/posts/new", label: "New post" },
  ].filter((a): a is { href: string; label: string } => !!a);
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="side">
        <Link href="/admin" className="brand">
          <img className="brand-mark" src="/icon.svg" alt="" aria-hidden />
          <span><strong>Siri Dental</strong><small>Clinic CRM</small></span>
        </Link>
        <SideMenu items={nav} />
      </aside>
      <div className="frame">
        <header className="top">
          {can(s.role, "leads.edit") ? <Link href="/admin/leads/new" className="btn primary sm">New lead</Link>
            : can(s.role, "patients.edit") ? <Link href="/admin/patients/new" className="btn primary sm">New patient</Link>
            : blog ? <Link href="/admin/posts/new" className="btn primary sm">New post</Link> : <span />}
          <CommandMenu items={nav} actions={actions} />
          <ThemeToggle />
          <AccountMenu name={s.name} role={ROLE_LABEL[s.role]} />
        </header>
        <IdleLock />
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
