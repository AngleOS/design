import { readFileSync } from "node:fs";
import { join } from "node:path";
import { collectSourceFiles } from "./files.js";
import type { CheckRuleId, CheckViolation, SourceCheckOptions } from "./types.js";

// Tailwind colour palette utilities (bg-zinc-950, text-red-500, border-black/10, etc.).
export const TAILWIND_PALETTE_PATTERN =
  /\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|shadow|decoration|accent|caret|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)\b/;

// Hex colour literals inside quotes, Tailwind arbitrary values, or CSS declarations (ignores issue refs like `#264`).
export const HEX_COLOUR_PATTERN = /(?:["'`[]|:\s*)#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\b/i;

// Raw CSS colour functions in app/component code.
export const COLOUR_FUNCTION_PATTERN = /\b(?:rgba?|hsla?|oklch|oklab)\(/;

// Raw error messages passed straight to user-facing error toasts (e.g. `toast.error(err.message)` leaks "Failed to fetch").
export const RAW_ERROR_TOAST_PATTERN =
  /toast\.error\(\s*(?:[^;)\n]*?\.message\b|String\([^)]*\)|[^;)\n]*?\.toString\(\))/g;

// Arbitrary pixel spacing or font sizes off Tailwind's 4 px / type scales (e.g. `p-[13px]`, `gap-[7px]`, `text-[13px]`).
export const ARBITRARY_SPACING_PX_PATTERN =
  /\b(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-\[\d+(?:\.\d+)?px\]/;
export const ARBITRARY_TEXT_PX_PATTERN = /\btext-\[\d+(?:\.\d+)?px\]/;

// Explicit height/size overrides on Button or Input components that break the shared `--control` grid.
const CONTROL_TAG_PATTERN = /<(Button|Input)\b([^>]*)>/g;
const CONTROL_SIZE_OVERRIDE_PATTERN =
  /\b(?:(?:min-)?h|size)-(?:(?:[7-9]|1[0-2])\b|\[\d+(?:\.\d+)?(?:px|rem)\])/;

function isCommentLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*");
}

function lineNumberAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/**
 * Checks a single source string for hard-coded Tailwind palette classes, hex colours, or CSS colour functions.
 * Surfaces and text should read semantic theme tokens (`bg-muted`, `text-muted-foreground`, `border-border`, etc.).
 */
export function findHardCodedColours(source: string, file: string): CheckViolation[] {
  const patterns = [TAILWIND_PALETTE_PATTERN, HEX_COLOUR_PATTERN, COLOUR_FUNCTION_PATTERN];
  if (!patterns.some((re) => re.test(source))) return [];

  const violations: CheckViolation[] = [];
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (isCommentLine(line)) continue;
    const matched = TAILWIND_PALETTE_PATTERN.test(line)
      ? "hard-coded Tailwind palette class"
      : HEX_COLOUR_PATTERN.test(line)
        ? "hard-coded hex colour literal"
        : COLOUR_FUNCTION_PATTERN.test(line)
          ? "hard-coded CSS colour function"
          : undefined;
    if (matched) {
      violations.push({
        rule: "hard-coded-colours",
        file,
        line: i + 1,
        message: `Use semantic theme tokens instead of a ${matched}.`,
        snippet: line.trim(),
      });
    }
  }
  return violations;
}

/**
 * Checks a single source string for `toast.error(...)` calls that pass a raw `error.message` or `String(err)`.
 * Network failures reject with browser-internal strings ("Failed to fetch", "Load failed"); use `formatUserError`.
 */
export function findRawErrorToasts(source: string, file: string): CheckViolation[] {
  if (!source.includes("toast.error(")) return [];
  const violations: CheckViolation[] = [];
  const lines = source.split("\n");
  for (const match of source.matchAll(RAW_ERROR_TOAST_PATTERN)) {
    const line = lineNumberAt(source, match.index ?? 0);
    const text = lines[line - 1] ?? "";
    if (isCommentLine(text)) continue;
    violations.push({
      rule: "no-raw-error-toasts",
      file,
      line,
      message: "Never pass a raw error message to toast.error(); map it through formatUserError() or plain copy.",
      snippet: text.trim(),
    });
  }
  return violations;
}

/**
 * Checks a single source string for arbitrary pixel spacing (`p-[13px]`, `gap-[7px]`) or font sizes (`text-[13px]`).
 */
