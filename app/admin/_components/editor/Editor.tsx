"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { EditorContent, useEditor, type Editor as TipTap } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import { publishBlockers, seoScore } from "@/lib/seo-score";
import { slugify } from "@/lib/slug";
import { readTime, wordCount } from "@/lib/text";
import { videoEmbedUrl } from "@/lib/admin/embed";
import { formatIst, utcToIstLocal } from "@/lib/admin/ist";
import {
  addComment, deletePost, publishPost, resolveComment, savePost, schedulePost,
  submitForReview, unpublishPost, unschedulePost,
} from "../../_actions/posts";
import { ActionForm } from "../ActionForm";
import { toast } from "../toast";
import { STATUS } from "../ui";
import { Callout, CtaBlock, Video } from "./nodes";
import { SeoPanel } from "./SeoPanel";
import type { AuthorOpt, CommentRow, EditorData, MediaOpt, Perms } from "./types";

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error" | "offline";
type Res = { ok: true } | { ok: false; error: string };
type Heading = { level: number; text: string; index: number };

const AUTOSAVE_MS = 10_000;

const fdOf = (o: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, String(v));
  return fd;
};

function outlineOf(ed: TipTap | null): Heading[] {
  if (!ed) return [];
  const out: Heading[] = [];
  let i = 0;
  ed.state.doc.forEach((n) => {
    if (n.type.name === "heading") out.push({ level: n.attrs.level, text: n.textContent || "Untitled section", index: i++ });
  });
  return out;
}

