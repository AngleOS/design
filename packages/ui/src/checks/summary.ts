// A Markdown report of check findings, for a CI job's step summary (`angleos-ui check >> "$GITHUB_STEP_SUMMARY"`).
import type { CheckRuleId, CheckViolation } from "./types.js";

const RULE_HELP: Record<CheckRuleId, string> = {
  "hard-coded-colours": "Tailwind palette classes, hex literals or colour functions instead of theme tokens.",
  "no-raw-error-toasts": "`toast.error()` given a raw error message instead of `formatUserError()`.",
  "arbitrary-scale-values": "Arbitrary pixel spacing or font sizes off the scale.",
  "control-size-overrides": "Hard-coded heights on Button or Input instead of the size variant.",
  "keyboard-viewport":
    "A viewport declared without `viewport-fit=cover` and `interactive-widget=resizes-content`, which a phone's keyboard needs.",
  "theme-tokens": "A theme missing required tokens, or setting the spacing scale.",
  "theme-contrast": "Theme colour pairs below WCAG AA contrast.",
  "raw-element":
    "Raw elements where a component fits: VStack, HStack and Grid for boxes, Text and Heading for copy. The document shell, SVG and rendered content are allowed.",
  "spacing-class": "Margin, padding, gap, `space-*` and flex/grid classes where layout props fit.",
  "eyebrow-label": "An uppercase, tracked label directly over a heading.",
  "idle-animation": "`animate-pulse`, `animate-ping` or `animate-bounce` outside Spinner and Skeleton.",
  "gradient-text": "Text filled with a gradient (`bg-clip-text`).",
  "badge-over-hero": "A Badge or pill as the first thing in a centred Hero.",
  "layout-transition": "`transition-all`, or a transition on width, height, top, left, margin or padding.",
  "credential-field": "A password, username or one-time-code field with no label, or a password field without autocomplete.",
};

export type MarkdownSummaryOptions = {
  /** The report's heading (defaults to "UI checks"). */
  title?: string;
};

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/**
 * Formats findings as Markdown: a table of rules with their severity and counts, then each rule's files, busiest
 * first, with the lines to look at.
 */
export function formatMarkdownSummary(violations: readonly CheckViolation[], options: MarkdownSummaryOptions = {}): string {
  const out = [`## ${options.title ?? "UI checks"}`, ""];
  if (violations.length === 0) return [...out, "No findings.", ""].join("\n");

  const byRule = new Map<CheckRuleId, CheckViolation[]>();
  for (const v of violations) byRule.set(v.rule, byRule.get(v.rule) ?? []).get(v.rule)?.push(v);
  const errors = violations.filter((v) => v.severity !== "warning").length;
  const files = new Set(violations.map((v) => v.file)).size;
  out.push(
    `**${count(errors, "error")}, ${count(violations.length - errors, "warning")}** in ${count(files, "file")}. Warnings come from advisory rules and don't fail the run.`,
    "",
    "| Rule | Severity | Findings | Files |",
    "|---|---|---:|---:|",
  );
  const rules = [...byRule.entries()].sort((a, b) => b[1].length - a[1].length);
  for (const [rule, list] of rules) {
    const severity = list.some((v) => v.severity !== "warning") ? "error" : "warning";
    out.push(`| \`${rule}\` | ${severity} | ${list.length.toLocaleString("en-US")} | ${new Set(list.map((v) => v.file)).size} |`);
  }

  for (const [rule, list] of rules) {
    const perFile = new Map<string, CheckViolation[]>();
    for (const v of list) perFile.set(v.file, perFile.get(v.file) ?? []).get(v.file)?.push(v);
    out.push(
      "",
      `<details><summary><code>${rule}</code>: ${count(list.length, "finding")} in ${count(perFile.size, "file")}</summary>`,
      "",
      RULE_HELP[rule],
      "",
      "| File | Findings | Lines |",
      "|---|---:|---|",
    );
    const sorted = [...perFile.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    for (const [file, found] of sorted) {
      const lines = found.flatMap((v) => (v.line !== undefined ? [v.line] : []));
      out.push(`| \`${file}\` | ${found.length} | ${lines.join(", ")} |`);
    }
    out.push("", "</details>");
  }
  return [...out, ""].join("\n");
}
