"use client";

import * as React from "react";
import { DropdownMenu as M } from "radix-ui";
import { admRoot, cn } from "@/lib/utils";

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;
export function DropdownMenuContent({ className, sideOffset = 6, ...p }: React.ComponentProps<typeof M.Content>) {
  return (
    <M.Portal container={admRoot()}>
      <M.Content sideOffset={sideOffset} className={cn("ui-pop z-[800] min-w-56 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-xl", className)} {...p} />
    </M.Portal>
  );
}
export const DropdownMenuItem = ({ className, ...p }: React.ComponentProps<typeof M.Item>) => (
  <M.Item className={cn("flex min-h-10 cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 text-sm outline-none data-[highlighted]:bg-muted", className)} {...p} />
);
export const DropdownMenuLabel = ({ className, ...p }: React.ComponentProps<typeof M.Label>) => <M.Label className={cn("px-2.5 py-2 text-sm", className)} {...p} />;
export const DropdownMenuSeparator = ({ className, ...p }: React.ComponentProps<typeof M.Separator>) => <M.Separator className={cn("my-1 h-px bg-border", className)} {...p} />;
