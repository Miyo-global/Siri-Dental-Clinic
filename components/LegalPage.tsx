import { BlogShell } from "./BlogShell";
import { JsonLd } from "./JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";

export function LegalPage({ eyebrow, title, path, updated, children }: { eyebrow: string; title: string; path: string; updated: string; children: React.ReactNode }) {
  return (
    <BlogShell>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: title, path }])} />
      <div className="legal">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="mono">Last updated <time dateTime={updated}>{new Date(updated).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</time></p>
        {children}
      </div>
    </BlogShell>
  );
}
