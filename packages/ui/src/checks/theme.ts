import { themeColors, themeTokens } from "../theme.js";
import type { CheckViolation } from "./types.js";

export type RgbaColor = {
  /** sRGB red in [0, 1]. */
  r: number;
  /** sRGB green in [0, 1]. */
  g: number;
  /** sRGB blue in [0, 1]. */
  b: number;
  /** Alpha in [0, 1]. */
  a: number;
};

export type ContrastPair = {
  foreground: string;
  background: string;
  /** Minimum WCAG 2.1 contrast ratio (defaults to 4.5 for AA normal text). */
  minRatio?: number;
  /**
   * When set, composites `foreground` at this alpha over `background` to form the effective background before
   * measuring contrast (e.g. `destructive` text on a 10% `destructive` tint over `background`).
   */
  tintAlpha?: number;
  label?: string;
};

export const DEFAULT_CONTRAST_PAIRS: readonly ContrastPair[] = [
  { foreground: "foreground", background: "background", minRatio: 4.5 },
  { foreground: "foreground", background: "sunken", minRatio: 4.5 },
  { foreground: "muted-foreground", background: "background", minRatio: 4.5 },
  { foreground: "muted-foreground", background: "sunken", minRatio: 4.5 },
  { foreground: "muted-foreground", background: "card", minRatio: 4.5 },
  { foreground: "muted-foreground", background: "muted", minRatio: 4.5 },
  { foreground: "card-foreground", background: "card", minRatio: 4.5 },
  { foreground: "popover-foreground", background: "popover", minRatio: 4.5 },
  { foreground: "primary-foreground", background: "primary", minRatio: 4.5 },
  { foreground: "secondary-foreground", background: "secondary", minRatio: 4.5 },
  { foreground: "accent-foreground", background: "accent", minRatio: 4.5 },
  { foreground: "sidebar-foreground", background: "sidebar", minRatio: 4.5 },
  { foreground: "sidebar-primary-foreground", background: "sidebar-primary", minRatio: 4.5 },
  { foreground: "sidebar-accent-foreground", background: "sidebar-accent", minRatio: 4.5 },
  { foreground: "destructive", background: "background", minRatio: 4.5 },
  {
    foreground: "destructive",
    background: "background",
    tintAlpha: 0.1,
    minRatio: 4.5,
    label: "--destructive on 10% --destructive tint over --background",
  },
  { foreground: "success", background: "background", minRatio: 4.5 },
  {
    foreground: "success",
    background: "background",
    tintAlpha: 0.1,
    minRatio: 4.5,
    label: "--success on 10% --success tint over --background",
  },
];

/**
 * Parses a theme stylesheet into a map of selector → custom property name (without `--`) → value.
 * Duplicate selector blocks (e.g. multiple `:root` blocks) are merged in declaration order, and the final
 * declaration in a block may omit its trailing semicolon.
 */
export function parseThemeBlocks(css: string): Record<string, Record<string, string>> {
  const blocks: Record<string, Record<string, string>> = {};
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");

  for (const [, rawSelector = "", body = ""] of stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props: [string, string][] = [];
    for (const [, name = "", value = ""] of body.matchAll(/--([\w-]+)\s*:\s*([^;]+?)(?:;|$)/g)) {
      const trimmed = value.trim();
      if (trimmed) props.push([name.trim(), trimmed]);
    }
    if (props.length === 0) continue;
    for (const selector of rawSelector.split(",").map((s) => s.trim())) {
      if (!selector) continue;
      const target = Object.hasOwn(blocks, selector) ? blocks[selector]! : (blocks[selector] = {});
      for (const [name, value] of props) target[name] = value;
    }
  }
  return blocks;
}

