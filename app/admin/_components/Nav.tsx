"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; badge?: number };

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname() || "";
  const norm = path.startsWith("/admin") ? path : `/admin${path === "/" ? "" : path}`;
  return (
    <nav aria-label="Admin">
      <ul className="nav">
        {items.map((it) => {
          const active = it.href === "/admin" ? norm === "/admin" : norm === it.href || norm.startsWith(`${it.href}/`);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={active ? "page" : undefined}>
                <span>{it.label}</span>
                {it.badge ? <span className="count" aria-label={`${it.badge} waiting`}>{it.badge}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
