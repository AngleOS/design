import { createContext, type ReactNode, useContext } from "react";
import type { HeadingLevel, HeadingOwnProps } from "../layout-props.js";
import { Text, type TextProps } from "./text.js";

// A heading's level comes from where it sits, as on the web (src/components/heading.tsx). React Native has one heading
// role and no levels, so the level sets the default size alone: `title` at 1, `headline` below.

const HeadingLevelContext = createContext<HeadingLevel | undefined>(undefined);

/** The level a Heading here renders at: the nearest provider's, or 2 outside any. */
export function useHeadingLevel(): HeadingLevel {
  return useContext(HeadingLevelContext) ?? 2;
}

/**
 * Sets the level of the headings inside it: `level` when given (a page's own is 1), otherwise one below the
 * enclosing provider's (1 when there's none), down to 6.
 */
export function HeadingLevelProvider({ level, children }: { level?: HeadingLevel; children?: ReactNode }) {
  const parent = useContext(HeadingLevelContext) ?? 1;
  const value = level ?? (Math.min(parent + 1, 6) as HeadingLevel);
  return <HeadingLevelContext value={value}>{children}</HeadingLevelContext>;
}

export type HeadingProps = HeadingOwnProps & Omit<TextProps, keyof HeadingOwnProps>;

/** A heading, sized by `variant`: `title` at level 1, `headline` below, unless set. */
export function Heading({ level, variant, ...props }: HeadingProps) {
  const contextLevel = useHeadingLevel();
  const resolved = level ?? contextLevel;
  return <Text role="heading" variant={variant ?? (resolved === 1 ? "title" : "headline")} {...props} />;
}
