export function stripHtml(html: string): string {
  return html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
}
export const wordCount = (html: string) => (stripHtml(html).match(/\S+/g) || []).length;
export const readTime = (words: number) => Math.max(1, Math.round(words / 200));

export type Heading = { level: 2 | 3; text: string; id: string };

export function withHeadingIds(html: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = [];
  const used = new Set<string>();
  const out = html.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi, (_m, lvl, attrs, inner) => {
    const text = stripHtml(inner);
    let id = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
    while (used.has(id)) id += "-x";
    used.add(id);
    headings.push({ level: Number(lvl) as 2 | 3, text, id });
    const cleanAttrs = String(attrs).replace(/\sid="[^"]*"/i, "");
    return `<h${lvl}${cleanAttrs} id="${id}">${inner}</h${lvl}>`;
  });
  return { html: out, headings };
}
