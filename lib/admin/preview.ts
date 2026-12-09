import type { FaqItem, SourceItem } from "../db/schema";
import { readTime, withHeadingIds, wordCount } from "../text";
import { renderHtmlBlocks } from "../html-block";

export const esc = (s: string | null | undefined) =>
  (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FONTS = "https://fonts.googleapis.com/css2?family=Fraunces:opsz,SOFT,wght@9..144,0..100,500..700&family=Figtree:wght@400;500;600;700&display=swap";

const CSS = `
:root{--canvas:#EEF4F2;--panel:#F8FBFA;--deep:#0E3B3A;--deep-2:#14504E;--accent:#C8506A;--mint:#9ED6C8;--t1:#0F2423;--t2:#46625F;--line:#7FA9A2;--r:22px}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--canvas);color:var(--t1);font:400 17px/1.65 "Figtree",system-ui,sans-serif}
img,iframe{max-width:100%;display:block;border:0}
h1,h2,h3,h4{font-family:"Fraunces",Georgia,serif;font-weight:600;font-variation-settings:"SOFT" 60;line-height:1.1;letter-spacing:-.02em;margin:0;color:var(--deep)}
.mono{font:600 13px/1.4 "Figtree",system-ui,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:var(--t2)}
.banner{background:var(--deep);color:#fff;text-align:center;padding:8px 12px;font:600 13px/1.4 "Figtree",system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase}
.post-head{padding:clamp(40px,8vw,96px) clamp(16px,5vw,64px) 0;text-align:center}
.post-head h1{font-size:clamp(34px,5.6vw,72px);max-width:18ch;margin:18px auto 0;letter-spacing:-.03em}
.dek{font-size:clamp(18px,1.6vw,22px);color:var(--t2);max-width:50ch;margin:18px auto 0}
.byline{display:flex;justify-content:center;flex-wrap:wrap;gap:8px 22px;margin-top:22px;color:var(--t2);font-size:15px}
.cover{max-width:1180px;margin:clamp(28px,5vw,56px) auto 0;padding:0 clamp(16px,5vw,64px)}
.cover img{width:100%;aspect-ratio:21/9;object-fit:cover;border-radius:var(--r)}
@media (max-width:700px){.cover img{aspect-ratio:4/3}}
.article{max-width:700px;margin:0 auto;padding:clamp(40px,7vw,72px) clamp(18px,5vw,24px) 64px;font-size:clamp(17px,1.25vw,19px);line-height:1.75}
.article>*+*{margin-top:1.2em}
.article h2{font-size:clamp(26px,2.6vw,36px);margin-top:2em}
.article h3{font-size:clamp(20px,1.8vw,24px);margin-top:1.6em}
.article ul,.article ol{padding-left:1.2em}
.article a{color:var(--deep-2);text-underline-offset:3px}
.article blockquote{margin:2em 0;padding:0 0 0 26px;border-left:3px solid var(--mint);font:500 clamp(22px,2.2vw,28px)/1.35 "Bricolage Grotesque",Georgia,serif;color:var(--deep)}
.article h4{font-size:19px;margin-top:1.5em}
.article table{display:block;overflow-x:auto;width:100%;border-collapse:collapse;font-size:16px;border-radius:14px;box-shadow:inset 0 0 0 1px rgba(127,169,162,.45)}
.article th,.article td{border-bottom:1px solid rgba(127,169,162,.35);padding:12px 14px;text-align:left;vertical-align:top;min-width:120px}
.article th{background:#DCEDE8;font-weight:600}
.article tr:nth-child(even) td{background:rgba(248,251,250,.7)}
.article th p,.article td p{margin:0}
.article hr{border:0;height:1px;background:rgba(14,59,58,.18);margin:2.4em 0}
.article code{background:#E3EEEB;padding:.12em .4em;border-radius:6px;font-size:.9em}
.article pre{background:#0F2423;color:#E8F3F0;border-radius:14px;padding:18px 20px;overflow-x:auto}
.article pre code{background:none;padding:0;color:inherit}
.missing{color:#8A4B08;font-weight:600}
.article iframe{width:100%;aspect-ratio:16/9;border-radius:16px}
.article img{border-radius:16px}
.callout,.note{background:var(--panel);border-radius:var(--r);padding:22px 24px;border:1px solid rgba(127,169,162,.4)}
.cta-block{background:var(--deep);color:#fff;border-radius:var(--r);padding:28px;font:700 24px/1.2 "Bricolage Grotesque",Georgia,serif}
.cta-block p{margin:0}
.faq details{border-bottom:1px solid rgba(127,169,162,.4);padding:14px 0}
.faq summary{font-weight:600;cursor:pointer}
.disclaim{font-size:14px;color:var(--t2);border-top:1px solid rgba(14,59,58,.14);padding-top:22px;margin-top:3em!important}
.sources{font-size:15px}
`;

export type PreviewPost = {
  title: string; eyebrow?: string | null; deck?: string | null; bodyHtml: string;
  coverImage?: string | null; coverAlt?: string | null; readTime: number;
  faq?: FaqItem[] | null; sources?: SourceItem[] | null;
  category?: { name: string } | null; author?: { name: string } | null; reviewer?: { name: string } | null;
};

export function renderPreviewDoc(p: PreviewPost): string {
  const { html } = withHeadingIds(p.bodyHtml || "");
  const faq = (p.faq || []).filter((f) => f.q && f.a);
  const sources = (p.sources || []).filter((s) => s.title && /^https?:\/\//.test(s.url));
  return `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Preview: ${esc(p.title)}</title><link rel="stylesheet" href="${FONTS}"><style>${CSS}</style></head><body>
<div class="banner">Preview only. Not published.</div>
<header class="post-head">
<p class="mono">${esc(p.eyebrow || p.category?.name || "Siri Dental")}</p>
<h1>${esc(p.title)}</h1>
${p.deck ? `<p class="dek">${esc(p.deck)}</p>` : ""}
<p class="byline">${p.author ? `<span>${esc(p.author.name)}</span>` : `<span class="missing">No author chosen yet (Details tab)</span>`}${p.reviewer ? `<span>Reviewed by ${esc(p.reviewer.name)}</span>` : ""}<span>${readTime(wordCount(p.bodyHtml || ""))} min read</span></p>
</header>
${p.coverImage ? `<div class="cover"><img src="${esc(p.coverImage)}" alt="${esc(p.coverAlt)}"></div>` : ""}
<article class="article">${renderHtmlBlocks(html)}
${faq.length ? `<section class="faq"><h2>Questions people ask</h2>${faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</section>` : ""}
${sources.length ? `<section class="sources"><h2>Sources</h2><ol>${sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.title)}</a></li>`).join("")}</ol></section>` : ""}
<p class="disclaim">This article is general information, not a diagnosis. Please speak with a dentist about your own situation.</p>
</article></body></html>`;
}

