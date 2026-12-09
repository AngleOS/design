// Every class the layout components set, written out in full: Tailwind finds a class only as a literal string in the
// built package (styles.css, `@source "./dist"`), never one assembled at runtime. tests/layout.test.mjs renders every
// value and checks Tailwind sees and builds each class.
import { type Breakpoint, type Responsive, responsive, type Space } from "./space.js";

export type Direction = "row" | "column";
export type Columns = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export const gapClasses: Record<Breakpoint, Record<Space, string>> = {
  base: { none: "gap-(--space-none)", "2xs": "gap-(--space-2xs)", xs: "gap-(--space-xs)", sm: "gap-(--space-sm)", md: "gap-(--space-md)", lg: "gap-(--space-lg)", xl: "gap-(--space-xl)", "2xl": "gap-(--space-2xl)", "3xl": "gap-(--space-3xl)" },
  sm: { none: "sm:gap-(--space-none)", "2xs": "sm:gap-(--space-2xs)", xs: "sm:gap-(--space-xs)", sm: "sm:gap-(--space-sm)", md: "sm:gap-(--space-md)", lg: "sm:gap-(--space-lg)", xl: "sm:gap-(--space-xl)", "2xl": "sm:gap-(--space-2xl)", "3xl": "sm:gap-(--space-3xl)" },
  md: { none: "md:gap-(--space-none)", "2xs": "md:gap-(--space-2xs)", xs: "md:gap-(--space-xs)", sm: "md:gap-(--space-sm)", md: "md:gap-(--space-md)", lg: "md:gap-(--space-lg)", xl: "md:gap-(--space-xl)", "2xl": "md:gap-(--space-2xl)", "3xl": "md:gap-(--space-3xl)" },
  lg: { none: "lg:gap-(--space-none)", "2xs": "lg:gap-(--space-2xs)", xs: "lg:gap-(--space-xs)", sm: "lg:gap-(--space-sm)", md: "lg:gap-(--space-md)", lg: "lg:gap-(--space-lg)", xl: "lg:gap-(--space-xl)", "2xl": "lg:gap-(--space-2xl)", "3xl": "lg:gap-(--space-3xl)" },
  xl: { none: "xl:gap-(--space-none)", "2xs": "xl:gap-(--space-2xs)", xs: "xl:gap-(--space-xs)", sm: "xl:gap-(--space-sm)", md: "xl:gap-(--space-md)", lg: "xl:gap-(--space-lg)", xl: "xl:gap-(--space-xl)", "2xl": "xl:gap-(--space-2xl)", "3xl": "xl:gap-(--space-3xl)" },
};
export const paddingClasses: Record<Breakpoint, Record<Space, string>> = {
  base: { none: "p-(--space-none)", "2xs": "p-(--space-2xs)", xs: "p-(--space-xs)", sm: "p-(--space-sm)", md: "p-(--space-md)", lg: "p-(--space-lg)", xl: "p-(--space-xl)", "2xl": "p-(--space-2xl)", "3xl": "p-(--space-3xl)" },
  sm: { none: "sm:p-(--space-none)", "2xs": "sm:p-(--space-2xs)", xs: "sm:p-(--space-xs)", sm: "sm:p-(--space-sm)", md: "sm:p-(--space-md)", lg: "sm:p-(--space-lg)", xl: "sm:p-(--space-xl)", "2xl": "sm:p-(--space-2xl)", "3xl": "sm:p-(--space-3xl)" },
  md: { none: "md:p-(--space-none)", "2xs": "md:p-(--space-2xs)", xs: "md:p-(--space-xs)", sm: "md:p-(--space-sm)", md: "md:p-(--space-md)", lg: "md:p-(--space-lg)", xl: "md:p-(--space-xl)", "2xl": "md:p-(--space-2xl)", "3xl": "md:p-(--space-3xl)" },
  lg: { none: "lg:p-(--space-none)", "2xs": "lg:p-(--space-2xs)", xs: "lg:p-(--space-xs)", sm: "lg:p-(--space-sm)", md: "lg:p-(--space-md)", lg: "lg:p-(--space-lg)", xl: "lg:p-(--space-xl)", "2xl": "lg:p-(--space-2xl)", "3xl": "lg:p-(--space-3xl)" },
  xl: { none: "xl:p-(--space-none)", "2xs": "xl:p-(--space-2xs)", xs: "xl:p-(--space-xs)", sm: "xl:p-(--space-sm)", md: "xl:p-(--space-md)", lg: "xl:p-(--space-lg)", xl: "xl:p-(--space-xl)", "2xl": "xl:p-(--space-2xl)", "3xl": "xl:p-(--space-3xl)" },
};
export const paddingXClasses: Record<Breakpoint, Record<Space, string>> = {
  base: { none: "px-(--space-none)", "2xs": "px-(--space-2xs)", xs: "px-(--space-xs)", sm: "px-(--space-sm)", md: "px-(--space-md)", lg: "px-(--space-lg)", xl: "px-(--space-xl)", "2xl": "px-(--space-2xl)", "3xl": "px-(--space-3xl)" },
  sm: { none: "sm:px-(--space-none)", "2xs": "sm:px-(--space-2xs)", xs: "sm:px-(--space-xs)", sm: "sm:px-(--space-sm)", md: "sm:px-(--space-md)", lg: "sm:px-(--space-lg)", xl: "sm:px-(--space-xl)", "2xl": "sm:px-(--space-2xl)", "3xl": "sm:px-(--space-3xl)" },
  md: { none: "md:px-(--space-none)", "2xs": "md:px-(--space-2xs)", xs: "md:px-(--space-xs)", sm: "md:px-(--space-sm)", md: "md:px-(--space-md)", lg: "md:px-(--space-lg)", xl: "md:px-(--space-xl)", "2xl": "md:px-(--space-2xl)", "3xl": "md:px-(--space-3xl)" },
  lg: { none: "lg:px-(--space-none)", "2xs": "lg:px-(--space-2xs)", xs: "lg:px-(--space-xs)", sm: "lg:px-(--space-sm)", md: "lg:px-(--space-md)", lg: "lg:px-(--space-lg)", xl: "lg:px-(--space-xl)", "2xl": "lg:px-(--space-2xl)", "3xl": "lg:px-(--space-3xl)" },
  xl: { none: "xl:px-(--space-none)", "2xs": "xl:px-(--space-2xs)", xs: "xl:px-(--space-xs)", sm: "xl:px-(--space-sm)", md: "xl:px-(--space-md)", lg: "xl:px-(--space-lg)", xl: "xl:px-(--space-xl)", "2xl": "xl:px-(--space-2xl)", "3xl": "xl:px-(--space-3xl)" },
};
export const paddingYClasses: Record<Breakpoint, Record<Space, string>> = {
  base: { none: "py-(--space-none)", "2xs": "py-(--space-2xs)", xs: "py-(--space-xs)", sm: "py-(--space-sm)", md: "py-(--space-md)", lg: "py-(--space-lg)", xl: "py-(--space-xl)", "2xl": "py-(--space-2xl)", "3xl": "py-(--space-3xl)" },
  sm: { none: "sm:py-(--space-none)", "2xs": "sm:py-(--space-2xs)", xs: "sm:py-(--space-xs)", sm: "sm:py-(--space-sm)", md: "sm:py-(--space-md)", lg: "sm:py-(--space-lg)", xl: "sm:py-(--space-xl)", "2xl": "sm:py-(--space-2xl)", "3xl": "sm:py-(--space-3xl)" },
  md: { none: "md:py-(--space-none)", "2xs": "md:py-(--space-2xs)", xs: "md:py-(--space-xs)", sm: "md:py-(--space-sm)", md: "md:py-(--space-md)", lg: "md:py-(--space-lg)", xl: "md:py-(--space-xl)", "2xl": "md:py-(--space-2xl)", "3xl": "md:py-(--space-3xl)" },
  lg: { none: "lg:py-(--space-none)", "2xs": "lg:py-(--space-2xs)", xs: "lg:py-(--space-xs)", sm: "lg:py-(--space-sm)", md: "lg:py-(--space-md)", lg: "lg:py-(--space-lg)", xl: "lg:py-(--space-xl)", "2xl": "lg:py-(--space-2xl)", "3xl": "lg:py-(--space-3xl)" },
  xl: { none: "xl:py-(--space-none)", "2xs": "xl:py-(--space-2xs)", xs: "xl:py-(--space-xs)", sm: "xl:py-(--space-sm)", md: "xl:py-(--space-md)", lg: "xl:py-(--space-lg)", xl: "xl:py-(--space-xl)", "2xl": "xl:py-(--space-2xl)", "3xl": "xl:py-(--space-3xl)" },
};
export const directionClasses: Record<Breakpoint, Record<Direction, string>> = {
  base: { row: "flex-row", column: "flex-col" },
  sm: { row: "sm:flex-row", column: "sm:flex-col" },
  md: { row: "md:flex-row", column: "md:flex-col" },
  lg: { row: "lg:flex-row", column: "lg:flex-col" },
  xl: { row: "xl:flex-row", column: "xl:flex-col" },
};
export const columnsClasses: Record<Breakpoint, Record<Columns, string>> = {
  base: { "1": "grid-cols-1", "2": "grid-cols-2", "3": "grid-cols-3", "4": "grid-cols-4", "5": "grid-cols-5", "6": "grid-cols-6", "7": "grid-cols-7", "8": "grid-cols-8", "9": "grid-cols-9", "10": "grid-cols-10", "11": "grid-cols-11", "12": "grid-cols-12" },
  sm: { "1": "sm:grid-cols-1", "2": "sm:grid-cols-2", "3": "sm:grid-cols-3", "4": "sm:grid-cols-4", "5": "sm:grid-cols-5", "6": "sm:grid-cols-6", "7": "sm:grid-cols-7", "8": "sm:grid-cols-8", "9": "sm:grid-cols-9", "10": "sm:grid-cols-10", "11": "sm:grid-cols-11", "12": "sm:grid-cols-12" },
  md: { "1": "md:grid-cols-1", "2": "md:grid-cols-2", "3": "md:grid-cols-3", "4": "md:grid-cols-4", "5": "md:grid-cols-5", "6": "md:grid-cols-6", "7": "md:grid-cols-7", "8": "md:grid-cols-8", "9": "md:grid-cols-9", "10": "md:grid-cols-10", "11": "md:grid-cols-11", "12": "md:grid-cols-12" },
  lg: { "1": "lg:grid-cols-1", "2": "lg:grid-cols-2", "3": "lg:grid-cols-3", "4": "lg:grid-cols-4", "5": "lg:grid-cols-5", "6": "lg:grid-cols-6", "7": "lg:grid-cols-7", "8": "lg:grid-cols-8", "9": "lg:grid-cols-9", "10": "lg:grid-cols-10", "11": "lg:grid-cols-11", "12": "lg:grid-cols-12" },
  xl: { "1": "xl:grid-cols-1", "2": "xl:grid-cols-2", "3": "xl:grid-cols-3", "4": "xl:grid-cols-4", "5": "xl:grid-cols-5", "6": "xl:grid-cols-6", "7": "xl:grid-cols-7", "8": "xl:grid-cols-8", "9": "xl:grid-cols-9", "10": "xl:grid-cols-10", "11": "xl:grid-cols-11", "12": "xl:grid-cols-12" },
};


