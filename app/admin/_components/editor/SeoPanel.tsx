"use client";

import { useState } from "react";
import type { Check } from "@/lib/seo-score";
import { PUBLISH_MIN_SCORE } from "@/lib/seo-score";
import { articleJsonLd } from "@/lib/admin/jsonld";
import type { AuthorOpt, EditorData, MediaOpt } from "./types";

type Set = (p: Partial<EditorData>) => void;

function Counter({ n, min, max }: { n: number; min: number; max: number }) {
  const ok = n >= min && n <= max;
  const label = ok ? "Good length" : n < min ? "Too short" : "Too long";
  return (
    <span className={`counter tone-${ok ? "success" : "warning"}`} aria-live="polite">
      <span aria-hidden>{ok ? "✓" : "!"}</span> {n} of {min} to {max}, {label.toLowerCase()}
    </span>
  );
}

export function SeoPanel({ d, set, score, checks, authors, media, categoryName }: {
  d: EditorData; set: Set; score: number; checks: Check[]; authors: AuthorOpt[]; media: MediaOpt[]; categoryName?: string;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const title = d.seoTitle || d.title || "Post title";
  const desc = d.metaDescription || d.excerpt || "Add a meta description so searchers know what they will learn.";
  const img = d.ogImage || d.coverImage;
  const author = authors.find((a) => a.id === d.authorId) || null;
  const reviewer = authors.find((a) => a.id === d.reviewerId) || null;
  const ld = articleJsonLd({
    ...d, canonical: d.canonical || null, category: categoryName ? { name: categoryName } : null,
    author: author && { ...author }, reviewer: reviewer && { ...reviewer },
  });
  const passed = checks.filter((c) => c.pass).length;

  return (
    <div className="stack">
      <section className="panel-sec" aria-labelledby="seo-score">
        <div className="score-row">
          <div className={`score-ring ${score >= PUBLISH_MIN_SCORE ? "good" : "low"}`} aria-hidden>{score}</div>
          <div>
            <h3 id="seo-score">SEO score {score} of 100</h3>
            <p className="meta">{passed} of {checks.length} checks pass. Publishing needs {PUBLISH_MIN_SCORE} or more.</p>
          </div>
        </div>
        <ul className="checks">
          {checks.map((c) => (
            <li key={c.id} className={c.pass ? "pass" : "fail"}>
              <span aria-hidden>{c.pass ? "✓" : "○"}</span>
              <span>{c.label}<span className="sr-only">{c.pass ? ", passed" : ", not yet"}</span>{c.hint && <span className="meta"> ({c.hint})</span>}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel-sec stack">
        <h3>Search</h3>
        <label className="field"><span>Focus keyword</span><input value={d.focusKeyword} onChange={(e) => set({ focusKeyword: e.target.value })} /></label>
        <label className="field"><span>SEO title</span><input value={d.seoTitle} placeholder={d.title} onChange={(e) => set({ seoTitle: e.target.value })} /></label>
        <Counter n={(d.seoTitle || d.title).length} min={50} max={60} />
        <label className="field"><span>Meta description</span><textarea rows={4} value={d.metaDescription} onChange={(e) => set({ metaDescription: e.target.value })} /></label>
        <Counter n={d.metaDescription.length} min={140} max={160} />
        <div className="seg" role="group" aria-label="Preview device">
          <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>Desktop</button>
          <button type="button" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>Mobile</button>
        </div>
        <div className={`serp ${device}`} aria-label="Google result preview">
          <div className="serp-url">siridental.clinic › blogs › {d.slug || "slug"}</div>
          <div className="serp-title">{title}</div>
          <div className="serp-desc">{desc}</div>
        </div>
      </section>

      <section className="panel-sec stack">
        <h3>Indexing</h3>
        <label className="field"><span>Canonical URL (optional)</span><input type="url" value={d.canonical} placeholder={`https://www.siridental.clinic/blogs/${d.slug}`} onChange={(e) => set({ canonical: e.target.value })} /></label>
        <label className="field"><span>Robots</span>
          <select value={d.robots} onChange={(e) => set({ robots: e.target.value })}>
            <option value="index,follow">Index, follow</option>
            <option value="noindex,follow">No index, follow</option>
            <option value="index,nofollow">Index, no follow</option>
            <option value="noindex,nofollow">No index, no follow</option>
          </select>
        </label>
      </section>

      <section className="panel-sec stack">
        <h3>Social sharing</h3>
        <label className="field"><span>Share image (defaults to cover)</span>
          <select value={d.ogImage} onChange={(e) => set({ ogImage: e.target.value })}>
            <option value="">Use cover image</option>
            {media.map((m) => <option key={m.id} value={m.url}>{m.alt.slice(0, 60)}</option>)}
          </select>
        </label>
        <div className="social" aria-label="Social card preview">
          <div className="social-img">{img ? <img src={img} alt="" /> : <span className="meta">No image yet</span>}</div>
          <div className="social-body">
            <span className="meta">siridental.clinic</span>
            <strong>{title}</strong>
            <span className="meta clamp2">{desc}</span>
          </div>
        </div>
      </section>

      <section className="panel-sec stack">
        <h3>Structured data</h3>
        <label className="field"><span>Schema type</span>
          <select value={d.schemaType} onChange={(e) => set({ schemaType: e.target.value as EditorData["schemaType"] })}>
            <option value="MedicalWebPage">Medical web page</option>
            <option value="Article">Article</option>
          </select>
        </label>
        <details>
          <summary>JSON-LD preview</summary>
          <pre className="code">{JSON.stringify(ld, null, 2)}</pre>
        </details>
      </section>
    </div>
  );
}
