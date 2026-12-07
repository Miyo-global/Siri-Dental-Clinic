import { describe, expect, it } from "vitest";
import { computeTotals, DENTAL_SAC, gstSummary, invoiceItemSchema } from "@/lib/crm/invoice";

describe("gstSummary", () => {
  it("groups lines by rate and splits tax into CGST and SGST", () => {
    const t = computeTotals([
      { description: "Crown", qty: 1, unitPaise: 1000000, gstRate: 18 },
      { description: "Whitening kit", qty: 1, unitPaise: 250001, gstRate: 18 },
      { description: "Scaling", qty: 1, unitPaise: 150000, gstRate: 0 },
    ]);
    const rows = gstSummary(t.lines);
    expect(rows.map((r) => r.rate)).toEqual([0, 18]);
    const r18 = rows[1];
    expect(r18.taxable).toBe(1250001);
    expect(r18.tax).toBe(225000); // 180000 + 45000 (45000.18 rounds down)
    expect(r18.cgst + r18.sgst).toBe(r18.tax);
    expect(rows[0]).toMatchObject({ tax: 0, cgst: 0, sgst: 0 });
  });

  it("gives the odd paisa to SGST", () => {
    const [r] = gstSummary([{ gstRate: 5, taxable: 1010, tax: 51 }]);
    expect(r).toMatchObject({ cgst: 25, sgst: 26 });
  });

  it("totals match the invoice tax", () => {
    const t = computeTotals([{ description: "A", qty: 3, unitPaise: 33333, gstRate: 12, discountPaise: 99 }]);
    const sum = gstSummary(t.lines).reduce((a, r) => a + r.cgst + r.sgst, 0);
    expect(sum).toBe(t.taxPaise);
  });
});

describe("invoice line HSN/SAC", () => {
  const base = { description: "Root canal", qty: 1, unitPaise: 500000 };
  it("defaults to the dental SAC", () => {
    expect(invoiceItemSchema.parse(base).hsnSac).toBe(DENTAL_SAC);
    expect(invoiceItemSchema.parse({ ...base, hsnSac: "" }).hsnSac).toBe(DENTAL_SAC);
  });
  it("keeps a valid code and rejects junk with a friendly message", () => {
    expect(invoiceItemSchema.parse({ ...base, hsnSac: "3306" }).hsnSac).toBe("3306");
    const r = invoiceItemSchema.safeParse({ ...base, hsnSac: "12ab" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe("HSN/SAC is 4 to 8 digits, for example 999312.");
  });
});
