export type Column<T> = { header: string; value: (row: T) => string | number | null | undefined };

/** Stops spreadsheet apps from running a cell as a formula (CSV injection). */
function safe(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

export function toCsv<T>(rows: T[], cols: Column<T>[]): string {
  const cell = (v: unknown) => {
    const s = typeof v === "number" ? String(v) : safe(v == null ? "" : String(v));
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [cols.map((c) => cell(c.header)).join(",")];
  for (const r of rows) lines.push(cols.map((c) => cell(c.value(r))).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}

export async function toXlsx<T>(rows: T[], cols: Column<T>[], sheet = "Sheet1"): Promise<Buffer> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Siri Dental";
  const ws = wb.addWorksheet(sheet);
  ws.columns = cols.map((c) => ({ header: c.header, width: Math.max(12, c.header.length + 4) }));
  ws.getRow(1).font = { bold: true };
  for (const r of rows) ws.addRow(cols.map((c) => { const v = c.value(r); return typeof v === "string" ? safe(v) : v ?? ""; }));
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** One route answer for ?format=csv|xlsx. */
export async function tableResponse<T>(rows: T[], cols: Column<T>[], name: string, format: string | null): Promise<Response> {
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "xlsx") {
    const buf = await toXlsx(rows, cols, name);
    return new Response(new Uint8Array(buf), { headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}-${stamp}.xlsx"`, "Cache-Control": "no-store",
    } });
  }
  return new Response(toCsv(rows, cols), { headers: {
    "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}-${stamp}.csv"`, "Cache-Control": "no-store",
  } });
}
