"use client";

import { useRef } from "react";

/** Finger or mouse signature. Writes a PNG data URL into the hidden "signature" input. */
export function SignaturePad() {
  const c = useRef<HTMLCanvasElement>(null), out = useRef<HTMLInputElement>(null), drawing = useRef(false);
  const ctx = () => c.current!.getContext("2d")!;
  const pos = (e: React.PointerEvent) => { const r = c.current!.getBoundingClientRect(); return [(e.clientX - r.left) * (c.current!.width / r.width), (e.clientY - r.top) * (c.current!.height / r.height)] as const; };
  const save = () => { if (out.current) out.current.value = c.current!.toDataURL("image/png"); };
  return (
    <div className="field">
      <span id="sig-l">Signature (draw with a finger or mouse)</span>
      <canvas ref={c} width={600} height={200} aria-labelledby="sig-l" role="img"
        style={{ width: "100%", maxWidth: 600, height: "auto", aspectRatio: "3 / 1", border: "1px solid var(--line-s)", borderRadius: "var(--rs)", background: "#fff", touchAction: "none" }}
        onPointerDown={(e) => { drawing.current = true; c.current!.setPointerCapture(e.pointerId); const [x, y] = pos(e); const g = ctx(); g.lineWidth = 3; g.lineCap = "round"; g.strokeStyle = "#111"; g.beginPath(); g.moveTo(x, y); }}
        onPointerMove={(e) => { if (!drawing.current) return; const [x, y] = pos(e); ctx().lineTo(x, y); ctx().stroke(); }}
        onPointerUp={() => { drawing.current = false; save(); }} />
      <input ref={out} type="hidden" name="signature" />
      <div><button type="button" className="btn sm ghost" onClick={() => { ctx().clearRect(0, 0, 600, 200); if (out.current) out.current.value = ""; }}>Clear signature</button></div>
    </div>
  );
}
