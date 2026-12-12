"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { dragStage } from "../../_actions/leads";
import { toast } from "../../_components/toast";

/** A pipeline column that accepts dropped lead cards. */
export function DropCol({ stage, label, children, enabled }: { stage: string; label: string; children: ReactNode; enabled: boolean }) {
  const router = useRouter();
  const [over, setOver] = useState(false);
  const [, start] = useTransition();
  if (!enabled) return <section className="col" aria-labelledby={`col-${stage}`}>{children}</section>;
  return (
    <section className={over ? "col drop-over" : "col"} aria-labelledby={`col-${stage}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault(); setOver(false);
        const id = Number(e.dataTransfer.getData("text/lead"));
        if (!id || e.dataTransfer.getData("text/stage") === stage) return;
        start(async () => {
          const r = await dragStage(id, stage);
          if (r.ok) { toast(`Moved to ${label}.`, "success"); router.refresh(); } else toast(r.error, "error");
        });
      }}>
      {children}
    </section>
  );
}

export function DragCard({ id, stage, className, children, enabled }: { id: number; stage: string; className: string; children: ReactNode; enabled: boolean }) {
  return (
    <li className={className} draggable={enabled} onDragStart={(e) => { e.dataTransfer.setData("text/lead", String(id)); e.dataTransfer.setData("text/stage", stage); }}>
      {children}
    </li>
  );
}
