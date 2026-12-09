"use client";

import * as React from "react";
import { cn } from "../lib/utils.js";
import { type TextTone, type TextVariant, textVariants } from "./text.js";

// A heading's level comes from where it sits, so moving a section doesn't break the outline: a Page provides level 1,
// each Section the level below its parent's. Context needs a client module, so this is the layout layer's one client
// leaf (design#75); a server page renders it and passes its server children through unchanged.

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

const HeadingLevelContext = React.createContext<HeadingLevel | undefined>(undefined);

/** The level a Heading here renders at: the nearest provider's, or 2 outside any. */
export function useHeadingLevel(): HeadingLevel {
  return React.useContext(HeadingLevelContext) ?? 2;
}

/**
 * Sets the level of the headings inside it: `level` when given (a page's own is 1), otherwise one below the
 * enclosing provider's (1 when there's none), down to 6.
 */
export function HeadingLevelProvider({ level, children }: { level?: HeadingLevel; children?: React.ReactNode }) {
  const parent = React.useContext(HeadingLevelContext) ?? 1;
  const value = level ?? (Math.min(parent + 1, 6) as HeadingLevel);
  return <HeadingLevelContext.Provider value={value}>{children}</HeadingLevelContext.Provider>;
}

const tags = { 1: "h1", 2: "h2", 3: "h3", 4: "h4", 5: "h5", 6: "h6" } as const;

export type HeadingProps = Omit<React.ComponentProps<"h2">, "color"> & {
  /** The level, over the one its place gives it. An escape hatch: let the page and its sections set it. */
  level?: HeadingLevel;
  /** The size, separate from the level: `title` for an h1, `headline` for the rest, unless set. */
  variant?: TextVariant;
  tone?: TextTone;
  truncate?: boolean;
};

/** A heading at the level its place in the page gives it (`h2` outside any), sized by `variant`. */
export function Heading({ level, variant, tone, truncate, className, ...props }: HeadingProps) {
  const contextLevel = useHeadingLevel();
  const resolved = level ?? contextLevel;
  const Tag = tags[resolved];
  return (
    <Tag
      data-slot="heading"
      className={cn(
        textVariants({ variant: variant ?? (resolved === 1 ? "title" : "headline"), tone, truncate }),
        className,
      )}
      {...props}
    />
  );
}