export function Editor({ initial, categories, authors, media, allTags, comments, perms }: {
  initial: EditorData;
  categories: { id: number; name: string }[];
  authors: AuthorOpt[];
  media: MediaOpt[];
  allTags: string[];
  comments: CommentRow[];
  perms: Perms;
}) {
  const router = useRouter();
  const [d, setD] = useState<EditorData>(initial);
  const [id, setId] = useState<number | undefined>(initial.id);
  const [slugTouched, setSlugTouched] = useState(!!initial.id);
  const [state, setState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(initial.updatedAt);
  const [outline, setOutline] = useState<Heading[]>([]);
  const [slash, setSlash] = useState<{ x: number; y: number } | null>(null);
  const [imgOpen, setImgOpen] = useState(false);
  const [tab, setTab] = useState<"seo" | "details" | "comments">("seo");
  const [busy, start] = useTransition();
  const dataRef = useRef(d);
  const idRef = useRef(id);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const imgDialog = useRef<HTMLDialogElement>(null);
  dataRef.current = d;
  idRef.current = id;

  const set = useCallback((p: Partial<EditorData>) => {
    setD((prev) => {
      const next = { ...prev, ...p };
      if (p.title !== undefined && !slugTouched && prev.status !== "published") next.slug = slugify(p.title);
      return next;
    });
    dirtyRef.current = true;
    setState("dirty");
  }, [slugTouched]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, protocols: ["https", "mailto", "tel"] }, codeBlock: false, code: false }),
      Image.configure({ inline: false }),
      Placeholder.configure({ placeholder: "Start writing. Type / for blocks." }),
      TableKit.configure({ table: { resizable: false } }),
      Callout, CtaBlock, Video,
    ],
    content: (initial.bodyJson as object) || initial.bodyHtml || "",
    editorProps: {
      attributes: { class: "prose", "aria-label": "Post body", role: "textbox", "aria-multiline": "true" },
      handleKeyDown: (view, event) => {
        if (event.key !== "/") return false;
        const { $from, empty } = view.state.selection;
        if (!empty || $from.parent.type.name !== "paragraph" || $from.parent.textContent.length) return false;
        const c = view.coordsAtPos($from.pos);
        setSlash({ x: c.left, y: c.bottom + 6 });
        return true;
      },
    },
    onCreate: ({ editor }) => setOutline(outlineOf(editor)),
    onUpdate: ({ editor }) => {
      setOutline(outlineOf(editor));
      set({ bodyHtml: editor.getHTML(), bodyJson: editor.getJSON() });
    },
  });

  const save = useCallback(async (explicit: boolean, note?: string): Promise<boolean> => {
    if (savingRef.current) return false;
    const snap = dataRef.current;
    if (!snap.title.trim()) {
      if (explicit) toast("Add a title before saving.", "warning");
      return false;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setState("offline");
      if (explicit) toast("You are offline. Your changes are kept on this page.", "warning");
      return false;
    }
    savingRef.current = true;
    setState("saving");
    try {
      const r = await savePost({
        ...snap, id: idRef.current,
        categoryId: snap.categoryId, authorId: snap.authorId, reviewerId: snap.reviewerId,
        robots: snap.robots as "index,follow", bodyJson: snap.bodyJson,
      }, { explicit, note });
      if (!r.ok) {
        setState("error");
        toast(`Save failed. ${r.error}`, "error");
        return false;
      }
      if (dataRef.current === snap) { dirtyRef.current = false; setState("saved"); } else setState("dirty");
      setSavedAt(r.savedAt);
      if (r.redirected) {
        toast(`Slug changed. A 301 redirect from /blogs/${snap.originalSlug} now points here.`, "info");
        setD((p) => ({ ...p, originalSlug: r.slug }));
      }
      if (!idRef.current) {
        idRef.current = r.id;
        setId(r.id);
        window.history.replaceState(null, "", `/admin/posts/${r.id}`);
      }
      if (explicit) toast("Saved.");
      return true;
    } catch {
      setState(navigator.onLine ? "error" : "offline");
      toast(navigator.onLine ? "Save failed. Please try again." : "You are offline. Changes are kept on this page.", "error");
      return false;
    } finally {
      savingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const t = setInterval(() => { if (dirtyRef.current) void save(false); }, AUTOSAVE_MS);
    const before = (e: BeforeUnloadEvent) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ""; } };
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void save(true); } };
    const online = () => { if (dirtyRef.current) void save(false); };
    const offline = () => setState("offline");
    window.addEventListener("beforeunload", before);
    window.addEventListener("keydown", key);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      clearInterval(t);
      window.removeEventListener("beforeunload", before);
      window.removeEventListener("keydown", key);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [save]);

  const { score, checks } = useMemo(() => seoScore({ ...d }), [d]);
  const blockers = useMemo(() => publishBlockers({ ...d, reviewedAt: d.reviewedAt ? new Date(d.reviewedAt) : null }), [d]);
  const words = useMemo(() => wordCount(d.bodyHtml), [d.bodyHtml]);
  const categoryName = categories.find((c) => c.id === d.categoryId)?.name;

  function runStatus(fn: (fd: FormData) => Promise<Res & { status?: string; scheduledFor?: string }>, extra: Record<string, string> = {}, msg = "Done.", confirmMsg?: string) {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    start(async () => {
      if (dirtyRef.current || !idRef.current) { const ok = await save(true); if (!ok) return; }
      try {
        const r = await fn(fdOf({ id: idRef.current!, ...extra }));
        if (!r.ok) { toast(r.error, "error"); return; }
        if ("status" in r && r.status) setD((p) => ({ ...p, status: r.status!, scheduledFor: r.scheduledFor ?? (r.status === "scheduled" ? p.scheduledFor : null) }));
        toast(msg);
        router.refresh();
      } catch { toast("That did not go through. Please try again.", "error"); }
    });
  }

  function slashRun(kind: string) {
    setSlash(null);
    const ch = editor?.chain().focus();
    if (!ch || !editor) return;
    switch (kind) {
      case "h2": ch.setHeading({ level: 2 }).run(); break;
      case "h3": ch.setHeading({ level: 3 }).run(); break;
      case "ul": ch.toggleBulletList().run(); break;
      case "ol": ch.toggleOrderedList().run(); break;
      case "quote": ch.toggleBlockquote().run(); break;
      case "table": ch.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); break;
      case "image": openImage(); break;
      case "video": insertVideo(); break;
      case "callout": ch.insertContent({ type: "callout", content: [{ type: "paragraph" }] }).run(); break;
      case "cta": ch.insertContent({ type: "ctaBlock" }).run(); break;
      case "faq":
        set({ faq: [...dataRef.current.faq, { q: "", a: "" }] });
        setTab("details");
        setTimeout(() => document.getElementById("faq-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
        break;
    }
  }

  function openImage() { setImgOpen(true); setTimeout(() => imgDialog.current?.showModal(), 0); }

  function insertVideo() {
    const raw = window.prompt("Paste a YouTube or Vimeo link");
    if (!raw) return;
    const src = videoEmbedUrl(raw);
    if (!src) { toast("That link is not a YouTube or Vimeo video.", "error"); return; }
    editor?.chain().focus().insertContent({ type: "video", attrs: { src } }).run();
  }

  function setLink() {
    if (!editor) return;
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link address (https://, /blogs/... or mailto:)", prev || "");
    if (url === null) return;
    if (!url) { editor.chain().focus().unsetLink().run(); return; }
    if (!/^(https:\/\/|\/|mailto:|tel:)/.test(url)) { toast("Links must start with https://, / or mailto:", "error"); return; }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  const status = STATUS[d.status] ?? STATUS.draft;
  const liveSlugChanged = d.status === "published" && d.slug !== d.originalSlug;
  const canPublishNow = perms.publish && perms.mfa;
  const primary =
    d.status === "draft" && perms.submit ? { label: "Send to review", run: () => runStatus(submitForReview, {}, "Sent for review.") }
    : (d.status === "approved" || d.status === "scheduled") && canPublishNow ? { label: "Publish now", run: () => runStatus(publishPost, {}, "Published.", "Publish this post now?"), disabled: blockers.length > 0 }
    : null;

  const stateLabel: Record<SaveState, string> = {
    idle: savedAt ? `Saved ${formatIst(savedAt)}` : "Not saved yet",
    dirty: "Unsaved changes", saving: "Saving", saved: `Saved ${savedAt ? formatIst(savedAt) : ""}`,
    error: "Save failed", offline: "Offline, changes kept here",
  };

  return (
    <div className="editor">
      <div className="ed-bar">
        <nav aria-label="Breadcrumb" className="crumbs"><Link href="/admin/posts">Posts</Link><span aria-hidden>›</span><span>{d.title || "New post"}</span></nav>
        <span className={`badge tone-${status.tone}`}><span aria-hidden>{status.icon}</span>{status.label}</span>
        <span className={`save-state s-${state}`} role="status" aria-live="polite">{stateLabel[state]}</span>
        <span className="meta">{words} words · {readTime(words)} min read</span>
        <div className="ed-actions">
          {id && <Link className="btn sm ghost" href={`/admin/posts/${id}/history`}>History</Link>}
          {id && <Link className="btn sm ghost" href={`/admin/posts/${id}/preview`} target="_blank">Preview</Link>}
          <button type="button" className={`btn sm ${primary ? "" : "primary"}`} onClick={() => void save(true)} disabled={state === "saving"}>Save</button>
          {primary && <button type="button" className="btn sm primary" onClick={primary.run} disabled={busy || primary.disabled}>{primary.label}</button>}
        </div>
      </div>

      <div className="ed-cols">
        <aside className="ed-outline" aria-label="Outline">
          <details open>
            <summary>Outline <span className="meta">{outline.length} sections</span></summary>
            {outline.length ? (
              <ol>
                {outline.map((h) => (
                  <li key={h.index} className={`lvl-${h.level}`}>
                    <button type="button" onClick={() => {
                      const el = editor?.view.dom.querySelectorAll("h2,h3")[h.index] as HTMLElement | undefined;
                      el?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}>{h.text}</button>
                  </li>
                ))}
              </ol>
            ) : <p className="meta">Add H2 sections to build the outline.</p>}
          </details>
        </aside>

        <div className="ed-canvas">
          <label className="sr-only" htmlFor="ed-eyebrow">Eyebrow</label>
          <input id="ed-eyebrow" className="ed-eyebrow" placeholder="EYEBROW, FOR EXAMPLE TREATMENTS" value={d.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} />
          <label className="sr-only" htmlFor="ed-title">Title</label>
          <textarea id="ed-title" className="ed-title" rows={2} placeholder="Post title" value={d.title} onChange={(e) => set({ title: e.target.value })} />
          <label className="sr-only" htmlFor="ed-deck">Deck</label>
          <textarea id="ed-deck" className="ed-deck" rows={2} placeholder="One or two calm sentences that set up the article." value={d.deck} onChange={(e) => set({ deck: e.target.value })} />
          <div className="slug-row">
            <label className="field inline"><span>/blogs/</span>
              <input value={d.slug} onChange={(e) => { setSlugTouched(true); set({ slug: slugify(e.target.value) || e.target.value.toLowerCase() }); }} aria-label="Slug" />
            </label>
            {!slugTouched && <span className="meta">Follows the title</span>}
          </div>
          {liveSlugChanged && (
            <p className="banner tone-warning" role="alert"><span aria-hidden>!</span>This post is live. Saving will create a 301 redirect from /blogs/{d.originalSlug} to /blogs/{d.slug}.</p>
          )}

          <Toolbar editor={editor} onImage={openImage} onVideo={insertVideo} onLink={setLink} />
          <div className="ed-body">
            <EditorContent editor={editor} />
          </div>
          {slash && <SlashMenu x={slash.x} y={slash.y} onPick={slashRun} onClose={() => { setSlash(null); editor?.commands.focus(); }} />}
        </div>

        <aside className="ed-side" aria-label="Post settings">
          <div className="tabs" role="tablist">
            {(["seo", "details", "comments"] as const).map((t) => (
              <button key={t} role="tab" type="button" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`pane-${t}`} onClick={() => setTab(t)}>
                {t === "seo" ? `SEO ${score}` : t === "details" ? "Details" : `Comments ${comments.filter((c) => !c.resolved).length}`}
              </button>
            ))}
          </div>

          <div role="tabpanel" id="pane-seo" aria-labelledby="tab-seo" hidden={tab !== "seo"}>
            <SeoPanel d={d} set={set} score={score} checks={checks} authors={authors} media={media} categoryName={categoryName} />
          </div>

          <div role="tabpanel" id="pane-details" aria-labelledby="tab-details" hidden={tab !== "details"} className="stack">
            <section className="panel-sec stack" id="publish">
              <h3>Publishing</h3>
              {d.status === "scheduled" && d.scheduledFor && <p className="meta">Goes live {formatIst(d.scheduledFor)}</p>}
              {d.status === "published" && d.publishedAt && <p className="meta">Live since {formatIst(d.publishedAt)}</p>}
              {blockers.length > 0 && d.status !== "published" && (
                <ul className="checks">
                  {blockers.map((b) => <li key={b} className="fail"><span aria-hidden>○</span><span>{b}</span></li>)}
                </ul>
              )}
              {!perms.mfa && (perms.publish || perms.schedule) && <p className="banner tone-warning"><span aria-hidden>!</span><span>Turn on two-step sign-in in <Link href="/admin/security">Security</Link> to publish.</span></p>}
              {perms.schedule && perms.mfa && id && (d.status === "approved" || d.status === "scheduled") && (
                <form className="stack" onSubmit={(e) => {
                  e.preventDefault();
                  const when = String(new FormData(e.currentTarget).get("when") || "");
                  runStatus(schedulePost, { when }, "Scheduled.");
                }}>
                  <label className="field"><span>Go live on (India time, IST)</span>
                    <input type="datetime-local" name="when" required defaultValue={d.scheduledFor ? utcToIstLocal(new Date(d.scheduledFor)) : utcToIstLocal(new Date(Date.now() + 86400000))} />
                  </label>
                  <button className="btn sm" disabled={busy || blockers.length > 0}>{d.status === "scheduled" ? "Reschedule" : "Schedule"}</button>
                </form>
              )}
              <div className="row wrap">
                {d.status === "scheduled" && perms.schedule && <button type="button" className="btn sm" disabled={busy} onClick={() => runStatus(unschedulePost, {}, "Unscheduled.")}>Unschedule</button>}
                {d.status === "published" && perms.unpublish && <button type="button" className="btn sm" disabled={busy} onClick={() => runStatus(unpublishPost, {}, "Unpublished.", "Take this post offline? Readers will no longer see it.")}>Unpublish</button>}
                {id && perms.del && (
                  <button type="button" className="btn sm danger" disabled={busy} onClick={() => {
                    if (!window.confirm("Delete this post for good? This cannot be undone.")) return;
                    start(async () => {
                      const r = await deletePost(fdOf({ id }));
                      if (!r.ok) { toast(r.error, "error"); return; }
                      dirtyRef.current = false;
                      toast("Post deleted.");
                      router.push("/admin/posts");
                    });
                  }}>Delete</button>
                )}
              </div>
            </section>

            <section className="panel-sec stack">
              <h3>Article details</h3>
              <label className="field"><span>Excerpt</span><textarea rows={3} value={d.excerpt} onChange={(e) => set({ excerpt: e.target.value })} /></label>
              <label className="field"><span>Category</span>
                <select value={d.categoryId ?? ""} onChange={(e) => set({ categoryId: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <TagInput value={d.tags} all={allTags} onChange={(tags) => set({ tags })} />
              <label className="field"><span>Author</span>
                <select value={d.authorId ?? ""} onChange={(e) => set({ authorId: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Choose</option>{authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              <label className="field"><span>Medical reviewer</span>
                <select value={d.reviewerId ?? ""} onChange={(e) => set({ reviewerId: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Choose</option>{authors.map((a) => <option key={a.id} value={a.id}>{a.name}{a.credentials ? `, ${a.credentials}` : ""}</option>)}
                </select>
              </label>
            </section>

            <section className="panel-sec stack">
              <h3>Cover image</h3>
              {d.coverImage && <img className="thumb" src={d.coverImage} alt="" />}
              <label className="field"><span>Choose from media library</span>
                <select value={d.coverImage} onChange={(e) => {
                  const m = media.find((x) => x.url === e.target.value);
                  set({ coverImage: e.target.value, coverAlt: d.coverAlt || m?.alt || "" });
                }}>
                  <option value="">No cover</option>{media.map((m) => <option key={m.id} value={m.url}>{m.alt.slice(0, 60)}</option>)}
                </select>
              </label>
              <label className="field"><span>Cover alt text</span><input value={d.coverAlt} onChange={(e) => set({ coverAlt: e.target.value })} /></label>
              <Link href="/admin/media" className="meta" target="_blank">Upload new images in the media library</Link>
            </section>

            <section className="panel-sec stack">
              <h3>Sources</h3>
              {d.sources.map((s, i) => (
                <div key={i} className="pair">
                  <label className="field"><span>Title</span><input value={s.title} onChange={(e) => set({ sources: d.sources.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} /></label>
                  <label className="field"><span>Link</span><input type="url" value={s.url} onChange={(e) => set({ sources: d.sources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} /></label>
                  <button type="button" className="btn sm ghost" onClick={() => set({ sources: d.sources.filter((_, j) => j !== i) })}>Remove source</button>
                </div>
              ))}
              <button type="button" className="btn sm" onClick={() => set({ sources: [...d.sources, { title: "", url: "" }] })}>Add source</button>
            </section>

            <section className="panel-sec stack" id="faq-panel">
              <h3>FAQ</h3>
              {d.faq.map((f, i) => (
                <div key={i} className="pair">
                  <label className="field"><span>Question</span><input value={f.q} onChange={(e) => set({ faq: d.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} /></label>
                  <label className="field"><span>Answer</span><textarea rows={3} value={f.a} onChange={(e) => set({ faq: d.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} /></label>
                  <button type="button" className="btn sm ghost" onClick={() => set({ faq: d.faq.filter((_, j) => j !== i) })}>Remove question</button>
                </div>
              ))}
              <button type="button" className="btn sm" onClick={() => set({ faq: [...d.faq, { q: "", a: "" }] })}>Add question</button>
            </section>
          </div>

          <div role="tabpanel" id="pane-comments" aria-labelledby="tab-comments" hidden={tab !== "comments"} className="stack">
            {!id && <p className="meta">Save the post to start a discussion.</p>}
            {comments.map((c) => (
              <article key={c.id} className={`comment ${c.resolved ? "resolved" : ""}`}>
                <p className="meta">{c.who} · {formatIst(c.createdAt)}{c.resolved ? " · Resolved" : ""}</p>
                <p>{c.body}</p>
                <ActionForm action={resolveComment} success={c.resolved ? "Reopened." : "Resolved."} className="inline">
                  <input type="hidden" name="commentId" value={c.id} />
                  <input type="hidden" name="resolved" value={c.resolved ? "0" : "1"} />
                  <button className="btn sm ghost">{c.resolved ? "Reopen" : "Resolve"}</button>
                </ActionForm>
              </article>
            ))}
            {id && (
              <ActionForm action={addComment} success="Comment added." reset>
                <input type="hidden" name="id" value={id} />
                <label className="field"><span>Add an internal comment</span><textarea name="body" rows={3} required /></label>
                <button className="btn sm">Comment</button>
              </ActionForm>
            )}
          </div>
        </aside>
      </div>

      {imgOpen && (
        <dialog ref={imgDialog} className="dialog" aria-labelledby="img-dlg-title" onClose={() => setImgOpen(false)}>
          <form method="dialog" className="stack" onSubmit={(e) => {
            const fd = new FormData(e.currentTarget);
            const src = String(fd.get("src") || "").trim();
            const alt = String(fd.get("alt") || "").trim();
            if (!src || !alt) { e.preventDefault(); toast("Choose an image and describe it in the alt text.", "error"); return; }
            if (!/^(https:\/\/|\/)/.test(src)) { e.preventDefault(); toast("Image links must start with https://", "error"); return; }
            editor?.chain().focus().setImage({ src, alt }).run();
          }}>
            <h2 id="img-dlg-title">Insert image</h2>
            <label className="field"><span>Image</span>
              <select name="src" required defaultValue="" onChange={(e) => {
                const m = media.find((x) => x.url === e.target.value);
                const alt = e.currentTarget.form?.elements.namedItem("alt") as HTMLInputElement | null;
                if (m && alt && !alt.value) alt.value = m.alt;
              }}>
                <option value="" disabled>Choose from media library</option>
                {media.map((m) => <option key={m.id} value={m.url}>{m.alt.slice(0, 70)}</option>)}
              </select>
            </label>
            <label className="field"><span>Alt text (required)</span><input name="alt" required minLength={3} /></label>
            <p className="hint">Describe what the image shows for people who cannot see it.</p>
            <div className="row">
              <button className="btn primary">Insert</button>
              <button type="button" className="btn" onClick={() => imgDialog.current?.close()}>Cancel</button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
}

function Toolbar({ editor, onImage, onVideo, onLink }: { editor: TipTap | null; onImage: () => void; onVideo: () => void; onLink: () => void }) {
  if (!editor) return <div className="toolbar" aria-hidden />;
  const b = (label: string, name: string, run: () => void, active?: boolean) => (
    <button type="button" aria-label={name} title={name} aria-pressed={active} onClick={run}>{label}</button>
  );
  const c = () => editor.chain().focus();
  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      {b("B", "Bold", () => c().toggleBold().run(), editor.isActive("bold"))}
      {b("I", "Italic", () => c().toggleItalic().run(), editor.isActive("italic"))}
      {b("H2", "Heading 2", () => c().toggleHeading({ level: 2 }).run(), editor.isActive("heading", { level: 2 }))}
      {b("H3", "Heading 3", () => c().toggleHeading({ level: 3 }).run(), editor.isActive("heading", { level: 3 }))}
      {b("• List", "Bullet list", () => c().toggleBulletList().run(), editor.isActive("bulletList"))}
      {b("1. List", "Numbered list", () => c().toggleOrderedList().run(), editor.isActive("orderedList"))}
      {b("Quote", "Quote", () => c().toggleBlockquote().run(), editor.isActive("blockquote"))}
      {b("Link", "Link", onLink, editor.isActive("link"))}
      {b("Image", "Image", onImage)}
      {b("Table", "Table", () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
      {b("Video", "Video embed", onVideo)}
      {b("Undo", "Undo", () => c().undo().run())}
      {b("Redo", "Redo", () => c().redo().run())}
    </div>
  );
}

const SLASH = [
  ["h2", "Heading 2"], ["h3", "Heading 3"], ["ul", "Bullet list"], ["ol", "Numbered list"], ["quote", "Quote"],
  ["table", "Table"], ["image", "Image"], ["video", "Video embed"], ["callout", "Callout"], ["faq", "FAQ block"], ["cta", "Appointment CTA"],
] as const;

function SlashMenu({ x, y, onPick, onClose }: { x: number; y: number; onPick: (k: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [onClose]);
  return (
    <div ref={ref} className="slash" role="menu" aria-label="Insert block" style={{ left: Math.min(x, window.innerWidth - 240), top: Math.min(y, window.innerHeight - 380) }}
      onKeyDown={(e) => {
        const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "Escape") { e.preventDefault(); onClose(); }
        if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
        if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
      }}>
      {SLASH.map(([k, label]) => <button key={k} type="button" role="menuitem" onClick={() => onPick(k)}>{label}</button>)}
    </div>
  );
}

function TagInput({ value, all, onChange }: { value: string[]; all: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const t = raw.trim().replace(/,$/, "");
    if (t && !value.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]);
    setText("");
  };
  return (
    <div className="field">
      <label htmlFor="tag-input">Tags</label>
      <div className="chips">
        {value.map((t) => (
          <span key={t} className="chip">{t}<button type="button" className="x" aria-label={`Remove tag ${t}`} onClick={() => onChange(value.filter((v) => v !== t))}>×</button></span>
        ))}
      </div>
      <input id="tag-input" list="tag-list" value={text} placeholder="Type and press Enter"
        onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(text); } }}
        onBlur={() => text && add(text)} />
      <datalist id="tag-list">{all.map((t) => <option key={t} value={t} />)}</datalist>
    </div>
  );
}
