import type { ReactNode } from "react";
import { CollapsibleContent } from "../components/collapsible.js";
import { cn } from "../lib/utils.js";
import { Reasoning, ReasoningTrigger } from "./reasoning.js";
import { thoughtLabel } from "./thought-label.js";

// A model's thinking and the tool calls it made in between, as one timeline of steps. It folds as Reasoning does,
// under how long the thinking took, and its line carries an alert when a step failed. A lone thought shows in it as
// ReasoningContent, so a thought that becomes a chain once a tool call follows it stays open or closed as it was.

export function ChainOfThought({
  streaming,
  durationMs,
  failed,
  children,
}: {
  streaming: boolean;
  durationMs?: number;
  failed?: boolean;
  children: ReactNode;
}) {
  return (
    <Reasoning streaming={streaming} durationMs={durationMs}>
      <ReasoningTrigger failed={failed} />
      {children}
    </Reasoning>
  );
}

export function ChainOfThoughtContent({ children }: { children: ReactNode }) {
  return (
    <CollapsibleContent>
      <ol aria-label="Chain of thought" className="mt-2">
        {children}
      </ol>
    </CollapsibleContent>
  );
}

// A step on the timeline's rail. card is a step drawn as a card, whose header line the rail's dot lines up with.
export function ChainOfThoughtStep({ card = false, children }: { card?: boolean; children: ReactNode }) {
  return (
    <li className="group/step flex gap-2.5">
      <div aria-hidden className="flex w-2 flex-col items-center">
        <div className={cn("flex h-5 items-center", card && "h-8 pointer-coarse:h-11")}>
          <div className="size-1.5 rounded-full bg-current" />
        </div>
        <div className="w-px flex-1 bg-border/70 group-last/step:hidden" />
      </div>
      <div className="min-w-0 flex-1 pb-1.5 group-last/step:pb-0 sm:pb-2.5">{children}</div>
    </li>
  );
}

export function ChainOfThoughtThought({
  streaming,
  durationMs,
  children,
}: {
  streaming: boolean;
  durationMs?: number;
  children: string;
}) {
  return (
    <ChainOfThoughtStep>
      <p className={cn("text-sm", streaming && "shimmer")}>{thoughtLabel(streaming, durationMs)}</p>
      <p className="mt-1 text-sm whitespace-pre-wrap">{children}</p>
    </ChainOfThoughtStep>
  );
}

export function ChainOfThoughtTool({ children }: { children: ReactNode }) {
  return <ChainOfThoughtStep card>{children}</ChainOfThoughtStep>;
}
