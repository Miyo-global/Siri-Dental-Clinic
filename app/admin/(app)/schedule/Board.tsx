"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { boardMove } from "../../_actions/appointments";
import { toast } from "../../_components/toast";
import css from "./board.module.css";

export type BoardVisit = { id: number; name: string; time: string; mins: number; col: string; sub: string; status: string; movable: boolean };

const ROW = 44;
const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return h! * 60 + m!; };

/** Grid of columns (chairs or doctors) by half-hour rows. Native drag and drop, plus a keyboard "Move" menu. */
export function Board({ day, mode, columns, times, visits, editable, step, open }: {
  day: string; mode: "chair" | "doctor"; columns: { key: string; label: string }[]; times: string[]; visits: BoardVisit[]; editable: boolean; step: number; open: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [over, setOver] = useState<string | null>(null);
  const [moving, setMoving] = useState<number | null>(null);
  const drop = (id: number, col: string, time: string) => start(async () => {
    const fd = new FormData();
    fd.set("id", String(id)); fd.set("day", day); fd.set("time", time); fd.set("mode", mode);
    fd.set(mode === "chair" ? "chair" : "doctorId", col);
    const r = await boardMove(fd);
    if (r.ok) { toast("Visit moved.", "success"); router.refresh(); } else toast(r.error, "error");
    setMoving(null);
  });
  return (
    <div className={css.wrap} tabIndex={0} role="region" aria-label="Schedule grid" aria-busy={pending}>
      <div className={css.grid} style={{ gridTemplateColumns: `64px repeat(${columns.length}, minmax(140px, 1fr))` }}>
        <div className={css.corner} />
        {columns.map((c) => <div key={c.key} className={css.colHead} aria-hidden="true">{c.label}</div>)}
        <div className={css.times}>{times.map((t) => <div key={t} style={{ height: ROW }}>{t}</div>)}</div>
        {columns.map((c) => (
          <div key={c.key} className={css.col} style={{ height: times.length * ROW }} aria-label={c.label} role="list">
            {times.map((t) => {
              const k = `${c.key}|${t}`;
              return (
                <div key={t} className={over === k ? `${css.cell} ${css.over}` : css.cell} style={{ height: ROW }}
                  onDragOver={editable ? (e) => { e.preventDefault(); setOver(k); } : undefined}
                  onDragLeave={() => setOver((o) => (o === k ? null : o))}
                  onDrop={editable ? (e) => { e.preventDefault(); setOver(null); const id = Number(e.dataTransfer.getData("text/plain")); if (id) drop(id, c.key, t); } : undefined}>
                  {moving != null && <button type="button" className={css.slotBtn} onClick={() => drop(moving, c.key, t)}>Move here: {c.label}, {t}</button>}
                </div>
              );
            })}
            {visits.filter((v) => v.col === c.key).map((v) => (
              <div key={v.id} role="listitem" className={v.movable ? css.visit : `${css.visit} ${css.fixed}`} draggable={editable && v.movable}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", String(v.id))}
                style={{ top: ((mins(v.time) - open) / step) * ROW + 1, height: Math.max((v.mins / step) * ROW - 3, 30) }}>
                <Link href={`/admin/appointments/${v.id}`} className={css.name}>{v.time} {v.name}</Link>
                <span className={css.sub}>{v.sub || v.status}</span>
                {editable && v.movable && <button type="button" className={css.moveBtn} onClick={() => setMoving(moving === v.id ? null : v.id)} aria-pressed={moving === v.id}>{moving === v.id ? "Cancel move" : "Move"}<span className="sr-only"> {v.name}</span></button>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
