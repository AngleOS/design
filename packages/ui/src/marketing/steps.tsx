import type * as React from "react";
import { cn } from "../lib/utils.js";

export interface StepItem {
  /** What the step is, in a few words. */
  title: React.ReactNode;
  /** One line on what happens in it. */
  description?: React.ReactNode;
}

export interface StepsProps extends Omit<React.ComponentProps<"ol">, "children"> {
  /** The steps in order: two to four read best. */
  items: readonly StepItem[];
}

// A short procedure, in order: a rail down the left with a numbered marker per step on a phone, and a row of equal
// columns joined by a line from md. The list is an <ol>, so a screen reader hears "1 of 3"; the drawn numbers repeat
// that and are hidden from it. role="list" keeps the list's semantics in Safari, which drops them with list-style.
export function Steps({ items, className, ...props }: StepsProps) {
  return (
    <ol
      role="list"
      data-slot="steps"
      className={cn("grid list-none gap-6 md:auto-cols-fr md:grid-flow-col md:gap-8", className)}
      {...props}
    >
      {items.map((item, i) => (
        <li key={i} data-slot="step" className="relative flex gap-4 md:flex-col md:gap-3">
          <span
            aria-hidden="true"
            data-slot="step-marker"
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-sm font-medium text-foreground tabular-nums"
          >
            {i + 1}
          </span>
          {i < items.length - 1 && (
            // From below this marker to the next: down the rail on a phone, across to the next column from md.
            <span
              aria-hidden="true"
              data-slot="step-line"
              className="absolute top-10 -bottom-4 left-4 w-px bg-border md:top-4 md:-right-6 md:bottom-auto md:left-10 md:h-px md:w-auto"
            />
          )}
          <div className="flex min-w-0 flex-col gap-1 pt-1 md:pt-0">
            <p data-slot="step-title" className="font-medium text-foreground">
              {item.title}
            </p>
            {item.description && (
              <p data-slot="step-description" className="text-sm text-muted-foreground">
                {item.description}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
