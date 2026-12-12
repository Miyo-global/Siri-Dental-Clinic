"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Moon, Plus, Search, User } from "lucide-react";
import { searchPeople, type Hit } from "../_actions/search";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { flipTheme } from "./ThemeToggle";
import type { NavItem } from "./Nav";

export type QuickAction = { href: string; label: string };

/** ⌘K / Ctrl+K: jump to any page this role can open, or start a common task. */
export function CommandMenu({ items, actions }: { items: NavItem[]; actions: QuickAction[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(() => { searchPeople(q).then((h) => { if (live) setHits(h); }).catch(() => {}); }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const router = useRouter();
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const go = (href: string) => { setOpen(false); setQ(""); router.push(href); };
  return (
    <>
      <button type="button" className="cmdk-trigger" onClick={() => setOpen(true)} aria-keyshortcuts="Meta+K Control+K">
        <Search size={16} aria-hidden />
        <span>Search</span>
        <kbd aria-hidden>⌘K</kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent hideClose className="overflow-hidden p-0">
          <DialogTitle className="sr-only">Search the CRM</DialogTitle>
          <DialogDescription className="sr-only">Type to find a page or an action, then press Enter.</DialogDescription>
          <Command loop>
            <CommandInput value={q} onValueChange={setQ} placeholder="Find a patient, a page or a task…" aria-label="Search patients, leads, pages and actions" />
            <CommandList>
              <CommandEmpty>Nothing matches. Try another word.</CommandEmpty>
              {q.trim().length >= 2 && hits.length > 0 && (
                <CommandGroup heading="People">
                  {hits.map((h) => (
                    <CommandItem key={h.href} value={`${h.label} ${h.sub} ${q}`} onSelect={() => go(h.href)}><User size={16} aria-hidden />{h.label}<CommandShortcut>{h.sub}</CommandShortcut></CommandItem>
                  ))}
                </CommandGroup>
              )}
              {actions.length > 0 && (
                <CommandGroup heading="Create">
                  {actions.map((a) => (
                    <CommandItem key={a.href} value={a.label} onSelect={() => go(a.href)}><Plus size={16} aria-hidden />{a.label}</CommandItem>
                  ))}
                </CommandGroup>
              )}
              <CommandGroup heading="Go to">
                {items.map((it) => (
                  <CommandItem key={it.href} value={`${it.label} ${it.group ?? ""}`} onSelect={() => go(it.href)}>
                    <ArrowRight size={16} aria-hidden />{it.label}
                    {it.group && <CommandShortcut>{it.group}</CommandShortcut>}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup heading="Settings">
                <CommandItem value="Switch light dark theme mode" onSelect={() => { flipTheme(); setOpen(false); }}><Moon size={16} aria-hidden />Switch light or dark mode</CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
