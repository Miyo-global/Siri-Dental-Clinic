import { describe, expect, it } from "vitest";
import { sanitizeBody } from "@/lib/sanitize";
import { withHeadingIds } from "@/lib/text";

describe("sanitizeBody", () => {
  it("removes scripts and event handlers", () => {
    const out = sanitizeBody(`<p onclick="x()">hi</p><script>alert(1)</script><img src="https://a.b/c.jpg" onerror="x" alt="a">`);
    expect(out).not.toMatch(/script|onclick|onerror/);
  });
  it("demotes H1 to H2 and H4 to H3", () => {
    expect(sanitizeBody("<h1>A</h1><h4>B</h4>")).toBe("<h2>A</h2><h3>B</h3>");
  });
  it("blocks javascript: links and adds rel to external links", () => {
    expect(sanitizeBody(`<a href="javascript:alert(1)">x</a>`)).not.toMatch(/javascript/);
    expect(sanitizeBody(`<a href="https://www.nhs.uk/">x</a>`)).toMatch(/rel="noopener noreferrer"/);
  });
  it("only allows known iframe hosts", () => {
    expect(sanitizeBody(`<iframe src="https://evil.example/x"></iframe>`)).not.toMatch(/evil/);
    expect(sanitizeBody(`<iframe src="https://www.youtube-nocookie.com/embed/x"></iframe>`)).toMatch(/youtube-nocookie/);
  });
});

describe("withHeadingIds", () => {
  it("adds unique ids and builds the outline", () => {
    const r = withHeadingIds("<h2>Why</h2><h3>Step</h3><h2>Why</h2>");
    expect(r.headings.map((h) => h.id)).toEqual(["why", "step", "why-x"]);
    expect(r.html).toContain('<h2 id="why">');
  });
});
