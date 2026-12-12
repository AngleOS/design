import { ChevronRight, CircleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CodeBlock } from "../components/code-block.js";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/collapsible.js";
import { Haptic } from "../components/haptic.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";

// A model's tool call folded into one line saying what it did, open to its input and output. The line shimmers while
// the call runs and carries an alert when it failed.

export type ToolState = "running" | "done" | "error";

export function ToolCall({
  defaultOpen,
  className,
  children,
}: {
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className={cn("not-prose rounded-xl border border-border/70 bg-card/40 text-sm", className)}
    >
      {children}
    </Collapsible>
  );
}

export function ToolCallHeader({
  icon: Icon,
  title,
  tooltip,
  state,
  stateLabel,
  detail,
}: {
  icon: LucideIcon;
  title: string;
  tooltip?: string;
  state: ToolState;
  // Screen-reader text appended to the accessible name (defaults to "failed" in the error state).
  // Pass null when title already names the state so screen readers don't hear it twice.
  stateLabel?: string | null;
  // A short note at the line's end, such as where the call ran.
  detail?: string;
}) {
  const stateText = (stateLabel === undefined ? (state === "error" ? "failed" : null) : stateLabel)?.trim() || null;
  return (
    <CollapsibleTrigger
      data-tool-state={state}
      className={cn(
        pressRow,
        "group/trigger relative flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-muted-foreground transition-colors duration-150 ease-out outline-none hover:text-foreground press:bg-muted/50 press:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11 pointer-coarse:py-2.5",
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span title={tooltip ?? title} className={cn("min-w-0 flex-1 truncate text-left", state === "running" && "shimmer")}>
        {title}
      </span>
      {state === "error" && <CircleAlert aria-hidden className="size-4 shrink-0 text-destructive" />}
      {stateText && <span className="sr-only">, {stateText}</span>}
      {detail && <span className="ml-auto shrink-0 text-xs">{detail}</span>}
      <ChevronRight
        aria-hidden
        className={cn(
          "size-4 shrink-0 transition-transform duration-150 ease-out group-data-[state=open]/trigger:rotate-90",
          !detail && "ml-auto",
        )}
      />
      <Haptic kind="row" />
    </CollapsibleTrigger>
  );
}

export function ToolCallContent({ children }: { children: ReactNode }) {
  return <CollapsibleContent className="space-y-2.5 border-t border-border/60 px-3 py-2.5">{children}</CollapsibleContent>;
}

export function ToolCallInput({
  title = "Input",
  language,
  children,
}: {
  title?: string;
  language?: string;
  children: string;
}) {
  return <CodeBlock code={children} language={language} title={title} fold />;
}

// truncated marks output the tool cut short before the model read it.
export function ToolCallOutput({
  title = "Output",
  language,
  truncated = false,
  children,
}: {
  title?: string;
  language?: string;
  truncated?: boolean;
  children: string;
}) {
  return (
    <CodeBlock
      code={children.replace(/\n$/, "")}
      language={language}
      title={truncated ? `${title} (cut short)` : title}
      wrap
      fold
    />
  );
}
