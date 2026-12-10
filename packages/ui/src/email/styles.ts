// Resolves the recipes' Tailwind classes to the literal inline styles an email carries, once per theme: React Email's
// Tailwind compiler (react-email) builds each class against the theme's values, then every value is reduced to
// something every client reads: hex colours (a translucent one mixed over the background), px for rem, no var() or
// min(). Classes filter.ts lists are left out; any other class that doesn't resolve is reported, and
// tests/email.test.mjs fails on it.
import { inlineStyles, sanitizeStyleSheet, setupTailwind } from "react-email";
import { twMerge } from "tailwind-merge";
import * as recipes from "../recipes/index.js";
import { emailClasses } from "./classes.js";
import { classify, type DataAttributes, rewrite, splitVariants } from "./filter.js";
import { type EmailColors, type EmailTokens, emailColors, emailTypeScale, radiusPx, radiusScale } from "./tokens.js";

export type Style = Record<string, string>;

export interface Resolved {
  /** The inline style, with React's camelCase property names. */
  style: Style;
  /** Classes the dark-mode CSS targets (dark.ts): one per class whose colour differs in dark mode. */
  className: string | undefined;
  /** Classes filter.ts leaves out, and why. */
  dropped: { cls: string; reason: string }[];
  /** Classes that don't resolve to literal values: a bug in the recipe or in filter.ts. */
  unresolved: { cls: string; why: string }[];
  /** The CSS custom properties the classes set (`[--card-spacing:--spacing(4)]`), with those they were given: what
   * the element's children see, as on the web. */
  vars: Vars;
}

/** CSS custom properties by name, as their classes give them: `{ "--card-spacing": "--spacing(4)" }`. */
export type Vars = Readonly<Record<string, string>>;

export interface ResolveContext {
  /** The element's data attributes, for `data-[name=value]:` variants (filter.ts). */
  data?: DataAttributes;
  /** The custom properties the element inherits: its parent's `vars`. */
  vars?: Vars;
}

export interface EmailStyles {
  tokens: EmailTokens;
  /** Resolves a class list, the last of two conflicting classes winning, as cn() does on the web. */
  resolve(classes: string, context?: ResolveContext): Resolved;
  /** Every class resolve() has given a dark-mode marker, with the declarations dark mode replaces. */
  darkRules(): ReadonlyMap<string, Style>;
}

/** The theme's values as Tailwind theme variables, in px: what styles.css maps --color-*, --radius-* and the type
 * scale to, with email's own type scale (tokens.ts). */
function themeCss(tokens: EmailTokens, colors: EmailColors): string {
  const vars: string[] = [];
  for (const name of emailColors) vars.push(`--color-${name}: ${colors[name]};`);
  const radius = radiusPx(tokens.radius);
  for (const [step, factor] of Object.entries(radiusScale)) vars.push(`--radius-${step}: ${round(radius * factor)}px;`);
  for (const [step, [size, lineHeight]] of Object.entries(emailTypeScale)) {
    vars.push(`--text-${step}: ${size};`, `--text-${step}--line-height: ${lineHeight};`);
  }
  vars.push(
    "--spacing: 4px;",
    // On a touch screen --control is 44 px (styles.css): an email is as often read on a phone, so it always is.
    "--control: 44px;",
    "--control-lg: 48px;",
    `--font-sans: ${tokens.fontSans};`,
    // styles.css: headings are in the sans.
    `--font-heading: ${tokens.fontSans};`,
    `--font-mono: ${tokens.fontMono};`,
  );
  return `@theme { ${vars.join(" ")} }`;
}

/** The CSS properties email components carry: those the major clients render, per caniemail.com, with a fallback
 * where one doesn't (checks in @angleos/email list each). A class that sets anything else is unresolved until
 * filter.ts leaves it out, or it's added here with the clients' support checked. */
export const emailProperties: ReadonlySet<string> = new Set([
  "backgroundColor", "color",
  "borderColor", "borderStyle", "borderWidth",
  ...["Top", "Right", "Bottom", "Left"].flatMap((side) => [`border${side}Color`, `border${side}Style`, `border${side}Width`]),
  "borderRadius", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius",
  "fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing",
  "textAlign", "textDecoration", "textDecorationColor", "textUnderlineOffset", "textTransform",
  "whiteSpace", "overflow", "textOverflow", "wordBreak", "overflowWrap", "verticalAlign",
  "padding", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "margin", "marginTop", "marginRight", "marginBottom", "marginLeft",
  "width", "height", "minWidth", "maxWidth", "minHeight",
]);

