"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveMedia } from "../../_actions/content";
import { toast } from "../../_components/toast";

type Picked = { file: File; url: string; width: number; height: number };
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"] as const;
const MAX = 8 * 1024 * 1024;

export function Uploader() {
  const router = useRouter();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [focus, setFocus] = useState(50);
  const [busy, setBusy] = useState(false);

  function choose(file: File | undefined) {
    if (!file) return;
    if (!TYPES.includes(file.type as (typeof TYPES)[number])) { toast("Use JPG, PNG, WebP, AVIF or GIF.", "error"); return; }
    if (file.size > MAX) { toast("That file is over 8 MB.", "error"); return; }
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => setPicked({ file, url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => toast("That image could not be read.", "error");
    img.src = url;
  }

  async function upload(fd: FormData) {
    if (!picked) return;
    setBusy(true);
    try {
      const pre = await fetch("/api/admin/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: picked.file.name, mime: picked.file.type, size: picked.file.size }),
      });
      const j = await pre.json();
      if (!pre.ok) { toast(j.error || "Upload could not start.", "error"); return; }
      const put = await fetch(j.url, { method: "PUT", body: picked.file, headers: { "Content-Type": picked.file.type } });
      if (!put.ok) { toast("The file did not upload. Please try again.", "error"); return; }
      const r = await saveMedia({
        key: j.key, alt: String(fd.get("alt") || ""), caption: String(fd.get("caption") || ""), credit: String(fd.get("credit") || ""),
        width: picked.width, height: picked.height, size: picked.file.size, mime: picked.file.type as (typeof TYPES)[number],
        consent: fd.get("consent") === "on" ? true : (false as unknown as true),
      });
      if (!r.ok) { toast(r.error, "error"); return; }
      toast("Image added.");
      URL.revokeObjectURL(picked.url);
      setPicked(null);
      router.refresh();
    } catch {
      toast(navigator.onLine ? "Upload failed. Please try again." : "You are offline.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card uploader" aria-labelledby="up-title">
      <h2 id="up-title">Upload an image</h2>
      {!picked ? (
        <label className="drop">
          <input type="file" accept={TYPES.join(",")} onChange={(e) => choose(e.target.files?.[0])} />
          <span>Choose an image</span>
          <span className="meta">JPG, PNG, WebP, AVIF or GIF. Up to 8 MB.</span>
        </label>
      ) : (
        <form className="grid-2" onSubmit={(e) => { e.preventDefault(); void upload(new FormData(e.currentTarget)); }}>
          <div className="stack">
            <div className="og-frame" aria-label="Share crop preview, 1200 by 630">
              <img src={picked.url} alt="" style={{ objectPosition: `50% ${focus}%` }} />
              <span className="og-label meta">1200 × 630 share crop</span>
            </div>
            <label className="field"><span>Share crop vertical position</span><input type="range" min={0} max={100} value={focus} onChange={(e) => setFocus(Number(e.target.value))} /></label>
            <p className="meta">{picked.file.name} · {picked.width} × {picked.height} · {Math.round(picked.file.size / 1024)} KB</p>
          </div>
          <fieldset className="stack bare" disabled={busy}>
            <label className="field"><span>Alt text (required)</span><input name="alt" required minLength={3} maxLength={300} /></label>
            <p className="hint">Describe what the image shows. For example: Dentist explaining an X-ray to a seated patient.</p>
            <label className="field"><span>Caption</span><input name="caption" maxLength={500} /></label>
            <label className="field"><span>Credit</span><input name="credit" maxLength={200} /></label>
            <label className="check"><input type="checkbox" name="consent" required /> I confirm we have consent from anyone shown and the rights to use this image.</label>
            <div className="row">
              <button className="btn primary">{busy ? "Uploading" : "Upload"}</button>
              <button type="button" className="btn" onClick={() => { URL.revokeObjectURL(picked.url); setPicked(null); }}>Cancel</button>
            </div>
          </fieldset>
        </form>
      )}
    </section>
  );
}
