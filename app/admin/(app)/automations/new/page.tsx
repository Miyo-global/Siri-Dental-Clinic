import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { TEMPLATES } from "@/lib/crm/automation-rules";
import { Denied, PageHead } from "../../../_components/ui";
import { Builder, type Initial } from "../Builder";
import css from "../automations.module.css";

export const metadata = { title: "New automation", robots: { index: false, follow: false } };

export default async function NewAutomation({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "automations.manage")) return <Denied what="automations" />;
  const { template } = await searchParams;
  const t = TEMPLATES.find((x) => x.key === template);
  const staff = await db().select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(eq(schema.user.active, true)).orderBy(asc(schema.user.name));
  const initial: Initial = t
    ? { name: t.name, trigger: t.trigger, active: false, conditions: t.conditions, actions: t.actions }
    : { name: "", trigger: "lead.created", active: true, conditions: [], actions: [] };

  return (
    <>
      <PageHead eyebrow="Automations" title="New automation" sub={<Link href="/admin/automations">Back to automations</Link>} />
      <section className="card">
        <h2>Start from a template</h2>
        <p className="sub">Fills in the form below. Nothing is saved until you press Save.</p>
        <div className={css.templates}>
          {TEMPLATES.map((x) => (
            <Link key={x.key} href={`/admin/automations/new?template=${x.key}`} aria-current={x.key === template ? "true" : undefined}>{x.name}</Link>
          ))}
        </div>
      </section>
      <Builder key={template ?? "blank"} initial={initial} staff={staff} />
    </>
  );
}