type Sheet = Awaited<ReturnType<typeof setupTailwind>>;

const cache = new WeakMap<EmailTokens, Promise<EmailStyles>>();

/** The styles for a theme, built once per tokens object. */
export function createEmailStyles(tokens: EmailTokens): Promise<EmailStyles> {
  let styles = cache.get(tokens);
  if (!styles) {
    styles = build(tokens);
    cache.set(tokens, styles);
  }
  return styles;
}

async function build(tokens: EmailTokens): Promise<EmailStyles> {
  const [light, dark] = await Promise.all([
    setupTailwind({ cssConfigs: { theme: themeCss(tokens, tokens.light) } }),
    setupTailwind({ cssConfigs: { theme: themeCss(tokens, tokens.dark) } }),
  ]);
  const markers = new Map<string, Style>();
  const memo = new Map<string, { style: Style; marker?: string } | { why: string }>();

  function resolveOne(utility: string) {
    let hit = memo.get(utility);
    if (!hit) {
      const lightStyle = literal(inline(light, utility), tokens.light.background);
      const darkStyle = literal(inline(dark, utility), tokens.dark.background);
      const bad = Object.entries(lightStyle).find(([, v]) => !isLiteral(v));
      const unsupported = Object.keys(lightStyle).find((k) => !emailProperties.has(k));
      if (Object.keys(lightStyle).length === 0) hit = { why: "Tailwind generates nothing for it in email's theme" };
      else if (bad) hit = { why: `${bad[0]}: ${bad[1]} isn't a literal value` };
      else if (unsupported) hit = { why: `${unsupported} isn't a property email components use (emailProperties)` };
      else {
        const changed: Style = {};
        for (const [k, v] of Object.entries(darkStyle)) if (lightStyle[k] !== v) changed[k] = v;
        const marker = Object.keys(changed).length ? markerFor(utility) : undefined;
        if (marker) markers.set(marker, changed);
        hit = { style: lightStyle, marker };
      }
      memo.set(utility, hit);
    }
    return hit;
  }

  const styles: EmailStyles = {
    tokens,
    resolve(classes, { data, vars: inherited } = {}) {
      const style: Style = {};
      const marks: string[] = [];
      const dropped: Resolved["dropped"] = [];
      const unresolved: Resolved["unresolved"] = [];
      const vars: Record<string, string> = { ...inherited };
      const kept: { cls: string; utility: string }[] = [];
      const list = classes.split(/\s+/).filter(Boolean).map(rewrite).join(" ");
      for (const cls of twMerge(withBorderColor(list)).split(/\s+/).filter(Boolean)) {
        const c = classify(cls, data);
        if (c.kind === "drop") dropped.push({ cls, reason: c.reason });
        else if (c.kind === "unknown-variant") unresolved.push({ cls, why: `filter.ts doesn't list the ${c.variant}: variant` });
        else {
          const property = /^\[(--[\w-]+):(.+)\]$/.exec(c.utility);
          if (property) vars[property[1]!] = property[2]!;
          else kept.push({ cls, utility: c.utility });
        }
      }
      for (const { cls, utility } of kept) {
        // `p-(--card-spacing)` reads the custom property: email writes its value in, `p-[--spacing(4)]`.
        const hit = resolveOne(utility.replace(/\((--[\w-]+)\)/g, (ref, name: string) => (name in vars ? `[${vars[name]}]` : ref)));
        if ("why" in hit) unresolved.push({ cls, why: hit.why });
        else {
          Object.assign(style, hit.style);
          if (hit.marker) marks.push(hit.marker);
        }
      }
      // text-decoration (from underline) resets the decoration's colour: the colour goes after it.
      if (style.textDecoration && style.textDecorationColor) {
        const { textDecorationColor } = style;
        delete style.textDecorationColor;
        style.textDecorationColor = textDecorationColor;
      }
      transparentBorderToPadding(style);
      lineHeightInPx(style);
      return { style, className: marks.length ? marks.join(" ") : undefined, dropped, unresolved, vars };
    },
    darkRules: () => markers,
  };
  // Every class a component can show, so the dark-mode CSS covers it; a card's parts read the card's --card-spacing.
  const lists = [...recipeClasses(), ...Object.values(emailClasses)];
  const vars = recipeVars(styles, lists);
  for (const classes of lists) styles.resolve(classes, { vars });
  return styles;
}