const STRICT_NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function parseStrictNumber(raw: string): number | undefined {
  if (!STRICT_NUMBER.test(raw)) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function parseAlpha(raw: string | undefined): number | undefined {
  if (raw === undefined) return 1;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none") return 0;
  if (trimmed.endsWith("%")) {
    const pct = parseStrictNumber(trimmed.slice(0, -1));
    return pct === undefined ? undefined : clamp01(pct / 100);
  }
  const num = parseStrictNumber(trimmed);
  return num === undefined ? undefined : clamp01(num);
}

function parseHueDegrees(raw: string): number | undefined {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none") return 0;
  if (trimmed.endsWith("deg")) {
    return parseStrictNumber(trimmed.slice(0, -3));
  }
  if (trimmed.endsWith("grad")) {
    const grad = parseStrictNumber(trimmed.slice(0, -4));
    return grad === undefined ? undefined : grad * 0.9;
  }
  if (trimmed.endsWith("rad")) {
    const rad = parseStrictNumber(trimmed.slice(0, -3));
    return rad === undefined ? undefined : (rad * 180) / Math.PI;
  }
  if (trimmed.endsWith("turn")) {
    const turn = parseStrictNumber(trimmed.slice(0, -4));
    return turn === undefined ? undefined : turn * 360;
  }
  return parseStrictNumber(trimmed);
}

function parseOklchLightness(raw: string): number | undefined {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none") return 0;
  if (trimmed.endsWith("%")) {
    const pct = parseStrictNumber(trimmed.slice(0, -1));
    return pct === undefined ? undefined : clamp01(pct / 100);
  }
  const num = parseStrictNumber(trimmed);
  return num === undefined ? undefined : clamp01(num);
}

function parseOklchChroma(raw: string): number | undefined {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none") return 0;
  if (trimmed.endsWith("%")) {
    // CSS Color 4: 100% chroma in oklch() maps to 0.4.
    const pct = parseStrictNumber(trimmed.slice(0, -1));
    return pct === undefined ? undefined : Math.max(0, (pct / 100) * 0.4);
  }
  const num = parseStrictNumber(trimmed);
  return num === undefined ? undefined : Math.max(0, num);
}

function linearToSrgb(c: number): number {
  const clamped = clamp01(c);
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function oklchToRgba(L: number, C: number, hueDeg: number, a: number): RgbaColor {
  const rad = (hueDeg * Math.PI) / 180;
  const okA = C * Math.cos(rad);
  const okB = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * okA + 0.2158037573 * okB;
  const m_ = L - 0.1055613458 * okA - 0.0638541728 * okB;
  const s_ = L - 0.0894841775 * okA - 1.291485548 * okB;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const linR = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const linG = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const linB = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return { r: linearToSrgb(linR), g: linearToSrgb(linG), b: linearToSrgb(linB), a };
}

function hslToRgba(hDeg: number, sPct: number, lPct: number, a: number): RgbaColor {
  const h = ((hDeg % 360) + 360) % 360;
  const s = clamp01(sPct / 100);
  const l = clamp01(lPct / 100);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return { r: r1 + m, g: g1 + m, b: b1 + m, a };
}

const NAMED_COLORS: Record<string, RgbaColor> = {
  white: { r: 1, g: 1, b: 1, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
};

/**
 * Parses a CSS colour literal (`white`, `black`, `transparent`, `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`,
 * `rgba()`, `hsl()`, `hsla()`, `oklch()`) into normalized sRGB channels `[0, 1]`. Returns `undefined` if unsupported.
 */
export function parseCssColor(raw: string): RgbaColor | undefined {
  const value = raw.trim();
  const lower = value.toLowerCase();
  const named = Object.hasOwn(NAMED_COLORS, lower) ? NAMED_COLORS[lower] : undefined;
  if (named) return { ...named };

  const hex = value.match(/^#([0-9a-f]+)$/i);
  if (hex) {
    const digits = hex[1] ?? "";
    if (digits.length === 3 || digits.length === 4) {
      const [r, g, b, a = 1] = digits.split("").map((d) => Number.parseInt(d + d, 16) / 255);
      return { r: r ?? 0, g: g ?? 0, b: b ?? 0, a };
    }
    if (digits.length === 6 || digits.length === 8) {
      const r = Number.parseInt(digits.slice(0, 2), 16) / 255;
      const g = Number.parseInt(digits.slice(2, 4), 16) / 255;
      const b = Number.parseInt(digits.slice(4, 6), 16) / 255;
      const a = digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    return undefined;
  }

  const oklch = value.match(/^oklch\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/)]+)(?:\s*\/\s*([^)]+))?\s*\)$/i);
  if (oklch) {
    const L = parseOklchLightness(oklch[1] ?? "");
    const C = parseOklchChroma(oklch[2] ?? "");
    const H = parseHueDegrees(oklch[3] ?? "");
    const a = parseAlpha(oklch[4]);
    if (L === undefined || C === undefined || H === undefined || a === undefined) return undefined;
    return oklchToRgba(L, C, H, a);
  }

  const rgb = value.match(/^rgba?\(\s*([^)]+)\s*\)$/i);
  if (rgb) {
    const [channelsPart = "", alphaPart, extraSlash] = (rgb[1] ?? "").split("/");
    if (extraSlash !== undefined) return undefined;
    const parts = channelsPart
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
    if (parts.length !== 3 && !(parts.length === 4 && alphaPart === undefined)) return undefined;
    const toChannel = (p: string): number | undefined => {
      const lower = p.toLowerCase();
      if (lower === "none") return 0;
      if (lower.endsWith("%")) {
        const pct = parseStrictNumber(lower.slice(0, -1));
        return pct === undefined ? undefined : clamp01(pct / 100);
      }
      const num = parseStrictNumber(lower);
      return num === undefined ? undefined : clamp01(num / 255);
    };
    const r = toChannel(parts[0] ?? "");
    const g = toChannel(parts[1] ?? "");
    const b = toChannel(parts[2] ?? "");
    const a = parseAlpha(alphaPart ?? parts[3]);
    if (r === undefined || g === undefined || b === undefined || a === undefined) return undefined;
    return { r, g, b, a };
  }

  const hsl = value.match(/^hsla?\(\s*([^)]+)\s*\)$/i);
  if (hsl) {
    const [channelsPart = "", alphaPart, extraSlash] = (hsl[1] ?? "").split("/");
    if (extraSlash !== undefined) return undefined;
    const parts = channelsPart
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean);
    if (parts.length !== 3 && !(parts.length === 4 && alphaPart === undefined)) return undefined;
    const parsePercentOrNone = (p: string): number | undefined => {
      const lower = p.toLowerCase();
      if (lower === "none") return 0;
      const body = lower.endsWith("%") ? lower.slice(0, -1) : lower;
      return parseStrictNumber(body);
    };
    const h = parseHueDegrees(parts[0] ?? "");
    const s = parsePercentOrNone(parts[1] ?? "");
    const l = parsePercentOrNone(parts[2] ?? "");
    const a = parseAlpha(alphaPart ?? parts[3]);
    if (h === undefined || s === undefined || l === undefined || a === undefined) return undefined;
    return hslToRgba(h, s, l, a);
  }

  return undefined;
}

