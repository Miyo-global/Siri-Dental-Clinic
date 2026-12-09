import { describe, expect, it } from "vitest";
import { sanitizeBody } from "@/lib/sanitize";
import { htmlBlocks, renderHtmlBlocks } from "@/lib/html-block";

const code = `<div id="t"></div><style>#t{color:red}</style><script>t.textContent = "a" + 'b' + (1 < 2) + " & ok"</script>`;
const attr = code.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const stored = `<p>Intro</p><div data-type="html-block" data-code="${attr}"></div>`;

describe("custom HTML block", () => {
  it("keeps the code through sanitising, byte for byte", () => {
    const clean = sanitizeBody(stored);
    expect(htmlBlocks(clean)).toEqual([code]);
  });

  it("renders a sandboxed srcdoc iframe without same-origin, and never a live script in the page", () => {
    const out = renderHtmlBlocks(sanitizeBody(stored));
    expect(out).toContain('<iframe class="html-block-frame"');
    expect(out).toMatch(/sandbox="allow-scripts [^"]*"/);
    expect(out).not.toContain("allow-same-origin");
    expect(out).not.toContain('<div id="t">');
    expect(out.match(/<script>/g)).toHaveLength(1); // only the page's resize listener
  });

  it("leaves bodies without blocks alone", () => {
    expect(renderHtmlBlocks("<p>Hi</p>")).toBe("<p>Hi</p>");
  });
});
