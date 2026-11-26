export type PageAudit = {
  url: string; status: number; title: string; titleLen: number; desc: string; descLen: number;
  canonical: string; robots: string; xRobots: string; h1Count: number; outline: string[]; skipped: boolean;
  eyebrowBeforeH1: boolean; imgsMissingAlt: number; jsonLdTypes: string[]; jsonLdValid: boolean; lang: string;
  ogImage: string; twitterCard: string; pCount: number; problems: string[];
};

const attr = (tag: string, name: string) => (tag.match(new RegExp(`${name}="([^"]*)"`, "i")) || [])[1] || "";
const metaContent = (html: string, key: string) => {
  const m = html.match(new RegExp(`<meta[^>]+(?:name|property)="${key}"[^>]*>`, "i"));
  return m ? attr(m[0], "content") : "";
};
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export function auditHtml(url: string, status: number, html: string, xRobots = ""): PageAudit {
  const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim();
  const desc = decode(metaContent(html, "description"));
  const canonical = attr((html.match(/<link[^>]+rel="canonical"[^>]*>/i) || [""])[0], "href");
  const robots = metaContent(html, "robots");
  const lang = (html.match(/<html[^>]*\slang="([^"]+)"/i) || [])[1] || "";
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  const heads = [...body.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => ({ l: Number(m[1]), t: decode(m[2].replace(/<[^>]+>/g, "")).trim() }));
  let skipped = false;
  for (let i = 1; i < heads.length; i++) if (heads[i].l > heads[i - 1].l + 1) skipped = true;
  const h1Idx = body.search(/<h1[\s>]/i);
  const before = h1Idx > 0 ? body.slice(Math.max(0, h1Idx - 1500), h1Idx) : "";
  const eyebrowBeforeH1 = /class="[^"]*eyebrow[^"]*"/.test(before);
  const imgs = [...body.matchAll(/<img\s[^>]*>/gi)].map((m) => m[0]);
  const imgsMissingAlt = imgs.filter((t) => !/\salt="/i.test(t)).length;
  const types: string[] = [];
  let jsonLdValid = true;
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (v: unknown) => {
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v === "object") {
          const t = (v as Record<string, unknown>)["@type"];
          if (t) (Array.isArray(t) ? t : [t]).forEach((x) => types.push(String(x)));
          Object.values(v).forEach(walk);
        }
      };
      walk(JSON.parse(m[1]));
    } catch { jsonLdValid = false; }
  }
  const ogImage = metaContent(html, "og:image");
  const twitterCard = metaContent(html, "twitter:card");
  const pCount = (body.match(/<p[\s>]/gi) || []).length;
  const h1Count = heads.filter((h) => h.l === 1).length;
  const problems: string[] = [];
  if (status !== 200) problems.push(`status ${status}`);
  if (h1Count !== 1) problems.push(`${h1Count} H1 elements`);
  if (skipped) problems.push("skipped heading level");
  if (!eyebrowBeforeH1) problems.push("no eyebrow before H1");
  if (!title || title.length > 60) problems.push(`title length ${title.length}`);
  if (desc.length < 140 || desc.length > 160) problems.push(`description length ${desc.length}`);
  if (!/^https:\/\//.test(canonical)) problems.push("canonical missing or not absolute");
  if (!/^https?:\/\//.test(ogImage)) problems.push("og:image missing or not absolute");
  if (twitterCard !== "summary_large_image") problems.push("twitter card missing");
  if (!jsonLdValid || !types.length) problems.push("JSON-LD missing or invalid");
  if (imgsMissingAlt) problems.push(`${imgsMissingAlt} images without alt`);
  if (lang !== "en-IN") problems.push(`lang=${lang}`);
  if (!pCount) problems.push("no <p> elements");
  return { url, status, title, titleLen: title.length, desc, descLen: desc.length, canonical, robots, xRobots, h1Count, outline: heads.map((h) => `H${h.l} ${h.t}`), skipped, eyebrowBeforeH1, imgsMissingAlt, jsonLdTypes: [...new Set(types)], jsonLdValid, lang, ogImage, twitterCard, pCount, problems };
}