export type Align = "start" | "center" | "end" | "stretch" | "baseline";
export const alignClasses: Record<Align, string> = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  stretch: "items-stretch",
  baseline: "items-baseline",
};

export type Justify = "start" | "center" | "end" | "between" | "around" | "evenly";
export const justifyClasses: Record<Justify, string> = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
  between: "justify-between",
  around: "justify-around",
  evenly: "justify-evenly",
};

export type JustifyItems = "start" | "center" | "end" | "stretch";
export const justifyItemsClasses: Record<JustifyItems, string> = {
  start: "justify-items-start",
  center: "justify-items-center",
  end: "justify-items-end",
  stretch: "justify-items-stretch",
};

/** The elements a layout component may render as: a box, or the landmark, list or form it stands for. */
export type LayoutElement =
  | "div"
  | "section"
  | "article"
  | "aside"
  | "header"
  | "footer"
  | "main"
  | "nav"
  | "ul"
  | "ol"
  | "li"
  | "dl"
  | "form"
  | "fieldset"
  | "figure";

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

export function boxClasses({ gap, padding, paddingX, paddingY, grow }: BoxProps): string[] {
  return [
    ...responsive(gap, gapClasses),
    ...responsive(padding, paddingClasses),
    ...responsive(paddingX, paddingXClasses),
    ...responsive(paddingY, paddingYClasses),
    grow ? "min-w-0 grow" : "",
  ];
}
