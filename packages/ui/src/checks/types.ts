export type CheckRuleId =
  | "hard-coded-colours"
  | "no-raw-error-toasts"
  | "arbitrary-scale-values"
  | "control-size-overrides"
  | "theme-tokens"
  | "theme-contrast";

export type CheckViolation = {
  rule: CheckRuleId;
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
  /** File extensions to scan (defaults to `[".ts", ".tsx"]`). */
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
      return `[${v.rule}] ${location}: ${v.message}${snippet}`;
    })
    .join("\n");
}

export function assertNoViolations(
  violations: readonly CheckViolation[],
  heading = "UI guideline violations found",
): void {
  if (violations.length === 0) return;
  throw new Error(`${heading} (${violations.length}):\n${formatViolations(violations)}`);
}
