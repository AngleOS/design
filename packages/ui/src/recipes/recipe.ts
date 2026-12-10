import { cva } from "class-variance-authority";

type Config<T> = NonNullable<Parameters<typeof cva<T>>[1]>;

/** cva, keeping its classes readable: `base` and `variants` let a test walk every variant of every recipe
 * (@angleos/ui/email's guardrail, tests/email.test.mjs). */
export function recipe<T>(base: string, config?: Config<T>) {
  const variants = (config as { variants?: Record<string, Record<string, string>> } | undefined)?.variants ?? {};
  return Object.assign(cva<T>(base, config), { base, variants });
}

export type Recipe = ReturnType<typeof recipe>;
