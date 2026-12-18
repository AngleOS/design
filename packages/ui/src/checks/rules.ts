import { readFileSync } from "node:fs";
import { join } from "node:path";
import { collectSourceFiles, isAllowed } from "./files.js";
import { ADVISORY_EXTENSIONS, ADVISORY_RULES, type AdvisoryRuleId, findAdvisoryIssues } from "./layout.js";
import type { CheckRuleId, CheckViolation, SourceCheckOptions } from "./types.js";

// Tailwind colour palette utilities (e.g. bg-zinc-950, text-red-500, border-black/10).
export const TAILWIND_PALETTE_PATTERN =
  /\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|shadow|decoration|accent|caret|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)\b/;

// Hex colour literals inside quotes, Tailwind arbitrary values, or CSS declarations (ignores issue refs like `#264`).
export const HEX_COLOUR_PATTERN = /(?:["'`[]|:\s*)#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\b/i;

// Raw CSS colour functions in app/component code.
export const COLOUR_FUNCTION_PATTERN = /\b(?:rgba?|hsla?|oklch|oklab)\(/;

// Raw error expressions inside `toast.error(...)` argument lists.
export const RAW_ERROR_TOAST_PATTERN = /\.message\b|\bString\s*\(|\.toString\s*\(/;

// Arbitrary pixel spacing or font sizes off Tailwind's 4 px / type scales (e.g. `p-[13px]`, `gap-[7px]`, `text-[13px]`).
export const ARBITRARY_SPACING_PX_PATTERN =
  /\b(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-\[\d+(?:\.\d+)?px\]/;
export const ARBITRARY_TEXT_PX_PATTERN = /\btext-\[\d+(?:\.\d+)?px\]/;

// Explicit height/size overrides on Button or Input components that break the shared `--control` grid.
// Anchored with `(?<![-\w])` so `max-h-*` is not misread as `h-*`, while responsive prefixes like `md:h-9` still match.
const CONTROL_SIZE_OVERRIDE_PATTERN =
  /(?<![-\w])(?:(?:min-)?h|size)-(?:(?:[7-9]|1[0-2])\b|\[\d+(?:\.\d+)?(?:px|rem)\])/;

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
 * Replaces JS/TS line and block comments with spaces while preserving line breaks, character offsets, and quoted
 * strings so downstream scanners ignore commented-out code without losing line numbers.
 */
function maskComments(source: string): string {
  const out = source.split("");
  let i = 0;
  const n = source.length;

  const skipQuoted = (quote: string) => {
    i += 1;
    while (i < n) {
      const ch = source[i];
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (quote === "`" && ch === "$" && source[i + 1] === "{") {
        i += 2;
        let depth = 1;
        while (i < n && depth > 0) {
          const c = source[i];
          if (c === '"' || c === "'" || c === "`") {
            skipQuoted(c);
          } else if (c === "/" && source[i + 1] === "/") {
            maskLineComment();
          } else if (c === "/" && source[i + 1] === "*") {
            maskBlockComment();
          } else {
            if (c === "{") depth += 1;
            else if (c === "}") depth -= 1;
            i += 1;
          }
        }
        continue;
      }
      i += 1;
      if (ch === quote || (quote !== "`" && ch === "\n")) return;
    }
  };

  const maskLineComment = () => {
    while (i < n && source[i] !== "\n") {
      out[i] = " ";
      i += 1;
    }
  };

  const maskBlockComment = () => {
    out[i] = " ";
    out[i + 1] = " ";
    i += 2;
    while (i < n) {
      if (source[i] === "*" && source[i + 1] === "/") {
        out[i] = " ";
        out[i + 1] = " ";
        i += 2;
        return;
      }
      if (source[i] !== "\n") out[i] = " ";
      i += 1;
    }
  };

  while (i < n) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      skipQuoted(ch);
    } else if (ch === "/" && source[i + 1] === "/") {
      maskLineComment();
    } else if (ch === "/" && source[i + 1] === "*") {
      maskBlockComment();
    } else {
      i += 1;
    }
  }
  return out.join("");
}

/** Advances past a quoted string literal starting at `start` (returns index immediately after closing quote). */
function skipStringLiteral(source: string, start: number): number {
  const quote = source[start];
  const n = source.length;
  let i = start + 1;
  while (i < n) {
    const ch = source[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (quote === "`" && ch === "$" && source[i + 1] === "{") {
      i = skipBalanced(source, i + 1, "{", "}");
      continue;
    }
    i += 1;
    if (ch === quote) return i;
  }
  return n;
}

/** Advances past a balanced pair (`open` / `close`) starting at `start`, respecting quotes. */
function skipBalanced(source: string, start: number, open: string, close: string): number {
  const n = source.length;
  let depth = 1;
  let i = start + 1;
  while (i < n && depth > 0) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipStringLiteral(source, i);
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) depth -= 1;
    i += 1;
  }
  return i;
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
 * Checks a single source string for `toast.error(...)` calls that pass a raw `error.message`, `String(err)`, or
 * `.toString()` (including across multiple lines and inside options objects or template literals).
 * Network failures reject with browser-internal strings ("Failed to fetch", "Load failed"); use `formatUserError`.
 */
export function findRawErrorToasts(source: string, file: string): CheckViolation[] {
  if (!source.includes("toast.error")) return [];
  const masked = maskComments(source);
  const violations: CheckViolation[] = [];
  const lines = source.split("\n");

  for (const match of masked.matchAll(/\btoast\.error\s*\(/g)) {
    const callStart = match.index ?? 0;
    const openParen = callStart + match[0].length - 1;
    const closeAfter = skipBalanced(masked, openParen, "(", ")");
    const args = masked.slice(openParen + 1, Math.max(openParen + 1, closeAfter - 1));
    if (!RAW_ERROR_TOAST_PATTERN.test(args)) continue;

    const line = lineNumberAt(source, callStart);
    const text = lines[line - 1] ?? "";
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

/** Extracts the JSX `className` attribute value(s) at brace depth 0 within an opening tag's attributes. */
function extractClassNameValues(attrs: string): string[] {
  const values: string[] = [];
  const n = attrs.length;
  let i = 0;
  while (i < n) {
    const ch = attrs[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipStringLiteral(attrs, i);
      continue;
    }
    if (ch === "{") {
      i = skipBalanced(attrs, i, "{", "}");
      continue;
    }
    if (
      attrs.startsWith("className", i) &&
      (i === 0 || !/[\w$-]/.test(attrs[i - 1] ?? "")) &&
      !/[\w$-]/.test(attrs[i + 9] ?? "")
    ) {
      let j = i + 9;
      while (j < n && /\s/.test(attrs[j] ?? "")) j += 1;
      if (attrs[j] === "=") {
        j += 1;
        while (j < n && /\s/.test(attrs[j] ?? "")) j += 1;
        const valChar = attrs[j];
        if (valChar === '"' || valChar === "'") {
          const end = skipStringLiteral(attrs, j);
          values.push(attrs.slice(j + 1, Math.max(j + 1, end - 1)));
          i = end;
          continue;
        }
        if (valChar === "{") {
          const end = skipBalanced(attrs, j, "{", "}");
          values.push(attrs.slice(j + 1, Math.max(j + 1, end - 1)));
          i = end;
          continue;
        }
      }
    }
    i += 1;
  }
  return values;
}

/**
 * Checks a single source string for hard-coded height/size classes on `<Button>` or `<Input>` elements.
 * Controls share the `--control` layout grid (32 px mouse, 44 px touch); choose the `size` variant instead.
 */
export function findControlSizeOverrides(source: string, file: string): CheckViolation[] {
  if (!source.includes("<Button") && !source.includes("<Input")) return [];

  const masked = maskComments(source);
  const violations: CheckViolation[] = [];
  const lines = source.split("\n");
  const n = masked.length;

  for (const match of masked.matchAll(/<(Button|Input)(?=[\s/>])/g)) {
    const tagStart = match.index ?? 0;
    const component = match[1];
    let i = tagStart + match[0].length;
    while (i < n) {
      const ch = masked[i];
      if (ch === '"' || ch === "'" || ch === "`") {
        i = skipStringLiteral(masked, i);
        continue;
      }
      if (ch === "{") {
        i = skipBalanced(masked, i, "{", "}");
        continue;
      }
      if (ch === ">") break;
      i += 1;
    }
    if (i >= n) continue;

    const attrs = masked.slice(tagStart + match[0].length, i);
    for (const classText of extractClassNameValues(attrs)) {
      const override = classText.match(CONTROL_SIZE_OVERRIDE_PATTERN);
      if (!override) continue;
      const line = lineNumberAt(source, tagStart);
      const text = lines[line - 1] ?? "";
      violations.push({
        rule: "control-size-overrides",
        file,
        line,
        message: `Avoid hard-coding "${override[0]}" on <${component}>; take the height from the size variant so rows keep the --control grid.`,
        snippet: text.trim(),
      });
      break;
    }
  }
  return violations;
}

// The viewport an app declares: Next's `export const viewport = {…}` (App Router), or a `<meta name="viewport">`.
const NEXT_VIEWPORT_PATTERN = /\bexport\s+const\s+viewport\b[^=]*=\s*\{/g;
const VIEWPORT_META_PATTERN = /<meta\b[^>]*\bname\s*=\s*\{?\s*["']viewport["'][^>]*>/gi;

/**
 * Checks a single source string's viewport declaration for what the keyboard engine needs on a phone:
 * `viewport-fit=cover` (the safe-area insets are real, so the home-indicator padding is right) and
 * `interactive-widget=resizes-content` (Android Chrome shrinks the page to what its keyboard leaves, as iOS shrinks the
 * visual viewport). A file that declares no viewport has nothing to check.
 */
export function findKeyboardViewport(source: string, file: string): CheckViolation[] {
  if (!/viewport/i.test(source)) return [];
  const masked = maskComments(source);
  const lines = source.split("\n");
  const violations: CheckViolation[] = [];
  const report = (index: number, missing: string[]) => {
    const line = lineNumberAt(source, index);
    violations.push({
      rule: "keyboard-viewport",
      file,
      line,
      message: `The viewport lacks ${missing.join(" and ")}: without them a phone's keyboard covers fixed footers, sheets and the home indicator's inset (README, "Phones and the keyboard").`,
      snippet: (lines[line - 1] ?? "").trim(),
    });
  };

  for (const match of masked.matchAll(NEXT_VIEWPORT_PATTERN)) {
    const start = match.index ?? 0;
    const open = start + match[0].length - 1;
    const body = masked.slice(open, skipBalanced(masked, open, "{", "}"));
    const missing = [
      !/\bviewportFit\s*:\s*["'`]cover["'`]/.test(body) && 'viewportFit: "cover"',
      !/\binteractiveWidget\s*:\s*["'`]resizes-content["'`]/.test(body) && 'interactiveWidget: "resizes-content"',
    ].filter((m): m is string => Boolean(m));
    if (missing.length > 0) report(start, missing);
  }

  for (const match of masked.matchAll(VIEWPORT_META_PATTERN)) {
    const tag = match[0];
    const missing = [
      !/viewport-fit\s*=\s*cover/i.test(tag) && "viewport-fit=cover",
      !/interactive-widget\s*=\s*resizes-content/i.test(tag) && "interactive-widget=resizes-content",
    ].filter((m): m is string => Boolean(m));
    if (missing.length > 0) report(match.index ?? 0, missing);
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

export function checkKeyboardViewport(rootDir: string, options?: SourceCheckOptions): CheckViolation[] {
  return scanDirectory(rootDir, findKeyboardViewport, options);
}

/** Raw elements in markup (`.tsx`, `.jsx`, `.astro`) beyond the document shell, SVG and rendered content; warnings. */
export function checkRawElements(rootDir: string, options?: SourceCheckOptions): CheckViolation[] {
  return scanDirectory(rootDir, (source, file) => findAdvisoryIssues(source, file, ["raw-element"]), {
    extensions: ADVISORY_EXTENSIONS,
    ...options,
  });
}

/** Margin, padding, gap, `space-*` and flex/grid layout classes in markup; warnings. */
export function checkSpacingClasses(rootDir: string, options?: SourceCheckOptions): CheckViolation[] {
  return scanDirectory(rootDir, (source, file) => findAdvisoryIssues(source, file, ["spacing-class"]), {
    extensions: ADVISORY_EXTENSIONS,
    ...options,
  });
}

export type SourceRuleId =
  | Extract<
      CheckRuleId,
      "hard-coded-colours" | "no-raw-error-toasts" | "arbitrary-scale-values" | "control-size-overrides" | "keyboard-viewport"
    >
  | AdvisoryRuleId;

export type RunUiChecksOptions = SourceCheckOptions & {
  /** Rules to skip. By default all source rules run. */
  disable?: readonly SourceRuleId[];
  /** Per-rule allow-lists merged with the top-level `allow`. */
  ruleAllow?: Partial<Record<SourceRuleId, SourceCheckOptions["allow"]>>;
  /** Advisory rules whose findings are errors rather than warnings, so `assertNoViolations` fails on them. */
  failOn?: readonly AdvisoryRuleId[];
};

const SOURCE_RULES: Record<Exclude<SourceRuleId, AdvisoryRuleId>, (source: string, file: string) => CheckViolation[]> = {
  "hard-coded-colours": findHardCodedColours,
  "no-raw-error-toasts": findRawErrorToasts,
  "arbitrary-scale-values": findArbitraryScaleValues,
  "control-size-overrides": findControlSizeOverrides,
  "keyboard-viewport": findKeyboardViewport,
};

export const SOURCE_RULE_IDS: readonly SourceRuleId[] = [
  ...(Object.keys(SOURCE_RULES) as Exclude<SourceRuleId, AdvisoryRuleId>[]),
  ...ADVISORY_RULES,
];

function mergeAllow(options: RunUiChecksOptions, ruleId: SourceRuleId): SourceCheckOptions["allow"] {
  const extraAllow = options.ruleAllow && Object.hasOwn(options.ruleAllow, ruleId) ? options.ruleAllow[ruleId] : undefined;
  return options.allow || extraAllow ? [...(options.allow ?? []), ...(extraAllow ?? [])] : undefined;
}

/**
 * Runs all `@angleos/ui` static UX guideline checks over `rootDir` and returns every violation: errors from the
 * guideline rules, and warnings from the advisory ones (`ADVISORY_RULES`) unless `failOn` names them.
 */
export function runUiChecks(rootDir: string, options: RunUiChecksOptions = {}): CheckViolation[] {
  const unknownDisable = (options.disable ?? []).filter((r) => !(SOURCE_RULE_IDS as readonly string[]).includes(r));
  if (unknownDisable.length > 0) {
    throw new Error(`Unknown check rule in disable: ${unknownDisable.join(", ")} (valid: ${SOURCE_RULE_IDS.join(", ")}).`);
  }
  const unknownFailOn = (options.failOn ?? []).filter((r) => !(ADVISORY_RULES as readonly string[]).includes(r));
  if (unknownFailOn.length > 0) {
    throw new Error(`Not an advisory rule in failOn: ${unknownFailOn.join(", ")} (valid: ${ADVISORY_RULES.join(", ")}).`);
  }
  const unknownRuleAllow = Object.keys(options.ruleAllow ?? {}).filter(
    (r) => !(SOURCE_RULE_IDS as readonly string[]).includes(r),
  );
  if (unknownRuleAllow.length > 0) {
    throw new Error(
      `Unknown check rule in ruleAllow: ${unknownRuleAllow.join(", ")} (valid: ${SOURCE_RULE_IDS.join(", ")}).`,
    );
  }
  const disabled = new Set(options.disable ?? []);
  const { disable: _d, ruleAllow: _r, failOn, ...baseOptions } = options;
  const violations: CheckViolation[] = [];

  for (const [ruleId, finder] of Object.entries(SOURCE_RULES) as [
    Exclude<SourceRuleId, AdvisoryRuleId>,
    (source: string, file: string) => CheckViolation[],
  ][]) {
    if (disabled.has(ruleId)) continue;
    violations.push(...scanDirectory(rootDir, finder, { ...baseOptions, allow: mergeAllow(options, ruleId) }));
  }

  // The advisory rules share one parse per file; each rule's own allow-list then drops its findings.
  const advisory = ADVISORY_RULES.filter((r) => !disabled.has(r));
  if (advisory.length === 0) return violations;
  const errors = new Set(failOn ?? []);
  const files = collectSourceFiles(rootDir, { extensions: ADVISORY_EXTENSIONS, ...baseOptions });
  for (const file of files) {
    const source = readFileSync(join(rootDir, file), "utf8");
    for (const v of findAdvisoryIssues(source, file, advisory)) {
      const rule = v.rule as AdvisoryRuleId;
      const allowList = options.ruleAllow && Object.hasOwn(options.ruleAllow, rule) ? options.ruleAllow[rule] : undefined;
      if (isAllowed(file, allowList)) continue;
      violations.push(errors.has(rule) ? { ...v, severity: "error" } : v);
    }
  }
  return violations;
}
