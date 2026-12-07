import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { BUSINESS } from "@/lib/site";
import { formatIstDate } from "@/lib/admin/ist";
import { amountInWords, balance, computeTotals, DENTAL_SAC, gstSummary, INVOICE_STATUS, payMethodLabel, type InvoiceStatus } from "./invoice";

export type Clinic = { name: string; legalName: string; gstin: string; address: string; phone: string; email: string; invoicePrefix: string; invoiceFooter: string; upiId: string };

export async function getClinic(): Promise<Clinic> {
  const [row] = await db().select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, "clinic"));
  const v = (row?.value ?? {}) as Partial<Clinic>;
  const addr = [BUSINESS.street, BUSINESS.locality, `${BUSINESS.region} ${BUSINESS.postalCode}`].join(", ");
  return {
    name: v.name || BUSINESS.name,
    legalName: v.legalName || v.name || BUSINESS.name,
    gstin: v.gstin || "",
    address: v.address || addr,
    phone: v.phone || BUSINESS.phone,
    email: v.email || "",
    invoicePrefix: (v.invoicePrefix || "SD").replace(/[^A-Za-z0-9-]/g, "") || "SD",
    invoiceFooter: v.invoiceFooter || "Thank you for choosing us. This is a computer generated invoice.",
    upiId: v.upiId || "",
  };
}

const plain = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Amount without a currency symbol: "1,23,456.50". Renderers add "Rs." or the rupee sign. */
export const amt = (paise: number) => plain.format((paise || 0) / 100);

/** One loader for the page and every export format. Null when the invoice does not exist. */
export async function loadInvoiceView(id: number) {
  const { invoices, patients, payments } = schema;
  const [row] = await db().select({ inv: invoices, p: { id: patients.id, name: patients.name, code: patients.code, phone: patients.phone, email: patients.email, address: patients.address } })
    .from(invoices).innerJoin(patients, eq(patients.id, invoices.patientId)).where(eq(invoices.id, id));
  if (!row) return null;
  const [clinic, pays] = await Promise.all([
    getClinic(),
    db().select().from(payments).where(eq(payments.invoiceId, id)).orderBy(asc(payments.paidAt)),
  ]);
  const { inv, p } = row;
  const t = computeTotals(inv.items);
  const status = inv.status as InvoiceStatus;
  return {
    id: inv.id,
    number: inv.status === "draft" ? "Draft" : inv.number,
    fileBase: (inv.status === "draft" ? `draft-${inv.id}` : inv.number).replace(/[^A-Za-z0-9-]/g, "-"),
    status,
    statusLabel: INVOICE_STATUS[status]?.label ?? status,
    issueDate: inv.issueDate,
    issueDateText: formatIstDate(`${inv.issueDate}T00:00:00+05:30`),
    dueDateText: inv.dueDate ? formatIstDate(`${inv.dueDate}T00:00:00+05:30`) : "",
    notes: inv.notes,
    shareToken: inv.shareToken,
    patient: p,
    clinic,
    lines: t.lines.map((l, i) => ({
      n: i + 1, description: l.description, qty: String(l.qty), rate: amt(l.unitPaise), discount: l.discount ? amt(l.discount) : "",
      gst: `${l.gstRate ?? 0}%`, tax: amt(l.tax), amount: amt(l.total), hsn: l.hsnSac || DENTAL_SAC,
    })),
    taxRows: taxRows(t.lines),
    subtotalPaise: inv.subtotalPaise, discountPaise: inv.discountPaise, taxPaise: inv.taxPaise, totalPaise: inv.totalPaise, paidPaise: inv.paidPaise,
    balancePaise: balance(inv.totalPaise, inv.paidPaise),
    words: amountInWords(inv.totalPaise),
    payments: pays.map((x) => ({ id: x.id, kind: x.kind, amountPaise: x.amountPaise, method: payMethodLabel(x.method), reference: x.reference, paidAt: x.paidAt })),
  };
}
/** Totals rows for tax: CGST and SGST per rate (intra-state supply), or one GST row when there is no tax. */
export function taxRows(lines: Parameters<typeof gstSummary>[0]): [string, number][] {
  const rows = gstSummary(lines).filter((r) => r.tax > 0);
  if (!rows.length) return [["GST", 0]];
  return rows.flatMap((r) => [[`CGST @ ${r.rate / 2}%`, r.cgst], [`SGST @ ${r.rate / 2}%`, r.sgst]] as [string, number][]);
}
const descHsn = (l: { description: string; hsn: string }) => `${l.description} (HSN/SAC ${l.hsn})`;

