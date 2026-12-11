// Which of a recipe's classes an email leaves out, and why. The web components and email share one set of recipes
// (src/recipes); a class here is one email can't carry or has no use for, whatever component it's in. Every other
// class must resolve to literal inline styles: tests/email.test.mjs walks every variant of every recipe and fails on
// a class that's neither.

/** Variants whose state an email never has, or can't show: a class under any of them is left out. */
export const droppedVariants: readonly { match: RegExp; reason: string }[] = [
  { match: /^(hover|focus|focus-visible|focus-within|active|visited)$/, reason: "Gmail and Outlook strip :hover and :focus rules, and nothing in an email takes focus" },
  { match: /^disabled$/, reason: "an email has no disabled controls" },
  { match: /^press$/, reason: "a press is a finger's :active (src/lib/press.ts), which email strips with :hover" },
  { match: /^(not-)?aria-/, reason: "ARIA state belongs to interactive widgets; an email has none" },
  { match: /^dark$/, reason: "dark mode comes from the theme's dark colours (dark.ts), not .dark" },
  { match: /^pointer-(coarse|fine)$/, reason: "email controls always take the touch size (--control is 44 px, tokens.ts)" },
  { match: /^(has|in|group|peer|not)-/, reason: "relational selectors can't be inlined" },
  { match: /^data-vertical$/, reason: "an email divider always runs across" },
  { match: /^(after|before|placeholder|selection|file|marker)$/, reason: "pseudo-elements can't be inlined" },
  { match: /^\[/, reason: "an arbitrary selector can't be inlined" },
  { match: /^\*$/, reason: "a child selector can't be inlined" },
];

/** Variants whose state every email has: a class under them applies as if it had none. */
export const appliedVariants: readonly { match: RegExp; reason: string }[] = [
  { match: /^data-horizontal$/, reason: "an email divider always runs across" },
];

/** Utilities left out wherever they appear. */
export const droppedUtilities: readonly { match: RegExp; reason: string }[] = [
  { match: /^(transition(-.*)?|duration-.+|ease-.+|delay-.+)$/, reason: "nothing in an email animates" },
  { match: /^(outline-none|select-none)$/, reason: "nothing in an email takes focus, and its text stays selectable" },
  { match: /^(group|peer)(\/.*)?$/, reason: "a marker for relational variants, which email leaves out" },
  { match: /^(relative|absolute|static)$/, reason: "Gmail strips position" },
  {
    match: /^(inline-flex|flex|grid|flex-\S+|grid-\S+|col-\S+|row-\S+|auto-(rows|cols)-\S+|items-\S+|justify-\S+|self-\S+|shrink-0|grow|gap-\S+|gap-[xy]-\S+)$/,
    reason: "Outlook for Windows and Gmail's apps ignore flex and grid: email components lay out with tables",
  },
  { match: /^bg-clip-padding$/, reason: "it keeps a fill inside a translucent border; email resolves every border to an opaque colour" },
  { match: /^@container(\/.*)?$/, reason: "no mail client has container queries" },
];

/** Utilities email draws another way, with the same look. */
export const rewrittenUtilities: readonly { match: RegExp; to: string; reason: string }[] = [
  {
    match: /^ring(-.+)?$/,
    to: "border$1",
    reason: "a ring is a box-shadow, which classic Outlook and Gmail's apps don't draw: email draws it as a border of the same width and colour",
  },
];

export type Classified =
  | { kind: "keep"; utility: string }
  | { kind: "drop"; reason: string }
  | { kind: "unknown-variant"; variant: string };

/** Splits `hover:bg-primary/80` into its variants and utility, ignoring colons inside brackets and parentheses. */
export function splitVariants(cls: string): { variants: string[]; utility: string } {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < cls.length; i++) {
    const c = cls[i];
    if (c === "[" || c === "(") depth++;
    else if (c === "]" || c === ")") depth--;
    else if (c === ":" && depth === 0) {
      parts.push(cls.slice(start, i));
      start = i + 1;
    }
  }
  return { variants: parts, utility: cls.slice(start) };
}

/** A class with its utility rewritten as rewrittenUtilities says: `focus-visible:ring-3` → `focus-visible:border-3`. */
export function rewrite(cls: string): string {
  const { variants, utility } = splitVariants(cls);
  const rule = rewrittenUtilities.find((r) => r.match.test(utility));
  return rule ? [...variants, utility.replace(rule.match, rule.to)].join(":") : cls;
}

/** The element's data attributes, without `data-`: `{ size: "sm" }` for `data-size="sm"`. */
export type DataAttributes = Readonly<Record<string, string>>;

/**
 * Whether a class applies in email, and its utility if so. A `data-[name=value]:` variant applies when the
 * element's `data` has that value, as the web component's data attribute would make it, and is left out otherwise.
 */
export function classify(cls: string, data: DataAttributes = {}): Classified {
  const { variants, utility } = splitVariants(cls);
  for (const v of variants) {
    const dropped = droppedVariants.find((d) => d.match.test(v));
    if (dropped) return { kind: "drop", reason: dropped.reason };
    const attribute = /^data-\[([\w-]+)=([\w-]+)\]$/.exec(v);
    if (attribute && data[attribute[1]!] !== attribute[2]) {
      return { kind: "drop", reason: `it applies when data-${attribute[1]} is ${attribute[2]}, and this element's isn't` };
    }
  }
  for (const v of variants) {
    if (/^data-\[[\w-]+=[\w-]+\]$/.test(v)) continue;
    if (!appliedVariants.some((a) => a.match.test(v))) return { kind: "unknown-variant", variant: v };
  }
  const dropped = droppedUtilities.find((d) => d.match.test(utility));
  if (dropped) return { kind: "drop", reason: dropped.reason };
  return { kind: "keep", utility };
}
