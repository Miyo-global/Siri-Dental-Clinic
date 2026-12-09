// Custom HTML/CSS/JS blocks. The editor stores them as <div data-type="html-block" data-code="…"></div>;
// pages turn each one into a sandboxed srcdoc iframe, so the code runs there and never in the page itself.

export const HTML_BLOCK_MAX = 200_000;

const BLOCK = /<div\b[^>]*\bdata-type="html-block"[^>]*>\s*<\/div>/gi;
const CODE = /\bdata-code="([^"]*)"/i;

const decode = (s: string) =>
  s.replace(/&(quot|#34|#x22|apos|#39|#x27|lt|#60|#x3c|gt|#62|#x3e|amp|#38|#x26);/gi, (m, e: string) =>
    ({ quot: '"', "#34": '"', "#x22": '"', apos: "'", "#39": "'", "#x27": "'", lt: "<", "#60": "<", "#x3c": "<", gt: ">", "#62": ">", "#x3e": ">", amp: "&", "#38": "&", "#x26": "&" })[e.toLowerCase()] ?? m);

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Every custom HTML block's code in stored body HTML, in order (used to gate who may change them). */
export function htmlBlocks(html: string | null | undefined): string[] {
  return [...(html || "").matchAll(BLOCK)].map((m) => decode(m[0].match(CODE)?.[1] ?? ""));
}

// Reports the frame's content height to the page (FRAME_RESIZE listens) so the frame grows with it.
const RESIZE = `<script>(function(){var s=function(){parent.postMessage({htmlBlockHeight:Math.ceil(document.documentElement.scrollHeight)},"*")};addEventListener("load",s);new ResizeObserver(s).observe(document.documentElement);s()})()</script>`;
const FRAME_RESIZE = `<script>addEventListener("message",function(e){var h=e.data&&e.data.htmlBlockHeight;if(typeof h!=="number")return;document.querySelectorAll("iframe.html-block-frame").forEach(function(f){if(f.contentWindow===e.source)f.style.height=Math.min(Math.max(h,40),20000)+"px"})})</script>`;

// No allow-same-origin and no allow-top-navigation: the code gets an opaque origin with no access to the page or its cookies.
export function htmlBlockFrame(code: string): string {
  const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>html,body{margin:0}</style></head><body>${code}${RESIZE}</body></html>`;
  return `<iframe class="html-block-frame" title="Interactive tool" sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads" srcdoc="${attr(doc)}" style="display:block;width:100%;height:480px;border:0"></iframe>`;
}

/** Replaces stored HTML blocks with sandboxed iframes (plus one resize listener). Body HTML must already be sanitised. */
export function renderHtmlBlocks(html: string): string {
  let found = false;
  const out = html.replace(BLOCK, (m) => {
    const code = decode(m.match(CODE)?.[1] ?? "");
    if (!code.trim()) return "";
    found = true;
    return htmlBlockFrame(code);
  });
  return found ? out + FRAME_RESIZE : out;
}
