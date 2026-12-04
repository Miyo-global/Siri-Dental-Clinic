"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";

export type NavItem = { href: string; label: string; badge?: number; group?: string; soon?: boolean };

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname() || "";
  const norm = path.startsWith("/admin") ? path : `/admin${path === "/" ? "" : path}`;
  return (
    <nav aria-label="Admin">
      <ul className="nav">
        {items.map((it, i) => {
          const active = it.href === "/admin" ? norm === "/admin" : norm === it.href || norm.startsWith(`${it.href}/`);
          const heading = it.group && it.group !== items[i - 1]?.group;
          return (
            <Fragment key={it.href}>
              {heading && <li className="nav-group" aria-hidden>{it.group}</li>}
              <li>
                <Link href={it.href} aria-current={active ? "page" : undefined}>
                  <span>{it.label}</span>
                  {it.soon ? <span className="soon">Soon</span> : null}
                  {it.badge ? <span className="count" aria-label={`${it.badge} waiting`}>{it.badge}</span> : null}
                </Link>
              </li>
            </Fragment>
          );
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
