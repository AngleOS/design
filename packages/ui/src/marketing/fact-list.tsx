import type * as React from "react";
import { cn } from "../lib/utils.js";

export interface Fact {
  id?: string;
  /** What the value is (e.g. "UEI", "Primary NAICS"). */
  term: React.ReactNode;
  value: React.ReactNode;
  /** Optional quiet line under the value (e.g. what a code means). */
  note?: React.ReactNode;
  /** Set the value in the mono font, for codes and identifiers. */
  mono?: boolean;
}

export interface FactListProps extends React.ComponentProps<"dl"> {
  items: readonly Fact[];
  /** Column count on wider viewports. */
  columns?: 1 | 2 | 3 | 4;
}

const gridCols = {
  1: "",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
} as const;

/** Labelled facts as a description list: identifiers, codes, terms, specs. */
export function FactList({ items, columns = 2, className, ...props }: FactListProps) {
  return (
    <dl data-slot="fact-list" className={cn("grid gap-x-8 gap-y-6", gridCols[columns], className)} {...props}>
      {items.map((item, index) => (
        <div
          key={item.id ?? (typeof item.term === "string" ? item.term : String(index))}
          data-slot="fact"
          className="flex flex-col gap-1 border-t border-border pt-4"
        >
          <dt className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{item.term}</dt>
          <dd className={cn("text-foreground", item.mono && "font-mono")}>{item.value}</dd>
          {item.note && <dd className="text-sm text-muted-foreground">{item.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
