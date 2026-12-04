"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";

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
