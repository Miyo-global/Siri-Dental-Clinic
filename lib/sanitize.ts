import sanitizeHtml from "sanitize-html";

export function sanitizeBody(html: string): string {
  const demoted = html.replace(/<h1(\s[^>]*)?>/gi, "<h2>").replace(/<\/h1>/gi, "</h2>")
    .replace(/<h[56](\s[^>]*)?>/gi, "<h4>").replace(/<\/h[56]>/gi, "</h4>");
  return sanitizeHtml(demoted, {
    allowedTags: [
      "h2", "h3", "h4", "p", "br", "hr", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li",
      "blockquote", "figure", "figcaption", "img", "table", "thead", "tbody", "tr", "th", "td",
      "div", "span", "iframe", "aside", "details", "summary", "code", "pre",
    ],
    allowedAttributes: {
      a: ["href", "rel", "target", "title"],
      img: ["src", "alt", "width", "height", "loading", "title"],
      iframe: ["src", "title", "allow", "allowfullscreen", "width", "height", "loading"],
      div: ["class", "data-type", "data-variant", "data-code"],
      aside: ["class", "data-type", "data-variant"],
      span: ["class"],
      p: ["class", "style"],
      h2: ["style"], h3: ["style"], h4: ["style"],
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
    // Only text alignment survives from inline styles (set by the editor's align buttons).
    allowedStyles: { "*": { "text-align": [/^(left|center|right)$/] } },
    allowedSchemes: ["https", "mailto", "tel"],
    allowedSchemesByTag: { a: ["https", "http", "mailto", "tel"] },
    allowProtocolRelative: false,
    allowedIframeHostnames: ["www.youtube-nocookie.com", "www.youtube.com", "player.vimeo.com"],
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href || "";
        const external = /^https?:\/\//.test(href) && !/siridental\.clinic/.test(href);
        if (external) return { tagName, attribs: { ...attribs, rel: "noopener noreferrer", target: "_blank" } };
        const { rel: _rel, ...rest } = attribs; // internal links never carry nofollow
        void _rel;
        return { tagName, attribs: rest.target === "_blank" ? { ...rest, rel: "noopener" } : rest };
      },
      img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: "lazy" } }),
    },
  });
}
