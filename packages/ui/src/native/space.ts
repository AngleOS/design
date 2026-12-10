import { useWindowDimensions, type ViewStyle } from "react-native";
import type { BoxProps } from "../layout-props.js";
import { type Breakpoint, breakpoints, type Responsive, type Space, space as spaceRem } from "../lib/space.js";

/** The spacing scale in points, 16 to the web's rem: `none` 0 · `2xs` 4 · `xs` 8 · `sm` 12 · `md` 16 · `lg` 24 · `xl` 32 · `2xl` 48 · `3xl` 64. */
export const space = Object.fromEntries(
  Object.entries(spaceRem).map(([step, rem]) => [step, Number.parseFloat(rem) * 16]),
) as Record<Space, number>;

/** Where each breakpoint starts, in points: Tailwind's, which the web build's `sm:` and `md:` use. */
export const breakpointWidths: Record<Breakpoint, number> = { base: 0, sm: 640, md: 768, lg: 1024, xl: 1280 };

/** A responsive value at a window width: the value of the widest breakpoint that has one and has begun. */
export function atWidth<T>(value: Responsive<T> | undefined, width: number): T | undefined {
  if (value === undefined || typeof value !== "object" || value === null) return value as T | undefined;
  let found: T | undefined;
  for (const b of breakpoints) {
    const v = (value as Partial<Record<Breakpoint, T>>)[b];
    if (v !== undefined && width >= breakpointWidths[b]) found = v;
  }
  return found;
}

/** Resolves responsive values at the window's width, again whenever it changes (a rotation, a split screen). */
export function useResponsive(): <T>(value: Responsive<T> | undefined) => T | undefined {
  const { width } = useWindowDimensions();
  return (value) => atWidth(value, width);
}

/** The style for BoxProps: the spacing in points, and `grow`. */
export function boxStyle(
  { gap, padding, paddingX, paddingY, grow }: BoxProps,
  at: ReturnType<typeof useResponsive>,
): ViewStyle {
  const style: { -readonly [K in keyof ViewStyle]: ViewStyle[K] } = {};
  const set = (key: "gap" | "padding" | "paddingHorizontal" | "paddingVertical", value: Responsive<Space> | undefined) => {
    const step = at(value);
    if (step !== undefined) style[key] = space[step];
  };
  set("gap", gap);
  set("padding", padding);
  set("paddingHorizontal", paddingX);
  set("paddingVertical", paddingY);
  if (grow) Object.assign(style, { flexGrow: 1, flexShrink: 1, minWidth: 0 });
  return style;
}
