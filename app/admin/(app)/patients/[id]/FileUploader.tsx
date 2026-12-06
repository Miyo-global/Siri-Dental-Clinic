"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "../../../_components/toast";
import { FILE_KINDS, fileSize, isImageMime, MAX_PATIENT_FILE_BYTES, PATIENT_FILE_MIME, sniffMime } from "@/lib/crm/patient-files";

type Picked = { file: Blob; name: string; mime: (typeof PATIENT_FILE_MIME)[number]; url: string | null; width: number | null; height: number | null; shrunk: boolean };

const pad = (n: number) => String(n).padStart(2, "0");
const istToday = () => { const d = new Date(Date.now() + 330 * 60000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

function dims(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((res) => {
    const img = new window.Image();
    img.onload = () => res({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => res(null);
    img.src = url;
  });
}

/** Re-encodes a large image as JPEG, stepping the size down until it fits under the upload limit. */
async function shrink(url: string, w: number, h: number): Promise<Blob | null> {
  const img = new window.Image();
  img.src = url;
  await img.decode();
  for (const edge of [4000, 3200, 2400, 1800]) {
    const k = Math.min(1, edge / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.92));
    if (b && b.size <= MAX_PATIENT_FILE_BYTES) return b;
  }
  return null;
}

/** Adds an X-ray, photo or scanned document. The file goes straight to private storage, then the record is saved. */
export function FileUploader({ patientId }: { patientId: number }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reject = (msg: string) => { setError(msg); toast(msg, "error"); };
  const clear = () => { if (picked?.url) URL.revokeObjectURL(picked.url); setPicked(null); setError(""); };

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    setError("");
    if (!file) return;
    const mime = sniffMime(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
    if (!mime) { reject("Use a JPG, PNG, WebP or PDF. This file is not one of those."); return; }
    if (!isImageMime(mime)) {
      if (file.size > MAX_PATIENT_FILE_BYTES) { reject(`PDF too large: ${fileSize(file.size)}. The limit is 4 MB.`); return; }
      setPicked({ file, name: file.name, mime, url: null, width: null, height: null, shrunk: false });
      return;
    }
    const url = URL.createObjectURL(file);
    const d = await dims(url);
    if (!d) { URL.revokeObjectURL(url); reject("The image could not be opened. It may be damaged."); return; }
    if (file.size <= MAX_PATIENT_FILE_BYTES) { setPicked({ file, name: file.name, mime, url, ...d, shrunk: false }); return; }
    const small = await shrink(url, d.width, d.height).catch(() => null);
    if (!small) { URL.revokeObjectURL(url); reject(`Image too large: ${fileSize(file.size)}. Save it under 4 MB and try again.`); return; }
    const smallUrl = URL.createObjectURL(small);
    const out = await dims(smallUrl);
    URL.revokeObjectURL(smallUrl);
    setPicked({ file: small, name: file.name.replace(/\.[^.]+$/, "") + ".jpg", mime: "image/jpeg", url, width: out?.width ?? d.width, height: out?.height ?? d.height, shrunk: true });
  }

  async function upload(fd: FormData) {
    if (!picked) return;
    setBusy(true);
    try {
      fd.set("file", picked.file, picked.name);
      fd.set("patientId", String(patientId));
      if (picked.width) { fd.set("width", String(picked.width)); fd.set("height", String(picked.height)); }
      const res = await fetch("/api/admin/patient-files", { method: "POST", body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { reject(j.error || "The file did not upload. Please try again."); return; }
      toast("File added.");
      clear();
      router.refresh();
    } catch {
      reject(navigator.onLine ? "Upload failed. Please try again." : "You are offline. Please try again when you are back online.");
    } finally {
      setBusy(false);
    }
  }

  if (!picked) {
    return (
      <div className="stack">
        <label className="drop">
          <input type="file" accept={PATIENT_FILE_MIME.join(",")} onChange={(e) => void choose(e.currentTarget)} aria-describedby={error ? "pf-error" : "pf-hint"} />
          <span>Choose an X-ray, photo or PDF</span>
          <span id="pf-hint" className="meta">JPG, PNG, WebP or PDF up to 4 MB. Larger photos are shrunk to fit. Only clinicians can see these files.</span>
        </label>
        {error && <p id="pf-error" className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
      </div>
    );
  }

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void upload(new FormData(e.currentTarget)); }} aria-label="Add file details">
      <div className="row">
        {picked.url ? <img src={picked.url} alt="Preview of the chosen file" className="pf-preview" /> : <span className="pf-doc" aria-hidden>PDF</span>}
        <p className="meta">{picked.name} · {picked.width ? `${picked.width} × ${picked.height} · ` : ""}{fileSize(picked.file.size)}{picked.shrunk ? " · shrunk to fit the 4 MB limit" : ""}</p>
      </div>
      <fieldset className="form-grid bare" disabled={busy}>
        <label className="field"><span>Type</span>
          <select name="kind" defaultValue={picked.mime === "application/pdf" ? "document" : "xray"}>
            {FILE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </label>
        <label className="field"><span>Date taken</span><input name="takenOn" type="date" max={istToday()} defaultValue={istToday()} /></label>
        <label className="field"><span>Teeth (FDI)</span><input name="teeth" maxLength={200} placeholder="e.g. 36, 37" /></label>
        <label className="field"><span>Note</span><input name="note" maxLength={500} placeholder="e.g. Periapical, before root canal" /></label>
      </fieldset>
      <div className="row">
        <button className="btn primary" disabled={busy}>{busy ? "Uploading..." : "Upload"}</button>
        <button type="button" className="btn" onClick={clear} disabled={busy}>Cancel</button>
      </div>
      {error && <p className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
    </form>
  );
}
