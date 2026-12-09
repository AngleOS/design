// The system spacing scale (design#75): every gap and padding the layout components set is one of these steps, as a
// custom property in styles.css (`--space-md`). A theme never sets them.
export const space = {
  none: "0px",
  "2xs": "0.25rem",
  xs: "0.5rem",
  sm: "0.75rem",
  md: "1rem",
  lg: "1.5rem",
  xl: "2rem",
  "2xl": "3rem",
  "3xl": "4rem",
} as const;

/** A step of the spacing scale: `none` 0 · `2xs` 4 px · `xs` 8 · `sm` 12 · `md` 16 · `lg` 24 · `xl` 32 · `2xl` 48 · `3xl` 64. */
export type Space = keyof typeof space;

/** Tailwind's breakpoints, mobile first: `base` applies from 0, `md` from 48rem, and so on up. */
export const breakpoints = ["base", "sm", "md", "lg", "xl"] as const;
export type Breakpoint = (typeof breakpoints)[number];

/** One value, or one per breakpoint from `base` up: `gap="md"` or `gap={{ base: "sm", md: "lg" }}`. */
export type Responsive<T> = T | Partial<Record<Breakpoint, T>>;

/** The classes for a responsive value, each looked up in a map of literal class names so Tailwind sees all of them. */
export function responsive<T extends string | number>(
  value: Responsive<T> | undefined,
  classes: Record<Breakpoint, Record<T, string>>,
): string[] {
  if (value === undefined) return [];
  if (typeof value !== "object") return [classes.base[value]];
  return breakpoints.flatMap((b) => {
    const v = value[b];
    return v === undefined ? [] : [classes[b][v]];
  });
}
