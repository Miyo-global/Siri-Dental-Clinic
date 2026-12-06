import { describe, expect, it } from "vitest";
import { sniffMime } from "@/lib/crm/patient-files";

const bytes = (...xs: (number | string)[]) => new Uint8Array(xs.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));

describe("patient files", () => {
  it("recognises JPG, PNG, WebP and PDF by their first bytes", () => {
    expect(sniffMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d))).toBe("image/png");
    expect(sniffMime(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("image/webp");
    expect(sniffMime(bytes("%PDF-1.7"))).toBe("application/pdf");
  });
  it("rejects anything else, such as a renamed text or SVG file", () => {
    expect(sniffMime(bytes("hello world"))).toBeNull();
    expect(sniffMime(bytes("<svg xmlns"))).toBeNull();
    expect(sniffMime(bytes("GIF89a"))).toBeNull();
  });

});
