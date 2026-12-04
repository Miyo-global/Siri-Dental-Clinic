import { describe, expect, it } from "vitest";
import { amountInWords, balance, computeTotals, financialYear, formatInvoiceNumber, invoiceFormSchema, statusAfterPayment } from "@/lib/crm/invoice";

describe("computeTotals", () => {
  it("applies discount, GST and rounds half up per line", () => {
    const t = computeTotals([
      { description: "Scaling", qty: 1, unitPaise: 150000, discountPaise: 10000, gstRate: 18 },
      { description: "Brush", qty: 0.5, unitPaise: 12345, gstRate: 5 },
    ]);
    // line 1: 1500 - 100 = 1400, tax 252
    expect(t.lines[0]).toMatchObject({ gross: 150000, discount: 10000, taxable: 140000, tax: 25200, total: 165200 });
    // line 2: 0.5 * 123.45 = 61.725 -> 6173 paise, tax 5% = 308.65 -> 309
    expect(t.lines[1]).toMatchObject({ gross: 6173, discount: 0, tax: 309, total: 6482 });
    expect(t).toMatchObject({ subtotalPaise: 156173, discountPaise: 10000, taxPaise: 25509, totalPaise: 171682 });
  });

  it("caps discount at the line amount and ignores negatives", () => {
    const t = computeTotals([
      { description: "A", qty: 2, unitPaise: 1000, discountPaise: 99999, gstRate: 12 },
      { description: "B", qty: 1, unitPaise: 1000, discountPaise: -500 },
    ]);
    expect(t.lines[0]).toMatchObject({ gross: 2000, discount: 2000, taxable: 0, tax: 0, total: 0 });
    expect(t.lines[1]).toMatchObject({ discount: 0, total: 1000 });
  });

  it("handles no items and rejects bad qty or rate", () => {
    expect(computeTotals([])).toMatchObject({ lines: [], subtotalPaise: 0, totalPaise: 0 });
    expect(() => computeTotals([{ description: "x", qty: 0, unitPaise: 1 }])).toThrow();
    expect(() => computeTotals([{ description: "x", qty: 1, unitPaise: 1, gstRate: 7 }])).toThrow();
  });
});

describe("payments", () => {
  it("derives status and balance", () => {
    expect(statusAfterPayment(1000, 0)).toBe("issued");
    expect(statusAfterPayment(1000, 400)).toBe("partially_paid");
    expect(statusAfterPayment(1000, 1000)).toBe("paid");
    expect(balance(1000, 400)).toBe(600);
    expect(balance(1000, 1200)).toBe(0);
  });
});

describe("numbering", () => {
  it("splits the financial year on 1 April", () => {
    expect(financialYear("2027-03-31")).toBe("2026-27");
    expect(financialYear("2027-04-01")).toBe("2027-28");
    expect(financialYear(new Date("2026-03-31T19:00:00Z"))).toBe("2026-27"); // 1 Apr 00:30 IST
    expect(financialYear("2099-06-01")).toBe("2099-00");
  });
  it("formats the number", () => {
    expect(formatInvoiceNumber("SD", "2026-27", 1)).toBe("SD/2026-27/0001");
    expect(formatInvoiceNumber("SD", "2026-27", 12345)).toBe("SD/2026-27/12345");
  });
});

describe("amountInWords", () => {
  it("uses the Indian system", () => {
    expect(amountInWords(0)).toBe("Rupees Zero Only");
    expect(amountInWords(100)).toBe("Rupees One Only");
    expect(amountInWords(123450)).toBe("Rupees One Thousand Two Hundred Thirty Four and Fifty Paise Only");
    expect(amountInWords(100000 * 100)).toBe("Rupees One Lakh Only");
    expect(amountInWords(1234567890)).toBe("Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Ninety Paise Only");
  });
});

describe("invoiceFormSchema", () => {
  it("rejects a due date before the issue date and 3 decimal qty", () => {
    const base = { patientId: "3", issueDate: "2026-12-04", items: [{ description: "X", qty: 1, unitPaise: 100 }] };
    expect(invoiceFormSchema.safeParse(base).success).toBe(true);
    expect(invoiceFormSchema.safeParse({ ...base, dueDate: "2026-12-01" }).success).toBe(false);
    expect(invoiceFormSchema.safeParse({ ...base, items: [{ description: "X", qty: 1.125, unitPaise: 100 }] }).success).toBe(false);
  });
});

import { upiLink } from "@/lib/crm/invoice";
describe("upiLink", () => {
  it("builds an NPCI link in rupees", () => {
    expect(upiLink({ pa: "siri@okhdfc", pn: "Siri Dental", paise: 150050, note: "SD/2026-27/0001" }))
      .toBe("upi://pay?pa=siri%40okhdfc&pn=Siri%20Dental&am=1500.50&cu=INR&tn=SD%2F2026-27%2F0001");
  });
});
