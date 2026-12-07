"use client";

import * as React from "react";
import { Command as C } from "cmdk";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

export const Command = ({ className, ...p }: React.ComponentProps<typeof C>) => <C className={cn("flex flex-col overflow-hidden", className)} {...p} />;

export function CommandInput({ className, ...p }: React.ComponentProps<typeof C.Input>) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-4" cmdk-input-wrapper="">
      <Search size={16} className="shrink-0 text-muted-foreground" aria-hidden />
      <C.Input className={cn("ui-cmd-input h-12 w-full bg-transparent text-[15px] outline-none", className)} {...p} />
    </div>
  );
}
export const CommandList = ({ className, ...p }: React.ComponentProps<typeof C.List>) => <C.List className={cn("max-h-[min(60vh,420px)] overflow-y-auto overscroll-contain p-2", className)} {...p} />;
export const CommandEmpty = (p: React.ComponentProps<typeof C.Empty>) => <C.Empty className="px-3 py-8 text-center text-sm text-muted-foreground" {...p} />;
export const CommandGroup = ({ className, ...p }: React.ComponentProps<typeof C.Group>) => (
  <C.Group className={cn("[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground", className)} {...p} />
);
export const CommandItem = ({ className, ...p }: React.ComponentProps<typeof C.Item>) => (
  <C.Item className={cn("flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-md px-3 text-sm data-[selected=true]:bg-secondary data-[selected=true]:text-secondary-foreground", className)} {...p} />
);
export const CommandShortcut = ({ className, ...p }: React.ComponentProps<"span">) => <span className={cn("ml-auto text-xs text-muted-foreground", className)} {...p} />;
