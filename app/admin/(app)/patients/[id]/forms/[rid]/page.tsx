import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { formatIst } from "@/lib/admin/ist";
import { Denied } from "../../../../../_components/ui";
import { Letterhead, printablePatient } from "../../Letterhead";

export const metadata = { title: "Signed form", robots: { index: false, follow: false } };

export default async function SignedFormPage({ params }: { params: Promise<{ id: string; rid: string }> }) {
  const p = await params;
  const r = await printablePatient(p.id, "patients.view", "form");
  if (r.denied) return <Denied what="signed forms" />;
  const rid = Number(p.rid);
  if (!Number.isInteger(rid) || rid < 1 || rid > 2_147_483_647) notFound();
  const [f] = await db().select({ f: schema.formResponses, by: schema.user.name }).from(schema.formResponses)
    .leftJoin(schema.user, eq(schema.user.id, schema.formResponses.createdBy))
    .where(and(eq(schema.formResponses.id, rid), eq(schema.formResponses.patientId, r.pt.id)));
  if (!f) notFound();
  const answers = Object.entries(f.f.answers);
  return (
    <article className="card stack">
      <Letterhead clinic={r.clinic} pt={r.pt} title={f.f.title} date={f.f.createdAt} back={`/admin/patients/${r.pt.id}#forms-h`} />
      <div style={{ whiteSpace: "pre-wrap" }}>{f.f.body.split("\n").filter((l) => !l.trim().endsWith("?")).join("\n")}</div>
      {answers.length > 0 && <dl className="stack">{answers.map(([q, a]) => <div key={q}><dt><strong>{q}</strong></dt><dd>{a || "No answer"}</dd></div>)}</dl>}
      <div className="stack">
        {f.f.signature && <img src={f.f.signature} alt={`Signature of ${f.f.signedName}`} width={300} height={100} style={{ border: "1px solid var(--line)", background: "#fff" }} />}
        <p>Signed by <strong>{f.f.signedName}</strong> on {formatIst(f.f.createdAt)}. Witnessed by {f.by ?? "staff"}.</p>
      </div>
    </article>
  );
}