/** Alpha-composites `foreground` over an opaque `background` in sRGB. */
export function blendOver(foreground: RgbaColor, background: RgbaColor, alphaOverride?: number): RgbaColor {
  const alpha = alphaOverride !== undefined ? clamp01(alphaOverride) : foreground.a;
  return {
    r: foreground.r * alpha + background.r * (1 - alpha),
    g: foreground.g * alpha + background.g * (1 - alpha),
    b: foreground.b * alpha + background.b * (1 - alpha),
    a: 1,
  };
}

function relativeLuminance(color: RgbaColor): number {
  return 0.2126 * srgbToLinear(color.r) + 0.7152 * srgbToLinear(color.g) + 0.0722 * srgbToLinear(color.b);
}

/** Computes the WCAG 2.1 contrast ratio between `foreground` and `background` (range 1–21). */
export function contrastRatio(foreground: RgbaColor, background: RgbaColor): number {
  const effectiveFg = foreground.a < 1 ? blendOver(foreground, background) : foreground;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export type ThemeTokenCheckOptions = {
  /** Label used in violation reports (defaults to `"theme.css"`). */
  file?: string;
  /** Additional variant selectors (beyond `:root` and `.dark`) whose colour tokens should also be complete. */
  extraSelectors?: readonly string[];
};

const DARK_REQUIRED_COLORS = themeColors.filter((t) => !t.startsWith("chart-"));

/**
 * Checks that a theme stylesheet defines every required `@angleos/ui` token in `:root`, every non-chart colour token
 * in `.dark`, and every non-chart colour token in any `extraSelectors`, and sets none of the spacing scale
 * (`--space-*`).
 */
export function checkThemeTokens(css: string, options: ThemeTokenCheckOptions = {}): CheckViolation[] {
  const file = options.file ?? "theme.css";
  const blocks = parseThemeBlocks(css);
  const violations: CheckViolation[] = [];

  const root = Object.hasOwn(blocks, ":root") ? blocks[":root"] : undefined;
  for (const token of themeTokens) {
    if (!root || !Object.hasOwn(root, token)) {
      violations.push({
        rule: "theme-tokens",
        file,
        message: `Missing required token "--${token}" in :root.`,
      });
    }
  }

  for (const selector of [".dark", ...(options.extraSelectors ?? [])]) {
    const block = Object.hasOwn(blocks, selector) ? blocks[selector] : undefined;
    for (const token of DARK_REQUIRED_COLORS) {
      if (!block || !Object.hasOwn(block, token)) {
        violations.push({
          rule: "theme-tokens",
          file,
          message: `Missing required colour token "--${token}" in ${selector}.`,
        });
      }
    }
  }

  // The spacing scale is the library's, not the theme's (styles.css): every theme lays out on one rhythm.
  for (const [selector, block] of Object.entries(blocks)) {
    for (const token of Object.keys(block).filter((t) => t.startsWith("space-"))) {
      violations.push({
        rule: "theme-tokens",
        file,
        message: `"--${token}" in ${selector}: a theme doesn't set the spacing scale; @angleos/ui/styles.css does.`,
      });
    }
  }

  return violations;
}

export type ThemeContrastCheckOptions = {
  /** Label used in violation reports (defaults to `"theme.css"`). */
  file?: string;
  /** Selectors to check (defaults to `[":root", ".dark"]`). */
  selectors?: readonly string[];
  /** Custom foreground/background pairs to check (defaults to {@link DEFAULT_CONTRAST_PAIRS}). */
  pairs?: readonly ContrastPair[];
};

function resolveTokenValue(
  token: string,
  block: Record<string, string>,
  fallback: Record<string, string>,
  depth = 0,
): string | undefined {
  if (depth > 8) return undefined;
  const raw = Object.hasOwn(block, token) ? block[token] : Object.hasOwn(fallback, token) ? fallback[token] : undefined;
  if (!raw) return undefined;
  const varRef = raw.match(/^var\(\s*--([\w-]+)\s*\)$/);
  if (varRef?.[1]) return resolveTokenValue(varRef[1], block, fallback, depth + 1);
  return raw;
}

export type ContrastMeasurement = {
  selector: string;
  pair: ContrastPair;
  /** The WCAG 2.1 ratio, or `undefined` when a token is missing or its colour can't be parsed. */
  ratio: number | undefined;
};

export type ThemeContrastMeasureOptions = {
  /** Selectors to measure (defaults to `[":root", ".dark"]`). */
  selectors?: readonly string[];
  /** Foreground/background pairs (defaults to {@link DEFAULT_CONTRAST_PAIRS}). */
  pairs?: readonly ContrastPair[];
  /** Called once per selector and token whose value isn't a colour {@link parseCssColor} reads. */
  onUnparseable?: (selector: string, token: string, raw: string) => void;
};

/**
 * Measures the WCAG 2.1 contrast of every foreground/surface pair under each selector of a theme stylesheet, the
 * numbers {@link checkThemeContrast} holds to their minimum. A selector's missing tokens come from `:root`, and a
 * translucent surface (e.g. `oklch(1 0 0 / 10%)`) is composited over the selector's `--background` first.
 */
export function measureThemeContrast(css: string, options: ThemeContrastMeasureOptions = {}): ContrastMeasurement[] {
  const blocks = parseThemeBlocks(css);
  const root = Object.hasOwn(blocks, ":root") ? blocks[":root"]! : {};
  const selectors = options.selectors ?? [":root", ".dark"];
  const pairs = options.pairs ?? DEFAULT_CONTRAST_PAIRS;
  const measurements: ContrastMeasurement[] = [];

  for (const selector of selectors) {
    const block = Object.hasOwn(blocks, selector) ? blocks[selector] : undefined;
    if (!block) continue;

    const reportedUnparseable = new Set<string>();
    const resolveColor = (token: string): RgbaColor | undefined => {
      const raw = resolveTokenValue(token, block, root);
      if (!raw) return undefined;
      const parsed = parseCssColor(raw);
      if (!parsed && !reportedUnparseable.has(token)) {
        reportedUnparseable.add(token);
        options.onUnparseable?.(selector, token, raw);
      }
      return parsed;
    };

    const pageBg = resolveColor("background");

    for (const pair of pairs) {
      const fg = resolveColor(pair.foreground);
      let bg = resolveColor(pair.background);
      if (fg && bg && bg.a < 1 && pair.background !== "background") bg = pageBg ? blendOver(bg, pageBg) : undefined;
      if (!fg || !bg) {
        measurements.push({ selector, pair, ratio: undefined });
        continue;
      }
      const effectiveBg = pair.tintAlpha !== undefined ? blendOver(fg, bg, pair.tintAlpha) : bg;
      measurements.push({ selector, pair, ratio: contrastRatio(fg, effectiveBg) });
    }
  }

  return measurements;
}

/**
 * Checks WCAG 2.1 contrast ratios for every semantic foreground/surface pair in a theme stylesheet.
 *
 * Emits a violation when a referenced colour token cannot be parsed, and composites translucent surface tokens
 * (e.g. `oklch(1 0 0 / 10%)` or `rgba(0, 0, 0, 0.05)`) over the selector's `--background` before measuring contrast.
 */
export function checkThemeContrast(css: string, options: ThemeContrastCheckOptions = {}): CheckViolation[] {
  const file = options.file ?? "theme.css";
  const blocks = parseThemeBlocks(css);
  const selectors = options.selectors ?? [":root", ".dark"];
  const violations: CheckViolation[] = [];

  for (const selector of selectors) {
    if (!Object.hasOwn(blocks, selector)) {
      violations.push({
        rule: "theme-contrast",
        file,
        message: `Selector "${selector}" not found in stylesheet.`,
      });
      continue;
    }
    const measured = measureThemeContrast(css, {
      selectors: [selector],
      ...(options.pairs ? { pairs: options.pairs } : {}),
      onUnparseable: (_, token, raw) =>
        violations.push({
          rule: "theme-contrast",
          file,
          message: `${selector}: unable to parse --${token} colour value "${raw}".`,
        }),
    });
    for (const { pair, ratio } of measured) {
      const minRatio = pair.minRatio ?? 4.5;
      if (ratio !== undefined && ratio < minRatio) {
        const pairLabel = pair.label ?? `--${pair.foreground} on --${pair.background}`;
        violations.push({
          rule: "theme-contrast",
          file,
          message: `${selector}: ${pairLabel} contrast is ${ratio.toFixed(2)}:1 (requires >= ${minRatio}:1).`,
        });
      }
    }
  }

  return violations;
}
