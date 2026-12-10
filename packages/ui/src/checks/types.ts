export type CheckRuleId =
  | "hard-coded-colours"
  | "no-raw-error-toasts"
  | "arbitrary-scale-values"
  | "control-size-overrides"
  | "keyboard-viewport"
  | "theme-tokens"
  | "theme-contrast"
  | "raw-element"
  | "spacing-class"
  | "eyebrow-label"
  | "idle-animation"
  | "gradient-text"
  | "badge-over-hero"
  | "layout-transition"
  | "credential-field";

export type CheckViolation = {
  rule: CheckRuleId;
  /** `warning` for an advisory rule the run doesn't fail on; an error otherwise (absent). */
  severity?: "error" | "warning";
  file: string;
  line?: number;
  message: string;
  snippet?: string;
};

export type PathMatcher = string | RegExp | ((relativePath: string) => boolean);

export type SourceCheckOptions = {
  /**
   * Relative path prefixes, regexes, or predicates exempted from this check (POSIX separators, e.g. `"components/brand/"`).
   */
  allow?: readonly PathMatcher[];
  /** File extensions to scan (defaults to `[".ts", ".tsx"]`; `[".tsx", ".jsx", ".astro"]` for the advisory rules). */
  extensions?: readonly string[];
  /** Include `*.test.*` and `*.spec.*` files (defaults to `false`). */
  includeTests?: boolean;
  /** Include `*.stories.*` files (defaults to `false`). */
  includeStories?: boolean;
  /** Directory names to skip while walking (defaults to common build/dependency directories). */
  ignoreDirs?: readonly string[];
};

export function formatViolations(violations: readonly CheckViolation[]): string {
  return violations
    .map((v) => {
      const location = v.line !== undefined ? `${v.file}:${v.line}` : v.file;
      const snippet = v.snippet ? `\n    ${v.snippet}` : "";
      return `[${v.rule}${v.severity === "warning" ? " warning" : ""}] ${location}: ${v.message}${snippet}`;
    })
    .join("\n");
}

/** Throws on any violation that isn't a warning (an advisory rule outside `failOn`), listing them. */
export function assertNoViolations(
  violations: readonly CheckViolation[],
  heading = "UI guideline violations found",
): void {
  const errors = violations.filter((v) => v.severity !== "warning");
  if (errors.length === 0) return;
  throw new Error(`${heading} (${errors.length}):\n${formatViolations(errors)}`);
}
