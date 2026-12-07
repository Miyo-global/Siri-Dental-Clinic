"use client";

import Link from "next/link";
import { ChevronDown, LogOut, Moon, UserRound } from "lucide-react";
import { authClient } from "@/lib/admin/auth-client";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { flipTheme } from "./ThemeToggle";

export function AccountMenu({ name, role }: { name: string; role: string }) {
  const initials = name.replace(/^QA-TEST\s+/i, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="acct-trigger">
        <span className="acct-avatar" aria-hidden>{initials}</span>
        <span className="who"><span className="who-name">{name}</span><span className="who-role">{role}</span></span>
        <ChevronDown size={16} aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel><strong className="block">{name}</strong><span className="text-muted-foreground">{role}</span></DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/admin/account"><UserRound size={16} aria-hidden />My account</Link></DropdownMenuItem>
        <DropdownMenuItem onSelect={flipTheme}><Moon size={16} aria-hidden />Light or dark mode</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={async () => { await authClient.signOut().catch(() => null); window.location.href = "/admin/login"; }}>
          <LogOut size={16} aria-hidden />Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
