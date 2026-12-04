"use client";

import { useState } from "react";
import { toast } from "../../../_components/toast";
import css from "../invoices.module.css";

export function InvoiceToolbar({ id, fileBase, shareUrl, phone, email, patientName, number, total }: {
  id: number; fileBase: string; shareUrl: string | null; phone: string | null; email?: string | null; patientName: string; number: string; total: string;
}) {
  const [busy, setBusy] = useState(false);
  const dl = (f: string) => `/admin/invoices/${id}/download?format=${f}`;
  const message = `Hello ${patientName}, here is your invoice ${number} from Siri Dental for ${total}.${shareUrl ? ` ${shareUrl}` : ""}`;
  const digits = phone?.replace(/\D/g, "") ?? "";
  const wa = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;

  const share = async () => {
    setBusy(true);
    try {
      const res = await fetch(dl("pdf"));
      if (!res.ok) throw new Error("download failed");
      const file = new File([await res.blob()], `${fileBase}.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Invoice ${number}`, text: message });
        return;
      }
      window.open(wa, "_blank", "noopener");
    } catch (e) {
      if ((e as Error).name !== "AbortError") window.open(wa, "_blank", "noopener");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!shareUrl) return;
    try { await navigator.clipboard.writeText(shareUrl); toast("Link copied.", "success"); } catch { toast("Could not copy. Select and copy the link by hand.", "error"); }
  };

  return (
    <div className={`${css.toolbar} no-print`} role="toolbar" aria-label="Invoice actions">
      <button type="button" className="btn" onClick={() => window.print()}>Print</button>
      <a className="btn ghost" href={dl("pdf")} download>Download PDF</a>
      <a className="btn ghost" href={dl("png")} download>PNG</a>
      <a className="btn ghost" href={dl("jpg")} download>JPG</a>
      <a className="btn ghost" href={dl("docx")} download>DOCX</a>
      {shareUrl && <>
        <button type="button" className="btn" onClick={share} disabled={busy} aria-busy={busy}>{busy ? "Preparing" : "Share"}</button>
        {digits && <a className="btn ghost" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        {email && <a className="btn ghost" href={`mailto:${email}?subject=${encodeURIComponent(`Invoice ${number} from Siri Dental`)}&body=${encodeURIComponent(message)}`}>Email</a>}
        <button type="button" className="btn ghost" onClick={copy}>Copy link</button>
      </>}
    </div>
  );
}
