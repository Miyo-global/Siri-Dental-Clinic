import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync("site/index.html", "utf8");
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1]
  .replace(/--display:[^;]+;--body:[^;]+;--mono:[^;]+;/, "--display:var(--font-display),Georgia,serif;--body:var(--font-body),system-ui,sans-serif;--mono:var(--font-mono),ui-monospace,monospace;")
  .replace(/url\('assets\//g, "url('/assets/")
  .replace(/h1,h2,h3\{/, "h1,h2,h3,.h1{")
  .replace(/\.static-copy h1\{/, ".static-copy .h1{");
let body = html.match(/<body>([\s\S]*?)<script>/)[1]
  .replace(/src="assets\//g, 'src="/assets/')
  .replace(/href="blog\/index\.html"/g, 'href="/blogs"')
  .replace(/<div class="static-copy">\s*<h1>([\s\S]*?)<\/h1>/, '<div class="static-copy">\n      <p class="h1">$1</p>')
  .replace(/(<h1 class="line split" data-seed="11">)/, '<p class="eyebrow-home">Dental clinic · Hyderabad</p>\n      $1');
const js = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/)[1].replace(/'assets\//g, "'/assets/");
writeFileSync("app/_legacy-home/home.css", css + "\n.eyebrow-home{font:500 12px/1.4 var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--deep-2);margin:0 0 14px}\n");
writeFileSync("app/_legacy-home/body.html", body.trim());
writeFileSync("app/_legacy-home/home.js", js.trim());
console.log("ported", css.length, body.length, js.length);
