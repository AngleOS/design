"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import { Children, type ReactNode, useId } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/collapsible.js";
import { Haptic } from "../components/haptic.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";

// One step of an agent's plan, open to the things it did. A step that did nothing it can list is a plain line.

const line = "flex items-center gap-2";

export function Task({
  icon: Icon,
  title,
  detail,
  defaultOpen = true,
  open,
  onOpenChange,
  listClassName,
  children,
}: {
  icon: LucideIcon;
  title: string;
  // A short note after the title, such as where the step ran.
  detail?: string;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  listClassName?: string;
  children?: ReactNode;
}) {
  const id = useId();
  const heading = (
    <>
      <Icon aria-hidden className="size-4 shrink-0" />
      <span id={id} className="text-left">
        {title}
      </span>
      {detail && <span className="shrink-0 text-xs font-normal text-muted-foreground">{detail}</span>}
    </>
  );
  if (Children.count(children) === 0) {
    return <div className={cn(line, "font-medium")}>{heading}</div>;
  }
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} defaultOpen={open === undefined ? defaultOpen : undefined}>
      <CollapsibleTrigger
        className={cn(
          pressRow,
          line,
          "group/task relative w-full rounded-md font-medium outline-none hover:text-foreground press:text-foreground press:opacity-70 focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11",
        )}
      >
        {heading}
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-data-[state=open]/task:rotate-90"
        />
        <Haptic kind="row" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul aria-labelledby={id} className={cn("mt-1 ml-2 space-y-1 border-l-2 pl-4", listClassName)}>
          {children}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function TaskItem({ children }: { children: ReactNode }) {
  return <li className="truncate text-muted-foreground">{children}</li>;
}
