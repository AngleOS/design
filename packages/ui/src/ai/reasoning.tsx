"use client";

import { Brain, ChevronDown, ChevronRight, CircleAlert } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { Button } from "../components/button.js";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/collapsible.js";
import { Haptic } from "../components/haptic.js";
import { useIsMobileFromFirstRender } from "../hooks/use-mobile.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { thoughtLabel } from "./thought-label.js";

// A model's thinking, open while it streams and collapsed under how long it took once the answer starts. On a phone
// it stays collapsed while it streams too, as a long thought would push the answer off the screen. Opening or closing
// it by hand sticks.

type ReasoningState = { streaming: boolean; durationMs?: number };

const ReasoningContext = createContext<ReasoningState>({ streaming: false });

export function Reasoning({ streaming, durationMs, children }: ReasoningState & { children: ReactNode }) {
  const [chosen, setChosen] = useState<boolean>();
  const phone = useIsMobileFromFirstRender();
  return (
    <ReasoningContext value={{ streaming, durationMs }}>
      <Collapsible className="text-muted-foreground" open={chosen ?? (streaming && !phone)} onOpenChange={setChosen}>
        {children}
      </Collapsible>
    </ReasoningContext>
  );
}

// failed marks a fold that hides a step that failed, such as a tool call in a chain of thought.
export function ReasoningTrigger({ failed = false }: { failed?: boolean }) {
  const { streaming, durationMs } = useContext(ReasoningContext);
  return (
    <CollapsibleTrigger
      className={cn(
        pressRow,
        "group/trigger relative -ml-2 flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors duration-150 ease-out outline-none hover:bg-muted/60 hover:text-foreground press:bg-muted/60 press:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11",
      )}
    >
      <Brain aria-hidden className="size-4 shrink-0" />
      <span className={cn("min-w-0 truncate", streaming && "shimmer")}>{thoughtLabel(streaming, durationMs)}</span>
      {failed && (
        <>
          <CircleAlert aria-hidden className="size-4 shrink-0 text-destructive" />
          <span className="sr-only">, a step failed</span>
        </>
      )}
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 transition-transform duration-150 ease-out group-data-[state=open]/trigger:rotate-90"
      />
      <Haptic kind="row" />
    </CollapsibleTrigger>
  );
}

// A thought this long scrolls in a capped box until the reader asks for all of it.
const longReasoningChars = 800;
const longReasoningLines = 14;

export function ReasoningContent({ children }: { children: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = children.length > longReasoningChars || children.split("\n").length > longReasoningLines;
  return (
    <CollapsibleContent className="mt-2 border-l-2 pl-3 text-sm">
      <div
        className={cn("whitespace-pre-wrap", long && !expanded && "max-h-72 overflow-y-auto overscroll-contain pr-1")}
      >
        {children}
      </div>
      {long && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-expanded={expanded}
          onClick={() => setExpanded((was) => !was)}
          className="mt-1 -ml-2 text-muted-foreground hover:text-foreground"
        >
          <ChevronDown aria-hidden className={cn(expanded && "rotate-180")} />
          {expanded ? "Show less" : "Show full thinking"}
        </Button>
      )}
    </CollapsibleContent>
  );
}
