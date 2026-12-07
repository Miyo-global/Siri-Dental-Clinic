"use client";

import * as React from "react";
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { admRoot, cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;
export const DialogTitle = ({ className, ...p }: React.ComponentProps<typeof D.Title>) => <D.Title className={cn("text-base font-semibold", className)} {...p} />;
export const DialogDescription = ({ className, ...p }: React.ComponentProps<typeof D.Description>) => <D.Description className={cn("text-sm text-muted-foreground", className)} {...p} />;

export function DialogContent({ className, children, hideClose, ...p }: React.ComponentProps<typeof D.Content> & { hideClose?: boolean }) {
  return (
    <D.Portal container={admRoot()}>
      <D.Overlay className="ui-overlay fixed inset-0 z-[900] bg-black/45 backdrop-blur-[2px]" />
      <D.Content
        className={cn("ui-pop fixed left-1/2 top-[12vh] z-[901] w-[min(640px,calc(100vw-24px))] -translate-x-1/2 rounded-lg border border-border bg-popover text-popover-foreground shadow-2xl outline-none", className)}
        {...p}
      >
        {children}
        {!hideClose && (
          <D.Close className="absolute right-3 top-3 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted" aria-label="Close">
            <X size={16} aria-hidden />
          </D.Close>
        )}
      </D.Content>
    </D.Portal>
  );
}
