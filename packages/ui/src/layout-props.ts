// The layout layer's own props, shared by its two builds (design#78): the web components (src/components, DOM and
// Tailwind) and the React Native ones (src/native, View and Text). Each build adds only its host's props (a div's, a
// View's) to these, so a page reads the same on both. tests/native.typecheck.tsx fails when a build's props drift from
// these.
import type { ReactNode, Ref } from "react";
import type { Responsive, Space } from "./lib/space.js";

export type Direction = "row" | "column";
export type Columns = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type Align = "start" | "center" | "end" | "stretch" | "baseline";
export type Justify = "start" | "center" | "end" | "between" | "around" | "evenly";
export type JustifyItems = "start" | "center" | "end" | "stretch";

/** The props every layout component takes: spacing from the scale, and whether it grows to fill its row or column. */
export interface BoxProps {
  /** Space between children. */
  gap?: Responsive<Space>;
  /** Space inside every edge. */
  padding?: Responsive<Space>;
  /** Space inside the left and right edges, over `padding`. */
  paddingX?: Responsive<Space>;
  /** Space inside the top and bottom edges, over `padding`. */
  paddingY?: Responsive<Space>;
  /** Fill the space left in the parent stack (and let its content shrink, so text can truncate). */
  grow?: boolean;
}

export interface FlexProps extends BoxProps {
  /** Where children sit across the stack: `items-*`. */
  align?: Align;
  /** How children share the space along the stack: `justify-*`. */
  justify?: Justify;
}

export interface StackOwnProps extends FlexProps {
  /** `column` (the default) or `row`, or one per breakpoint: `{ base: "column", md: "row" }`. */
  direction?: Responsive<Direction>;
}

export interface GridOwnProps extends BoxProps {
  /** How many equal columns, or one count per breakpoint: `{ base: 1, md: 3 }`. */
  columns?: Responsive<Columns>;
  /** Where each child sits in its cell, top to bottom: `items-*`. */
  align?: "start" | "center" | "end" | "stretch";
  /** Where each child sits in its cell, side to side: `justify-items-*`. */
  justify?: JustifyItems;
}

/**
 * The type scale for app copy: a page's h1 (title), a card's or section's heading (headline), body copy and controls
 * (body), a row's name (callout), help and meta text (footnote), a group's label (caption).
 */
export type TextVariant = "title" | "headline" | "body" | "callout" | "footnote" | "caption";
export type TextTone = "default" | "muted" | "danger" | "success";

export interface TextOwnProps {
  /** The size and weight: `body` unless set. */
  variant?: TextVariant;
  /** The colour: `default` keeps the colour around it; `muted` for secondary text, `danger` for an error, `success` for a
   * done state. */
  tone?: TextTone;
  /** One line, cut with an ellipsis when it runs out of room. */
  truncate?: boolean;
}

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface HeadingOwnProps extends TextOwnProps {
  /** The level, over the one its place gives it. An escape hatch: let the page and its sections set it. */
  level?: HeadingLevel;
}

/**
 * The page widths, in place of a width picked by hand per page: slim for a sign-in card or one form on its own, narrow
 * for lists and forms, reading for detail pages and chat, wide for galleries and studios, full for an area with its own
 * nav (SectionFrame).
 */
export type PageWidth = "slim" | "narrow" | "reading" | "wide" | "full";

/** Each page width's most, in px: Tailwind's `max-w-sm` · `2xl` · `3xl` · `5xl` · `6xl`, which the web Page sets. */
export const pageMaxWidths: Record<PageWidth, number> = { slim: 384, narrow: 672, reading: 768, wide: 1024, full: 1152 };

/**
 * column: a page in an app's frame, whose PageColumn gives it the gutters and whose SidebarInset is the main landmark.
 * center: a page of its own with one thing in the middle of the screen, as a sign-in card, a welcome step or a status
 * screen. document: a page of its own read top to bottom, as a legal page or a shared chat. The last two are the main
 * landmark, as tall as the screen at least, and keep their content clear of the notch, the rounded corners and the
 * home indicator.
 */
export type PageLayout = "column" | "center" | "document";

export interface PageOwnProps {
  width?: PageWidth;
  layout?: PageLayout;
}

export interface SectionCardOwnProps<Heading = unknown> {
  /** Lets a link go to the section. */
  id?: string;
  title?: string;
  description?: ReactNode;
  /** Attaches to the section's heading so a page can focus it; on web, adds `tabIndex={-1}` so it isn't a tab stop. */
  headingRef?: Ref<Heading>;
  children: ReactNode;
}

/**
 * The next step from an empty state: a page to go to, or something to do on this one (run it now, show the whole
 * list). One without it says why there is none.
 */
export type EmptyAction = { label: string } & ({ href: string } | { onClick: () => void; disabled?: boolean });

export interface EmptyStateProps {
  title: string;
  /** The title is by the clock, as a greeting by the time of day. */
  byClock?: boolean;
  /** 2 inside a page that has its own h1. */
  level?: 1 | 2;
  /** Show the ShellProvider's mark above the title, where nothing else on the page names the product. */
  mark?: boolean;
  action?: EmptyAction;
  children: ReactNode;
}
