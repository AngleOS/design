"use client";

import { createContext, type ReactNode, useContext } from "react";
import { Button } from "../components/button.js";
import { Popover, PopoverContent, PopoverTrigger } from "../components/popover.js";
import { Progress } from "../components/progress.js";

// How much of the model's context window the conversation holds: a ring on the composer that opens to the numbers.
// Its parts read usedTokens and maxTokens from Context.

export type ContextUsage = { usedTokens: number; maxTokens: number };

// From here the next long message or reply may not fit, and the ring turns destructive.
export const nearlyFull = 90;

// The share of the window used, in whole percent. A count taken under a bigger model can be past a smaller one's
// window, and shows as full.
export function percentUsed({ usedTokens, maxTokens }: ContextUsage): number {
  if (maxTokens <= 0) return 0;
  return Math.min(100, Math.round((usedTokens / maxTokens) * 100));
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

// "12.4K / 41K": the tokens used of the window.
export function tokensOfWindow({ usedTokens, maxTokens }: ContextUsage): string {
  return `${compact.format(usedTokens)} / ${compact.format(maxTokens)}`;
}

const UsageContext = createContext<ContextUsage>({ usedTokens: 0, maxTokens: 0 });

export function Context({ usedTokens, maxTokens, children }: ContextUsage & { children: ReactNode }) {
  return (
    <UsageContext value={{ usedTokens, maxTokens }}>
      <Popover>{children}</Popover>
    </UsageContext>
  );
}

// The percentage shows from sm; on a phone the ring alone says it.
export function ContextTrigger() {
  const used = percentUsed(useContext(UsageContext));
  return (
    <PopoverTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        title={`${used}% of the context window used`}
        className="rounded-full px-2 text-muted-foreground tabular-nums"
      >
        <Ring used={used} />
        <span className="sr-only">Context used:</span> <span className="max-sm:sr-only">{used}%</span>
      </Button>
    </PopoverTrigger>
  );
}

export function ContextContent({ children }: { children: ReactNode }) {
  return (
    <PopoverContent aria-label="Context window" align="end" side="top" className="w-60">
      {children}
    </PopoverContent>
  );
}

export function ContextContentHeader() {
  const usage = useContext(UsageContext);
  const used = percentUsed(usage);
  return (
    <div className="grid gap-2">
      <p className="flex justify-between gap-2 text-xs">
        <span className="font-medium">{used}% of the context window</span>
        <span className="text-muted-foreground tabular-nums">{tokensOfWindow(usage)}</span>
      </p>
      <Progress value={used} aria-label="Context used" />
    </div>
  );
}

export function ContextContentBody({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

function Ring({ used }: { used: number }) {
  const circumference = 2 * Math.PI * 7;
  return (
    <svg aria-hidden viewBox="0 0 18 18" className="size-4 -rotate-90">
      <circle cx="9" cy="9" r="7" fill="none" strokeWidth="2" className="stroke-border" />
      <circle
        cx="9"
        cy="9"
        r="7"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={`${(used / 100) * circumference} ${circumference}`}
        className={used >= nearlyFull ? "stroke-destructive" : "stroke-current"}
      />
    </svg>
  );
}
