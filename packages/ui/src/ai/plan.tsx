"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/collapsible.js";
import { Haptic } from "../components/haptic.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";

// An agent's multi-step work in a card, headed by one line saying what it is doing (shimmering while it runs) or did,
// over its steps.

// Shows its steps while open says so, until the reader folds or opens them.
export function Plan({ open, children }: { open: boolean; children: ReactNode }) {
  const [chosen, setChosen] = useState<boolean>();
  return (
    <Collapsible open={chosen ?? open} onOpenChange={setChosen} className="not-prose rounded-2xl border text-sm">
      {children}
    </Collapsible>
  );
}

export function PlanTrigger({ icon: Icon, title, streaming }: { icon: LucideIcon; title: string; streaming: boolean }) {
  return (
    <CollapsibleTrigger
      className={cn(
        pressRow,
        "group/trigger relative flex w-full items-center gap-2 rounded-2xl px-4 py-2 text-muted-foreground transition-colors duration-150 ease-out outline-none hover:text-foreground press:bg-muted/50 press:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:py-3",
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className={cn("mr-auto text-left", streaming && "shimmer")}>{title}</span>
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 transition-transform duration-150 ease-out group-data-[state=open]/trigger:rotate-90"
      />
      <Haptic kind="row" />
    </CollapsibleTrigger>
  );
}

export function PlanContent({ children }: { children: ReactNode }) {
  return <CollapsibleContent className="space-y-2 border-t px-4 py-3">{children}</CollapsibleContent>;
}

export function PlanDescription({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}