export function findArbitraryScaleValues(source: string, file: string): CheckViolation[] {
  if (!ARBITRARY_SPACING_PX_PATTERN.test(source) && !ARBITRARY_TEXT_PX_PATTERN.test(source)) return [];

  const violations: CheckViolation[] = [];
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (isCommentLine(line)) continue;
    const spacingMatch = line.match(ARBITRARY_SPACING_PX_PATTERN);
    if (spacingMatch) {
      violations.push({
        rule: "arbitrary-scale-values",
        file,
        line: i + 1,
        message: `Use Tailwind's 4 px spacing scale instead of arbitrary pixel value "${spacingMatch[0]}".`,
        snippet: line.trim(),
      });
    }
    const textMatch = line.match(ARBITRARY_TEXT_PX_PATTERN);
    if (textMatch) {
      violations.push({
        rule: "arbitrary-scale-values",
        file,
        line: i + 1,
        message: `Use Tailwind's type scale instead of arbitrary pixel size "${textMatch[0]}".`,
        snippet: line.trim(),
      });
    }
  }
  return violations;
}

/**
 * Checks a single source string for hard-coded height/size classes on `<Button>` or `<Input>` elements.
 * Controls share the `--control` layout grid (32 px mouse, 44 px touch); choose the `size` variant instead.
 */
export function findControlSizeOverrides(source: string, file: string): CheckViolation[] {
  if (!source.includes("<Button") && !source.includes("<Input")) return [];

  const violations: CheckViolation[] = [];
  const lines = source.split("\n");
  for (const match of source.matchAll(CONTROL_TAG_PATTERN)) {
    const component = match[1];
    const attrs = match[2] ?? "";
    const classAttr = attrs.match(/\bclassName\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/);
    if (!classAttr) continue;
    const classText = classAttr[1] ?? classAttr[2] ?? classAttr[3] ?? "";
    const override = classText.match(CONTROL_SIZE_OVERRIDE_PATTERN);
    if (!override) continue;
    const line = lineNumberAt(source, match.index ?? 0);
    const text = lines[line - 1] ?? "";
    if (isCommentLine(text)) continue;
    violations.push({
      rule: "control-size-overrides",
      file,
      line,
      message: `Avoid hard-coding "${override[0]}" on <${component}>; take the height from the size variant so rows keep the --control grid.`,
      snippet: text.trim(),
    });
  }
  return violations;
}

function scanDirectory(
  rootDir: string,
  finder: (source: string, file: string) => CheckViolation[],
  options: SourceCheckOptions = {},
): CheckViolation[] {
  const files = collectSourceFiles(rootDir, options);
  const violations: CheckViolation[] = [];
  for (const file of files) {
    const source = readFileSync(join(rootDir, file), "utf8");
    violations.push(...finder(source, file));
  }
  return violations;
}

export function checkHardCodedColours(rootDir: string, options?: SourceCheckOptions): CheckViolation[] {
  return scanDirectory(rootDir, findHardCodedColours, options);
}

export function checkRawErrorToasts(rootDir: string, options?: SourceCheckOptions): CheckViolation[] {
  return scanDirectory(rootDir, findRawErrorToasts, options);
}

export function checkArbitraryScaleValues(rootDir: string, options?: SourceCheckOptions): CheckViolation[] {
  return scanDirectory(rootDir, findArbitraryScaleValues, options);
}

export function checkControlSizeOverrides(rootDir: string, options?: SourceCheckOptions): CheckViolation[] {
  return scanDirectory(rootDir, findControlSizeOverrides, options);
}

export type SourceRuleId = Extract<
  CheckRuleId,
  "hard-coded-colours" | "no-raw-error-toasts" | "arbitrary-scale-values" | "control-size-overrides"
>;

export type RunUiChecksOptions = SourceCheckOptions & {
  /** Rules to skip. By default all source rules run. */
  disable?: readonly SourceRuleId[];
  /** Per-rule allow-lists merged with the top-level `allow`. */
  ruleAllow?: Partial<Record<SourceRuleId, SourceCheckOptions["allow"]>>;
};

const SOURCE_RULES: Record<SourceRuleId, (source: string, file: string) => CheckViolation[]> = {
  "hard-coded-colours": findHardCodedColours,
  "no-raw-error-toasts": findRawErrorToasts,
  "arbitrary-scale-values": findArbitraryScaleValues,
  "control-size-overrides": findControlSizeOverrides,
};

/**
 * Runs all `@angleos/ui` static UX guideline checks over `rootDir` and returns every violation.
 */
export function runUiChecks(rootDir: string, options: RunUiChecksOptions = {}): CheckViolation[] {
  const disabled = new Set(options.disable ?? []);
  const { disable: _d, ruleAllow, ...baseOptions } = options;
  const violations: CheckViolation[] = [];

  for (const [ruleId, finder] of Object.entries(SOURCE_RULES) as [
    SourceRuleId,
    (source: string, file: string) => CheckViolation[],
  ][]) {
    if (disabled.has(ruleId)) continue;
    const extraAllow = ruleAllow?.[ruleId];
    const mergedAllow =
      baseOptions.allow || extraAllow ? [...(baseOptions.allow ?? []), ...(extraAllow ?? [])] : undefined;
    violations.push(...scanDirectory(rootDir, finder, { ...baseOptions, allow: mergedAllow }));
  }

  return violations;
}