export type InvoiceView = NonNullable<Awaited<ReturnType<typeof loadInvoiceView>>>;

async function view(id: number): Promise<InvoiceView> {
  const v = await loadInvoiceView(id);
  if (!v) throw new Error("Invoice not found");
  return v;
}

// ---------------------------------------------------------------- PDF

/** Standard PDF fonts only encode WinAnsi; anything else becomes "?". */
const ansi = (s: string | null | undefined) => (s ?? "").replace(/₹/g, "Rs.").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

export async function renderPdf(id: number | InvoiceView): Promise<Uint8Array> {
  const v = typeof id === "number" ? await view(id) : id;
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${v.number}`);
  doc.setAuthor(v.clinic.name);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.12, 0.14), muted = rgb(0.4, 0.43, 0.46), teal = rgb(0.05, 0.58, 0.53), line = rgb(0.85, 0.87, 0.88);
  const W = 595.28, H = 841.89, M = 40;
  let page = doc.addPage([W, H]);
  let y = H - M;

  const text = (s: string, x: number, size = 10, f = font, color = ink) => page.drawText(ansi(s), { x, y, size, font: f, color });
  const right = (s: string, xr: number, size = 10, f = font, color = ink) => { const t = ansi(s); page.drawText(t, { x: xr - f.widthOfTextAtSize(t, size), y, size, font: f, color }); };
  const wrap = (s: string, width: number, size = 10, f = font) => {
    const out: string[] = [];
    let cur = "";
    for (const w of ansi(s).split(/\s+/)) {
      const next = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(next, size) <= width) cur = next;
      else { if (cur) out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    return out.length ? out : [""];
  };
  const rule = () => page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: line });
  const ensure = (h: number) => { if (y - h < M + 40) { page = doc.addPage([W, H]); y = H - M; } };

  // Header
  text(v.clinic.name, M, 18, bold, teal);
  right("TAX INVOICE", W - M, 14, bold);
  y -= 16;
  if (v.clinic.legalName !== v.clinic.name) { text(v.clinic.legalName, M, 9, font, muted); y -= 12; }
  for (const l of wrap(v.clinic.address, 300, 9)) { text(l, M, 9, font, muted); y -= 12; }
  text([v.clinic.phone, v.clinic.email].filter(Boolean).join("  |  "), M, 9, font, muted); y -= 12;
  if (v.clinic.gstin) { text(`GSTIN: ${v.clinic.gstin}`, M, 9, bold); y -= 12; }
  y -= 8; rule(); y -= 18;

  // Meta
  const top = y;
  text("Bill to", M, 9, bold, muted); y -= 14;
  text(v.patient.name, M, 11, bold); y -= 13;
  text(`Patient ID: ${v.patient.code}`, M, 9, font, muted); y -= 12;
  if (v.patient.phone) { text(v.patient.phone, M, 9, font, muted); y -= 12; }
  const leftEnd = y;
  y = top;
  const meta: [string, string][] = [["Invoice no.", v.number], ["Issue date", v.issueDateText], ...(v.dueDateText ? [["Due date", v.dueDateText] as [string, string]] : []), ["Status", v.statusLabel]];
  for (const [k, val] of meta) { right(k, W - M - 130, 9, font, muted); right(val, W - M, 9, bold); y -= 13; }
  y = Math.min(y, leftEnd) - 14;

  // Items
  const cols = { n: M, desc: M + 22, qty: 330, rate: 395, disc: 450, gst: 490, amt: W - M };
  const head = () => {
    page.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: 18, color: rgb(0.94, 0.97, 0.96) });
    text("#", cols.n + 4, 9, bold); text("Description", cols.desc, 9, bold);
    right("Qty", cols.qty, 9, bold); right("Rate", cols.rate, 9, bold); right("Disc.", cols.disc, 9, bold); right("GST", cols.gst, 9, bold); right("Amount", cols.amt, 9, bold);
    y -= 20;
  };
  head();
  for (const l of v.lines) {
    const lines = wrap(descHsn(l), cols.qty - 40 - cols.desc, 9);
    const h = lines.length * 12 + 6;
    if (y - h < M + 40) { page = doc.addPage([W, H]); y = H - M; head(); }
    text(String(l.n), cols.n + 4, 9); right(l.qty, cols.qty, 9); right(l.rate, cols.rate, 9); right(l.discount || "-", cols.disc, 9); right(l.gst, cols.gst, 9); right(l.amount, cols.amt, 9);
    for (const t of lines) { text(t, cols.desc, 9); y -= 12; }
    y -= 6; rule(); y -= 12;
  }

  // Totals
  ensure(140);
  y -= 4;
  const tot: [string, string, boolean][] = [
    ["Subtotal", `Rs. ${amt(v.subtotalPaise)}`, false],
    ...(v.discountPaise ? [["Discount", `- Rs. ${amt(v.discountPaise)}`, false] as [string, string, boolean]] : []),
    ...v.taxRows.map(([k, p]) => [k, `Rs. ${amt(p)}`, false] as [string, string, boolean]),
    ["Total", `Rs. ${amt(v.totalPaise)}`, true],
    ["Paid", `Rs. ${amt(v.paidPaise)}`, false],
    ["Balance due", `Rs. ${amt(v.balancePaise)}`, true],
  ];
  for (const [k, val, b] of tot) { right(k, W - M - 120, b ? 11 : 10, b ? bold : font, b ? ink : muted); right(val, W - M, b ? 11 : 10, b ? bold : font); y -= b ? 17 : 14; }
  y -= 4;
  for (const l of wrap(`Amount in words: ${v.words}`, W - 2 * M, 9)) { text(l, M, 9, font, muted); y -= 12; }
  if (v.notes) { y -= 6; ensure(40); text("Notes", M, 9, bold); y -= 12; for (const l of wrap(v.notes, W - 2 * M, 9)) { ensure(14); text(l, M, 9, font, muted); y -= 12; } }

  // Footer on every page
  for (const p of doc.getPages()) {
    const f = ansi(v.clinic.invoiceFooter);
    p.drawText(f, { x: (W - font.widthOfTextAtSize(f, 8)) / 2, y: M - 10, size: 8, font, color: muted });
  }
  return doc.save();
}

// ---------------------------------------------------------------- DOCX

export async function renderDocx(id: number | InvoiceView): Promise<Buffer> {
  const v = typeof id === "number" ? await view(id) : id;
  const d = await import("docx");
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle } = d;
  const P = (t: string, o: { bold?: boolean; size?: number; color?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
    new Paragraph({ alignment: o.align, children: [new TextRun({ text: t, bold: o.bold, size: o.size ?? 20, color: o.color })] });
  const R = AlignmentType.RIGHT;
  const cell = (t: string, o: { bold?: boolean; align?: typeof R; shade?: boolean; w?: number } = {}) =>
    new TableCell({ width: o.w ? { size: o.w, type: WidthType.PERCENTAGE } : undefined, shading: o.shade ? { fill: "EAF5F3" } : undefined, children: [P(t, { bold: o.bold, align: o.align, size: 18 })] });
  const widths = [5, 41, 8, 13, 11, 8, 14];
  const header = new TableRow({ tableHeader: true, children: ["#", "Description", "Qty", "Rate (₹)", "Disc. (₹)", "GST", "Amount (₹)"].map((h, i) => cell(h, { bold: true, shade: true, w: widths[i], align: i >= 2 ? R : undefined })) });
  const rows = v.lines.map((l) => new TableRow({ children: [String(l.n), descHsn(l), l.qty, l.rate, l.discount || "-", l.gst, l.amount].map((t, i) => cell(t, { w: widths[i], align: i >= 2 ? R : undefined })) }));
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const totals: [string, string, boolean][] = [
    ["Subtotal", amt(v.subtotalPaise), false],
    ...(v.discountPaise ? [["Discount", `- ${amt(v.discountPaise)}`, false] as [string, string, boolean]] : []),
    ...v.taxRows.map(([k, p]) => [k, amt(p), false] as [string, string, boolean]), ["Total", amt(v.totalPaise), true], ["Paid", amt(v.paidPaise), false], ["Balance due", amt(v.balancePaise), true],
  ];
  const totalsTable = new Table({
    width: { size: 45, type: WidthType.PERCENTAGE }, alignment: AlignmentType.RIGHT,
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: totals.map(([k, val, b]) => new TableRow({ children: [cell(k, { bold: b }), cell(`₹ ${val}`, { bold: b, align: R })] })),
  });
  const doc = new Document({
    creator: v.clinic.name, title: `Invoice ${v.number}`,
    styles: { default: { document: { run: { font: "Calibri" } } } },
    sections: [{ children: [
      P(v.clinic.name, { bold: true, size: 36, color: "0D9488" }),
      ...(v.clinic.legalName !== v.clinic.name ? [P(v.clinic.legalName, { size: 18 })] : []),
      P(v.clinic.address, { size: 18, color: "555555" }),
      P([v.clinic.phone, v.clinic.email].filter(Boolean).join("  |  "), { size: 18, color: "555555" }),
      ...(v.clinic.gstin ? [P(`GSTIN: ${v.clinic.gstin}`, { bold: true, size: 18 })] : []),
      P(""),
      P("TAX INVOICE", { bold: true, size: 28 }),
      P(`Invoice no.: ${v.number}    Issue date: ${v.issueDateText}${v.dueDateText ? `    Due date: ${v.dueDateText}` : ""}    Status: ${v.statusLabel}`),
      P(""),
      P("Bill to", { bold: true, size: 18, color: "555555" }),
      P(v.patient.name, { bold: true }),
      P(`Patient ID: ${v.patient.code}${v.patient.phone ? `    Phone: ${v.patient.phone}` : ""}`, { size: 18 }),
      P(""),
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [header, ...rows] }),
      P(""),
      totalsTable,
      P(""),
      P(`Amount in words: ${v.words}`, { size: 18 }),
      ...(v.notes ? [P(""), P("Notes", { bold: true, size: 18 }), P(v.notes, { size: 18 })] : []),
      P(""),
      P(v.clinic.invoiceFooter, { size: 16, color: "777777", align: AlignmentType.CENTER }),
    ] }],
  });
  return Packer.toBuffer(doc);
}

// ---------------------------------------------------------------- PNG / JPG

export async function renderImage(id: number | InvoiceView, format: "png" | "jpg"): Promise<Buffer> {
  const v = typeof id === "number" ? await view(id) : id;
  const { ImageResponse } = await import("next/og");
  const W = 1240;
  // ponytail: row height estimated from description length (~38 chars per line at 22px); measure with satori if it clips.
  const rowsH = v.lines.reduce((h, l) => h + 34 + Math.max(1, Math.ceil(descHsn(l).length / 38)) * 30, 0);
  const height = Math.max(1754, 1150 + rowsH + (v.notes ? 60 + Math.ceil(v.notes.length / 90) * 30 : 0));
  const c = { ink: "#14181c", muted: "#5f6b73", teal: "#0d9488", line: "#dfe3e5", head: "#eaf5f3" };
  const cols = [60, 520, 90, 150, 130, 90, 200];
  const cellStyle = (i: number, bold = false) => ({ display: "flex", width: cols[i] * 0.88, justifyContent: i >= 2 ? "flex-end" : "flex-start", fontWeight: bold ? 700 : 400, paddingRight: 8 });
  const totals: [string, string, boolean][] = [
    ["Subtotal", `Rs. ${amt(v.subtotalPaise)}`, false],
    ...(v.discountPaise ? [["Discount", `- Rs. ${amt(v.discountPaise)}`, false] as [string, string, boolean]] : []),
    ...v.taxRows.map(([k, p]) => [k, `Rs. ${amt(p)}`, false] as [string, string, boolean]), ["Total", `Rs. ${amt(v.totalPaise)}`, true], ["Paid", `Rs. ${amt(v.paidPaise)}`, false], ["Balance due", `Rs. ${amt(v.balancePaise)}`, true],
  ];
  const meta = [["Invoice no.", v.number], ["Issue date", v.issueDateText], ...(v.dueDateText ? [["Due date", v.dueDateText]] : []), ["Status", v.statusLabel]];
  const res = new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: W, height, background: "#fff", color: c.ink, padding: 80, fontSize: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 700 }}>
            <div style={{ display: "flex", fontSize: 46, fontWeight: 700, color: c.teal }}>{v.clinic.name}</div>
            {v.clinic.legalName !== v.clinic.name && <div style={{ display: "flex", color: c.muted }}>{v.clinic.legalName}</div>}
            <div style={{ display: "flex", color: c.muted, marginTop: 6 }}>{v.clinic.address}</div>
            <div style={{ display: "flex", color: c.muted }}>{[v.clinic.phone, v.clinic.email].filter(Boolean).join("  |  ")}</div>
            {v.clinic.gstin && <div style={{ display: "flex", fontWeight: 700, marginTop: 6 }}>{`GSTIN: ${v.clinic.gstin}`}</div>}
          </div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>TAX INVOICE</div>
        </div>
        <div style={{ display: "flex", height: 2, background: c.line, margin: "36px 0" }} />
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", color: c.muted, fontSize: 20 }}>Bill to</div>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 700 }}>{v.patient.name}</div>
            <div style={{ display: "flex", color: c.muted }}>{`Patient ID: ${v.patient.code}`}</div>
            {v.patient.phone && <div style={{ display: "flex", color: c.muted }}>{v.patient.phone}</div>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            {meta.map(([k, val]) => (
              <div key={k} style={{ display: "flex", gap: 20 }}><span style={{ color: c.muted }}>{k}</span><span style={{ fontWeight: 700 }}>{val}</span></div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 40 }}>
          <div style={{ display: "flex", background: c.head, padding: "14px 10px", fontSize: 22 }}>
            {["#", "Description", "Qty", "Rate", "Disc.", "GST", "Amount"].map((h, i) => <div key={h} style={cellStyle(i, true)}>{h}</div>)}
          </div>
          {v.lines.map((l) => (
            <div key={l.n} style={{ display: "flex", padding: "16px 10px", borderBottom: `2px solid ${c.line}`, fontSize: 22 }}>
              {[String(l.n), descHsn(l), l.qty, l.rate, l.discount || "-", l.gst, l.amount].map((t, i) => <div key={i} style={cellStyle(i)}>{t}</div>)}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginTop: 30 }}>
          {totals.map(([k, val, b]) => (
            <div key={k} style={{ display: "flex", width: 520, justifyContent: "space-between", fontWeight: b ? 700 : 400, fontSize: b ? 28 : 24, marginTop: 6 }}>
              <span style={{ color: b ? c.ink : c.muted }}>{k}</span><span>{val}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 30, color: c.muted, fontSize: 22 }}>{`Amount in words: ${v.words}`}</div>
        {v.notes && <div style={{ display: "flex", flexDirection: "column", marginTop: 24, fontSize: 22 }}><span style={{ fontWeight: 700 }}>Notes</span><span style={{ color: c.muted }}>{v.notes}</span></div>}
        <div style={{ display: "flex", marginTop: "auto", justifyContent: "center", color: c.muted, fontSize: 20 }}>{v.clinic.invoiceFooter}</div>
      </div>
    ),
    { width: W, height },
  );
  const png = Buffer.from(await res.arrayBuffer());
  if (format === "png") return png;
  const { default: sharp } = await import("sharp");
  return sharp(png).flatten({ background: "#ffffff" }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
