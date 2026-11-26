import { Node, mergeAttributes } from "@tiptap/react";

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  parseHTML() { return [{ tag: "div.callout" }, { tag: "aside.callout" }, { tag: "div.note" }]; },
  renderHTML({ HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { class: "callout" }), 0]; },
});

export const CTA_TEXT = "Book a calm check-up";

export const CtaBlock = Node.create({
  name: "ctaBlock",
  group: "block",
  atom: true,
  selectable: true,
  parseHTML() { return [{ tag: "div.cta-block" }]; },
  renderHTML() { return ["div", { class: "cta-block" }, ["p", CTA_TEXT]]; },
});

export const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() { return { src: { default: null } }; },
  parseHTML() {
    return [{ tag: "iframe[src]", getAttrs: (el) => ({ src: (el as HTMLElement).getAttribute("src") }) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["iframe", {
      src: HTMLAttributes.src, title: "Embedded video", loading: "lazy", allowfullscreen: "true",
      allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture",
    }];
  },
});
