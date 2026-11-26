"use client";
import { useEffect } from "react";

export function Enhance() {
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".rv").forEach((el) => io.observe(el));
    const bar = document.querySelector<HTMLElement>(".progress");
    const art = document.querySelector<HTMLElement>(".article");
    let off = () => {};
    if (bar && art) {
      const tick = () => {
        const r = art.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
        bar.style.transform = `scaleX(${p})`;
      };
      addEventListener("scroll", tick, { passive: true });
      tick();
      off = () => removeEventListener("scroll", tick);
    }
    return () => { io.disconnect(); off(); };
  }, []);
  return null;
}
