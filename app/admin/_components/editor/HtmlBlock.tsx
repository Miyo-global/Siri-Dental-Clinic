"use client";

import { Node, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { HTML_BLOCK_MAX, htmlBlockFrame } from "@/lib/html-block";

function HtmlBlockView({ node, updateAttributes, deleteNode, editor, extension }: NodeViewProps) {
  const canEdit = editor.isEditable && !!extension.options.admin;
  const code = String(node.attrs.code ?? "");
  const [preview, setPreview] = useState(false);
  return (
    <NodeViewWrapper className="html-block" data-drag-handle="" style={{ margin: "16px 0", padding: 12, border: "1px dashed currentColor", borderRadius: 8 }}>
      <div contentEditable={false} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px", marginBottom: 8, fontSize: 13 }}>
        <b>Custom HTML / Script</b>
        <span style={{ flex: 1, opacity: 0.7 }}>Runs on this post only, in a sandboxed frame.{canEdit ? "" : " Only admins can edit it."}</span>
        <button type="button" onClick={() => setPreview(!preview)}>{preview ? "Edit code" : "Preview"}</button>
        {canEdit && <button type="button" className="danger-text" onClick={deleteNode}>Remove</button>}
      </div>
      {preview ? (
        <div dangerouslySetInnerHTML={{ __html: htmlBlockFrame(code) }} />
      ) : (
        <textarea
          aria-label="Custom HTML, CSS and JavaScript"
          spellCheck={false}
          rows={14}
          maxLength={HTML_BLOCK_MAX}
          value={code}
          readOnly={!canEdit}
          placeholder={'<div id="tool"></div>\n<style>#tool{...}</style>\n<script>/* runs on the live post */</script>'}
          onChange={(e) => updateAttributes({ code: e.target.value })}
          style={{ width: "100%", minHeight: 200, fontFamily: "ui-monospace, monospace", fontSize: 13 }}
        />
      )}
    </NodeViewWrapper>
  );
}

/** Atom block holding raw HTML/CSS/JS; stored as div[data-type=html-block][data-code], shown on the site in a sandboxed iframe. */
export const HtmlBlock = Node.create<{ admin: boolean }>({
  name: "htmlBlock",
  addOptions() {
    return { admin: false };
  },
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { code: { default: "" } };
  },
  parseHTML() {
    return [{ tag: 'div[data-type="html-block"]', getAttrs: (el) => ({ code: (el as HTMLElement).getAttribute("data-code") ?? "" }) }];
  },
  renderHTML({ node }) {
    return ["div", { "data-type": "html-block", "data-code": node.attrs.code }];
  },
  addNodeView() {
    return ReactNodeViewRenderer(HtmlBlockView);
  },
});
