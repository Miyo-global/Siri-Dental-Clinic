import sanitizeHtml from "sanitize-html";

export function sanitizeBody(html: string): string {
  const demoted = html.replace(/<h1(\s[^>]*)?>/gi, "<h2>").replace(/<\/h1>/gi, "</h2>")
    .replace(/<h[456](\s[^>]*)?>/gi, "<h3>").replace(/<\/h[456]>/gi, "</h3>");
  return sanitizeHtml(demoted, {
    allowedTags: [
      "h2", "h3", "p", "br", "hr", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li",
      "blockquote", "figure", "figcaption", "img", "table", "thead", "tbody", "tr", "th", "td",
      "div", "span", "iframe", "aside", "details", "summary", "code", "pre",
    ],
    allowedAttributes: {
      a: ["href", "rel", "target", "title"],
      img: ["src", "alt", "width", "height", "loading", "title"],
      iframe: ["src", "title", "allow", "allowfullscreen", "width", "height", "loading"],
      div: ["class", "data-type", "data-variant"],
      aside: ["class", "data-type", "data-variant"],
      span: ["class"],
      p: ["class"],
      ol: ["class", "start"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
    },
    allowedClasses: {
      div: ["note", "callout", "callout-info", "callout-warn", "cta-block", "faq-block", "table-wrap"],
      aside: ["note", "callout", "callout-info", "callout-warn", "cta-block"],
      p: ["disclaim", "lead"],
      ol: ["steps-list"],
      span: ["mono"],
    },
    allowedSchemes: ["https", "mailto", "tel"],
    allowedSchemesByTag: { a: ["https", "http", "mailto", "tel"] },
    allowProtocolRelative: false,
    allowedIframeHostnames: ["www.youtube-nocookie.com", "www.youtube.com", "player.vimeo.com"],
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href || "";
        const external = /^https?:\/\//.test(href) && !/siridental\.clinic/.test(href);
        return {
          tagName,
          attribs: external ? { ...attribs, rel: "noopener noreferrer", target: "_blank" } : attribs,
        };
      },
      img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: "lazy" } }),
    },
  });
}
