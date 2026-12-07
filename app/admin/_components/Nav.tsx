"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";
import { motion } from "motion/react";

export type NavItem = { href: string; label: string; badge?: number; group?: string; soon?: boolean };

/** Groups listed here start folded unless one of their pages is open. */
const FOLDED = new Set(["Blog"]);

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname() || "";
  const norm = path.startsWith("/admin") ? path : `/admin${path === "/" ? "" : path}`;
  const isActive = (it: NavItem) => (it.href === "/admin" ? norm === "/admin" : norm === it.href || norm.startsWith(`${it.href}/`));
  const link = (it: NavItem) => (
    <li key={it.href}>
      <Link href={it.href} prefetch={false} aria-current={isActive(it) ? "page" : undefined}>
        {isActive(it) && <motion.span layoutId="nav-pill" className="nav-pill" aria-hidden transition={{ type: "spring", stiffness: 520, damping: 42 }} />}
        <span>{it.label}</span>
        {it.soon ? <span className="soon">Soon</span> : null}
        {it.badge ? <span className="count" aria-label={`${it.badge} waiting`}>{it.badge}</span> : null}
      </Link>
    </li>
  );
  const groups: { name?: string; items: NavItem[] }[] = [];
  for (const it of items) {
    const last = groups[groups.length - 1];
    if (last && last.name === it.group) last.items.push(it); else groups.push({ name: it.group, items: [it] });
  }
  return (
    <nav aria-label="Admin">
      <ul className="nav">
        {groups.map((g, gi) => {
          if (!g.name) return <Fragment key={gi}>{g.items.map(link)}</Fragment>;
          if (FOLDED.has(g.name)) {
            const badge = g.items.reduce((n, it) => n + (it.badge ?? 0), 0);
            return (
              <li key={gi} className="nav-fold">
                <details open={g.items.some(isActive)}>
                  <summary className="nav-group">{g.name}{badge ? <span className="count">{badge}</span> : null}</summary>
                  <ul className="nav">{g.items.map(link)}</ul>
                </details>
              </li>
            );
          }
          return <Fragment key={gi}><li className="nav-group" aria-hidden>{g.name}</li>{g.items.map(link)}</Fragment>;
        })}
      </ul>
    </nav>
  );
}

/** Sidebar on desktop; a collapsed "Menu" on phones and tablets that closes again after each page change. */
export function SideMenu({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const show = openOn === path;
  return (
    <details className={show ? "side-menu show" : "side-menu"} open>
      <summary aria-expanded={show} onClick={(e) => { e.preventDefault(); setOpenOn(show ? null : path); }}>Menu</summary>
      <Nav items={items} />
    </details>
  );
}