/** The custom properties the class lists set, which the components inside them read: a Card's --card-spacing. */
export function recipeVars(styles: EmailStyles, lists: readonly string[]): Vars {
  return Object.assign({}, ...lists.map((classes) => styles.resolve(classes).vars));
}

/** Every class list a recipe can give, one per variant value. */
export function recipeClasses(): string[] {
  const lists: string[] = [];
  for (const r of Object.values(recipes)) {
    lists.push(r.base);
    for (const options of Object.values(r.variants)) lists.push(...Object.values(options));
  }
  return lists.filter(Boolean);
}

// styles.css gives every border the border colour (`* { @apply border-border }`); a class's own colour overrides it.
function withBorderColor(classes: string): string {
  const bordered = classes.split(/\s+/).some((c) => /^border(-[xytrbl])?(-\d+)?$/.test(splitVariants(c).utility));
  return bordered ? `border-border ${classes}` : classes;
}

const sides = ["Top", "Right", "Bottom", "Left"] as const;

/** Classic Outlook draws a transparent border black. A transparent border only takes space, so email makes it padding
 * of the same width: the same box, with nothing to draw. */
function transparentBorderToPadding(style: Style) {
  if (style.borderColor !== "transparent" || !style.borderWidth) return;
  const width = px(style.borderWidth);
  const padding = sides.map((side) => px(style[`padding${side}`] ?? style.padding ?? "0px"));
  if (width === undefined || padding.some((p) => p === undefined)) return;
  delete style.padding;
  sides.forEach((side, i) => (style[`padding${side}`] = `${round(padding[i]! + width)}px`));
  for (const k of ["borderColor", "borderStyle", "borderWidth"]) delete style[k];
}

/** A unitless line height (`leading-snug`) in px, from the font size: classic Outlook reads px. */
function lineHeightInPx(style: Style) {
  const size = px(style.fontSize ?? "");
  if (size !== undefined && style.lineHeight && /^\d*\.?\d+$/.test(style.lineHeight)) {
    style.lineHeight = `${round(size * Number(style.lineHeight))}px`;
  }
}

function px(value: string): number | undefined {
  const m = /^(-?\d*\.?\d+)px$/.exec(value) ?? (value === "0" ? ["0", "0"] : null);
  return m ? Number(m[1]) : undefined;
}

function inline(sheet: Sheet, utility: string): Style {
  sheet.addUtilities([utility]);
  const css = sheet.getStyleSheet();
  sanitizeStyleSheet(css);
  return inlineStyles(css, [utility]);
}

/** The dark-mode marker for a class: `bg-destructive/10` is `e-bg-destructive-10`. */
function markerFor(utility: string): string {
  return `e-${utility.replace(/[^a-z0-9-]+/gi, "-").replace(/-+$/, "")}`;
}

/** Reduces each value to one every client reads: hex for RGB colours, px for rem, min()/max() of px worked out, and
 * text-decoration for its longhand, which classic Outlook ignores. */
function literal(style: Style, background: string): Style {
  const out: Style = {};
  for (let [k, v] of Object.entries(style)) {
    v = v.replace(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/g, (_, r, g, b, a) =>
      mix([Number(r), Number(g), Number(b)], a === undefined ? 1 : parseAlpha(a), background),
    );
    v = v.replace(/(-?\d*\.?\d+)rem\b/g, (_, n) => `${round(Number(n) * 16)}px`);
    v = v.replace(/\b(min|max)\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/g, (_, fn, a, b) =>
      `${Math[fn as "min" | "max"](Number(a), Number(b))}px`,
    );
    if (k === "textDecorationLine") k = "textDecoration";
    out[k] = v;
  }
  return out;
}

function isLiteral(value: string): boolean {
  return !/\bundefined\b|\b(var|calc|min|max|clamp|color-mix|oklch|oklab|lab|lch|env)\(|\brem\b/.test(value);
}

function parseAlpha(a: string): number {
  return a.endsWith("%") ? Number(a.slice(0, -1)) / 100 : Number(a);
}

/** A colour at an alpha, mixed over the background: what the client would show, as a hex every client reads. */
function mix(rgb: number[], alpha: number, background: string): string {
  const bg = hexRgb(background);
  return `#${rgb.map((c, i) => Math.round(c * alpha + bg[i]! * (1 - alpha)).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function hexRgb(hex: string): number[] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`email colour ${JSON.stringify(hex)}: give it as #RRGGBB`);
  return [0, 2, 4].map((i) => Number.parseInt(m[1]!.slice(i, i + 2), 16));
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
