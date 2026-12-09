import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/admin/guard";
import { usesBlog } from "@/lib/permissions";
import { Denied, PageHead } from "../../../../_components/ui";
import { previewHtml } from "./load";

export const metadata = { title: "Preview", robots: { index: false, follow: false } };

const SIZES = [{ w: 390, f: 0.8, label: "Phone, 390 px" }, { w: 768, f: 0.5, label: "Tablet, 768 px" }, { w: 1440, f: 0.4, label: "Desktop, 1440 px" }];
const H = 900;

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const { id } = await params;
  const doc = await previewHtml(s, id);
  if (!doc) notFound();
  return (
    <div className="studio studio-preview">
      <PageHead eyebrow="Multi-device preview" title={doc.title} sub="Shows the last saved version. Save in the editor to refresh."
        actions={<><Link className="btn" href={`/admin/posts/${id}`}>Back to editor</Link><a className="btn ghost" href={`/admin/posts/${id}/preview/frame`} target="_blank" rel="noopener">Open full page</a></>} />
      <div className="devices">
        {SIZES.map((sz) => (
          <figure key={sz.w} className="device">
            <figcaption className="studio-device-cap"><span aria-hidden className="studio-dots"><i /><i /><i /></span>{sz.label}</figcaption>
            <div className="device-clip" style={{ width: sz.w * sz.f, height: H * sz.f }}>
              <iframe title={`Preview at ${sz.label}`} srcDoc={doc.html} sandbox="" width={sz.w} height={H} style={{ transform: `scale(${sz.f})` }} />
            </div>
          </figure>
        ))}
      </div>
    </div>
  );
}
