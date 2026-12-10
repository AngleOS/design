// Advisory rules (design#77): an app lays its pages out with @angleos/ui's layout layer rather than raw elements and
// spacing classes, and steers clear of the no-slop skill's visual tells. They report as warnings and never fail a run
// unless the app opts a rule into `failOn` (runUiChecks).
import { basename } from "node:path";
import { type MarkupElement, parseElements } from "./markup.js";
import type { CheckViolation } from "./types.js";

export const ADVISORY_RULES = [
  "raw-element",
  "spacing-class",
  "eyebrow-label",
  "idle-animation",
  "gradient-text",
  "badge-over-hero",
  "layout-transition",
] as const;
export type AdvisoryRuleId = (typeof ADVISORY_RULES)[number];

/** The files the advisory rules read: markup, not plain .ts modules. */
export const ADVISORY_EXTENSIONS = [".tsx", ".jsx", ".astro"] as const;

// Allowed raw elements: the document shell, which no component stands in for.
const DOCUMENT_SHELL = new Set([
  "html",
  "head",
  "body",
  "title",
  "meta",
  "link",
  "script",
  "style",
  "noscript",
  "base",
  "template",
  "slot",
]);

const SUGGESTION: Record<string, string> = {
  p: "Text",
  span: "Text",
  strong: "Text",
  em: "Text",
  small: "Text",
  h1: "PageHeader or Heading",
  h2: "Heading",
  h3: "Heading",
  h4: "Heading",
  h5: "Heading",
  h6: "Heading",
  button: "Button or IconAction",
  input: "Input",
  textarea: "Textarea",
  select: "NativeSelect or Select",
  label: "Label or Field",
  hr: "Separator",
  table: "Table",
};
const LAYOUT_TAGS = new Set([
  "div",
  "section",
  "article",
  "aside",
  "header",
  "footer",
  "main",
  "nav",
  "ul",
  "ol",
  "li",
  "dl",
  "form",
  "fieldset",
  "figure",
]);

/** A class without its variants (`md:`, `hover:`, `[&>*]:`) or its `!`. */
export function baseUtility(token: string): string {
  let depth = 0;
  let cut = 0;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (ch === "[" || ch === "(") depth += 1;
    else if (ch === "]" || ch === ")") depth -= 1;
    else if (ch === ":" && depth === 0) cut = i + 1;
  }
  return token.slice(cut).replace(/^!|!$/g, "");
}

const SPACING_UTILITY = /^-?(?:m|mx|my|mt|mr|mb|ml|ms|me|p|px|py|pt|pr|pb|pl|ps|pe|gap|gap-x|gap-y|space-x|space-y)-.+$/;
const LAYOUT_UTILITY =
  /^(?:flex|inline-flex|flex-(?:row|col)(?:-reverse)?|flex-wrap(?:-reverse)?|flex-nowrap|grid|inline-grid|grid-(?:cols|rows)-.+|items-.+|justify-(?!self-).+)$/;

/** Whether a class is a margin, padding, gap or `space-*` utility, or a flex/grid layout one. */
export function isSpacingClass(token: string): boolean {
  const base = baseUtility(token);
  return SPACING_UTILITY.test(base) || LAYOUT_UTILITY.test(base);
}

function ancestors(el: MarkupElement): MarkupElement[] {
  const out: MarkupElement[] = [];
  for (let p = el.parent; p; p = p.parent) out.push(p);
  return out;
}

const rendersContent = (el: MarkupElement) =>
  el.attrs.has("dangerouslySetInnerHTML") ||
  el.attrs.has("set:html") ||
  el.attrs.has("set:text") ||
  el.classes.some((c) => /^prose(?:-|$)/.test(baseUtility(c)));

/** Whether `raw-element` lets a raw element through: the document shell, SVG, spread props or rendered content. */
export function rawElementAllowed(el: MarkupElement): boolean {
  if (DOCUMENT_SHELL.has(el.name) || el.name === "svg") return true;
  // A wrapper passing its props through (`<li {...props} />` in a Markdown renderer's element map) is rendered content.
  if (el.spread || rendersContent(el)) return true;
  return ancestors(el).some((a) => a.name === "svg" || rendersContent(a));
}

