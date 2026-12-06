import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can, usesBlog } from "@/lib/permissions";
import { r2Configured } from "@/lib/r2";
import { mediaName } from "@/lib/slug";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate } from "@/lib/admin/ist";
import { deleteMedia, updateMedia } from "../../_actions/content";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";
import { Uploader } from "./Uploader";

export const metadata = { title: "Media library", robots: { index: false, follow: false } };

export default async function MediaPage() {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const items = await db().select().from(schema.media).orderBy(desc(schema.media.createdAt)).limit(200);
  const ready = r2Configured();
  return (
    <>
      <PageHead eyebrow="Assets" title="Media library" sub="Every image needs alt text and confirmed consent before it can be used." />
      {!ready ? (
        <div className="banner tone-error" role="alert"><span aria-hidden>✕</span><p><strong>R2 keys not configured.</strong> Uploads are off until R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET and R2_PUBLIC_URL are set.</p></div>
      ) : can(s.role, "media.upload") ? <Uploader /> : null}
      {!items.length ? <div className="card"><Empty title="No images yet">Uploaded images will appear here.</Empty></div> : (
        <ul className="media-grid">
          {items.map((m) => (
            <li key={m.id} className="card media-item">
              <img src={m.url} alt={m.alt} loading="lazy" width={m.width ?? undefined} height={m.height ?? undefined} />
              <p className="strong media-name" title={m.r2Key}>{mediaName(m.url)}</p>
              <p className="meta">{m.width && m.height ? `${m.width} × ${m.height}` : "Size unknown"} · {m.size ? `${Math.round(m.size / 1024)} KB` : ""} · {formatIstDate(m.createdAt)}</p>
              {m.consentConfirmed ? <Pill tone="success" icon="✓">Consent confirmed</Pill> : <Pill tone="warning" icon="!">Consent missing</Pill>}
              <details>
                <summary>Edit details</summary>
                <ActionForm action={updateMedia} success="Image updated.">
                  <input type="hidden" name="id" value={m.id} />
                  <label className="field"><span>Alt text</span><input name="alt" defaultValue={m.alt} required minLength={3} /></label>
                  <label className="field"><span>Caption</span><input name="caption" defaultValue={m.caption || ""} /></label>
                  <label className="field"><span>Credit</span><input name="credit" defaultValue={m.credit || ""} /></label>
                  <label className="field"><span>Image URL</span><input readOnly value={m.url} /></label>
                  <button className="btn sm">Save</button>
                </ActionForm>
                {can(s.role, "media.delete") && (
                  <ActionForm action={deleteMedia} success="Image deleted." confirm="Delete this image for good?" hideClosest=".media-item">
                    <input type="hidden" name="id" value={m.id} />
                    <button className="btn sm danger">Delete image</button>
                  </ActionForm>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
