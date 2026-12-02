"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveMedia } from "../../_actions/content";
import { toast } from "../../_components/toast";

type Picked = { file: File; url: string; width: number; height: number };
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"] as const;
const MAX = 8 * 1024 * 1024;

/** Checks the first bytes, so a text file renamed to .jpg is caught before upload. */
async function looksLikeImage(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const at = (i: number, ...xs: number[]) => xs.every((x, j) => b[i + j] === x);
  const ascii = (i: number, s: string) => at(i, ...[...s].map((c) => c.charCodeAt(0)));
  return at(0, 0xff, 0xd8, 0xff) // JPEG
    || at(0, 0x89, 0x50, 0x4e, 0x47) // PNG
    || ascii(0, "GIF8")
    || (ascii(0, "RIFF") && ascii(8, "WEBP"))
    || (ascii(4, "ftyp") && (ascii(8, "avif") || ascii(8, "avis")));
}

export function Uploader() {
  const router = useRouter();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [focus, setFocus] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reject = (msg: string) => { setError(msg); toast(msg, "error"); };

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // so choosing the same file again still fires onChange
    setError("");
    if (!file) return;
    if (file.size > MAX) { reject(`File too large: ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 8 MB.`); return; }
    if (!TYPES.includes(file.type as (typeof TYPES)[number])) { reject("Not a supported image. Use JPG, PNG, WebP, AVIF or GIF."); return; }
    if (!(await looksLikeImage(file))) { reject("Not a valid image. The file's contents do not match an image format."); return; }
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => setPicked({ file, url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => { URL.revokeObjectURL(url); reject("Not a valid image. It could not be opened."); };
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
      if (!pre.ok) { reject(j.error || "Upload could not start."); return; }
      const put = await fetch(j.url, { method: "PUT", body: picked.file, headers: { "Content-Type": picked.file.type } });
      if (!put.ok) { reject("The file did not upload. Please try again."); return; }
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
        <>
          <label className="drop">
            <input type="file" accept={TYPES.join(",")} onChange={(e) => void choose(e.currentTarget)} aria-describedby={error ? "up-error" : undefined} />
            <span>Choose an image</span>
            <span className="meta">JPG, PNG, WebP, AVIF or GIF. Up to 8 MB.</span>
          </label>
          {error && <p id="up-error" className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
        </>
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