/** The component `raw-element` suggests for a raw tag. */
export function suggestion(tag: string): string {
  if (LAYOUT_TAGS.has(tag))
    return `VStack, HStack or Grid${tag === "div" ? "" : ` (\`as="${tag}"\`)`}, or the page shell (Page, Section)`;
  return SUGGESTION[tag] ?? "a component from @angleos/ui";
}

const isHeading = (el: MarkupElement) =>
  /^h[1-6]$/.test(el.name) || el.name === "Heading" || /(?:Title|Heading)$/.test(el.name);

const SKELETON_OR_SPINNER = /Skeleton|Spinner/i;
const IDLE_ANIMATION = /^animate-(?:pulse|ping|bounce)$/;
const GRADIENT = /^(?:bg-gradient-to-|bg-linear-|bg-radial|bg-conic|from-)/;

// A transition class anywhere on a line (a className, a cva or cn() string), with its variants.
const TRANSITION_CLASS = /(?<![\w-])(?:[\w-]+(?:-\[[^\]\s]*\])?:)*transition-(?:all|\[[^\]\s]+\])(?![\w-])/g;
// Properties a browser lays out again on every frame they move.
const LAYOUT_PROPERTY =
  /^(?:width|height|(?:min|max)-(?:width|height)|inline-size|block-size|(?:min|max)-(?:inline|block)-size|top|right|bottom|left|inset(?:-.+)?|margin(?:-.+)?|padding(?:-.+)?|grid-template-(?:columns|rows))$/;

/**
 * The layout properties a `transition-all` or `transition-[…]` class moves: `all` for `transition-all`, none for a
 * transform, opacity or colour transition.
 */
export function transitionedLayout(token: string): string[] {
  const base = baseUtility(token);
  if (base === "transition-all") return ["all"];
  const list = base.match(/^transition-\[(.+)\]$/)?.[1];
  return list ? list.split(",").filter((p) => LAYOUT_PROPERTY.test(p.trim())) : [];
}

/**
 * Runs the advisory rules over one source file (`.tsx`, `.jsx` or `.astro`) and returns their findings as warnings.
 * `rules` limits which run (all by default).
 */
export function findAdvisoryIssues(
  source: string,
  file: string,
  rules: readonly AdvisoryRuleId[] = ADVISORY_RULES,
): CheckViolation[] {
  const on = new Set(rules);
  const lines = source.split("\n");
  const out: CheckViolation[] = [];
  const report = (rule: AdvisoryRuleId, el: MarkupElement, message: string) =>
    out.push({ rule, severity: "warning", file, line: el.line, message, snippet: (lines[el.line - 1] ?? "").trim() });
  const exemptFromAnimation = SKELETON_OR_SPINNER.test(basename(file));

  if (on.has("layout-transition")) {
    // Line by line rather than by element, so a class in a cva() or cn() string outside JSX counts too.
    lines.forEach((text, i) => {
      for (const [token] of text.matchAll(TRANSITION_CLASS)) {
        const moved = transitionedLayout(token);
        if (moved.length === 0) continue;
        const what = moved[0] === "all" ? "every property, layout too" : moved.join(", ");
        out.push({
          rule: "layout-transition",
          severity: "warning",
          file,
          line: i + 1,
          message: `"${token}" transitions ${what}: animate transform and opacity (translate, scale), and name the properties.`,
          snippet: text.trim(),
        });
      }
    });
  }

  for (const el of parseElements(source, file)) {
    const utilities = el.classes.map(baseUtility);

    if (on.has("raw-element") && el.intrinsic && !rawElementAllowed(el)) {
      report("raw-element", el, `Raw <${el.name}>: use ${suggestion(el.name)}.`);
    }

    if (on.has("spacing-class")) {
      const spacing = el.classes.filter(isSpacingClass);
      if (spacing.length > 0) {
        report(
          "spacing-class",
          el,
          `Spacing and layout classes (${spacing.join(" ")}): set gap, padding and alignment with VStack, HStack or Grid props.`,
        );
      }
    }

    if (on.has("eyebrow-label") && utilities.includes("uppercase") && utilities.some((u) => u.startsWith("tracking-"))) {
      const siblings = el.parent?.children ?? [];
      const next = siblings[siblings.indexOf(el) + 1];
      if (next && isHeading(next)) {
        report("eyebrow-label", el, `An uppercase, tracked label over <${next.name}> is an eyebrow: let the heading stand alone.`);
      }
    }

    if (on.has("idle-animation") && !exemptFromAnimation) {
      const idle = utilities.find((u) => IDLE_ANIMATION.test(u));
      const inLoader = [el, ...ancestors(el)].some((a) => SKELETON_OR_SPINNER.test(a.name) || SKELETON_OR_SPINNER.test(a.owner ?? ""));
      if (idle && !inLoader) {
        report("idle-animation", el, `"${idle}" moves for nothing: animate only Spinner and Skeleton, which show loading.`);
      }
    }

    if (on.has("gradient-text") && utilities.includes("bg-clip-text") && utilities.some((u) => GRADIENT.test(u))) {
      report("gradient-text", el, "Gradient text (bg-clip-text over a gradient): set headings in a solid colour token.");
    }

    if (on.has("badge-over-hero") && el.name === "Hero" && el.attrs.get("align") === "center") {
      const first = el.children[0];
      const pill = (c: MarkupElement) =>
        /Badge$/.test(c.name) ||
        (c.classes.map(baseUtility).includes("rounded-full") && c.classes.some((k) => /^px-/.test(baseUtility(k))));
      if (first && pill(first)) {
        report("badge-over-hero", first, `A <${first.name}> pill over a centred Hero: open with the headline.`);
      }
    }
  }
  return out;
}
