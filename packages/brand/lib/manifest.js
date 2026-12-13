// @angleos/brand/manifest: optional subpath export for loading a client brand/ folder (brand.json) or Angle itself
// into one Brand object with adapters for @angleos/ui, @angleos/email, DESIGN.md and print (#207).
//
// Nothing in the main entries of @angleos/brand, @angleos/ui or @angleos/email imports this module.
// Validation uses the ahead-of-time compiled validator in dist/manifest/validator.js (zero runtime dependencies).
import { readFileSync, realpathSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validateBrandManifest } from "../dist/manifest/validator.js";
import { angleDesignBrand } from "./angle-design.js";
import { MIN_WIDTH, colourways, fontFiles, lockups, logoRules, palette, type } from "./brand.js";
import { logoDataUri, logoSvg, motifSvg } from "./svg.js";
import { radius, themes } from "./theme.js";

export { validateBrandManifest };

export const BRAND_MANIFEST_SCHEMA_ID = "https://cdn.anglehq.net/schemas/brand-manifest-v1.json";
export const DEFAULT_CLIENT_CDN_BASE = "https://cdn.anglehq.net/brands/";
export const ANGLE_CDN_BASE = "https://cdn.anglehq.net/brand/";

const EMAIL_COLORS = [
  "background", "foreground",
  "card", "card-foreground",
  "primary", "primary-foreground",
  "secondary", "secondary-foreground",
  "muted", "muted-foreground",
  "accent", "accent-foreground",
  "destructive", "caution", "success",
  "border", "input",
];

const SVG_LOGO_KEYS = ["horizontal", "vertical", "icon", "wordmark", "dark", "mono-dark", "mono-light"];
const LAYOUT_LOCKUP_KEYS = new Set(["horizontal", "vertical", "icon", "wordmark"]);
const COLOURWAY_SLOT_KEYS = new Set(["dark", "mono-dark", "mono-light"]);

const DEFAULT_FONT_USE = {
  sans: "UI and body text",
  mono: "Code, labels, technical surfaces",
  display: "Headings and display moments",
  serif: "Editorial headings and body text",
};

export class BrandManifestError extends Error {
  /**
   * @param {string} message
   * @param {{ path: string, message: string }[]} [errors]
   */
  constructor(message, errors = []) {
    super(message);
    this.name = "BrandManifestError";
    this.errors = errors;
  }
}

const slugifyToken = (name) =>
  String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const svgToDataUri = (svg) => "data:image/svg+xml," + encodeURIComponent(svg);

function normalizeHttpsUrl(raw, label) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new BrandManifestError(`${label} must be a valid https:// URL, got ${JSON.stringify(raw)}`);
  }
  if (parsed.protocol !== "https:") {
    throw new BrandManifestError(`${label} must use https:, got ${JSON.stringify(raw)}`);
  }
  return parsed.href;
}

function validateResolvedManifest(resolved, expectedSlug, requiredPaths = []) {
  if (!resolved || typeof resolved !== "object" || Array.isArray(resolved)) {
    throw new BrandManifestError("resolvedManifest must be an object with a urls map");
  }
  if (resolved.slug !== undefined && resolved.slug !== expectedSlug) {
    throw new BrandManifestError(
      `resolvedManifest slug ${JSON.stringify(resolved.slug)} does not match manifest slug ${JSON.stringify(expectedSlug)}`,
    );
  }
  const urlMap = resolved.urls;
  if (!urlMap || typeof urlMap !== "object" || Array.isArray(urlMap)) {
    throw new BrandManifestError("resolvedManifest.urls must be an object mapping logical paths to https:// URLs");
  }
  const normalized = {};
  for (const rel of requiredPaths) {
    if (!Object.hasOwn(urlMap, rel) || typeof urlMap[rel] !== "string") {
      throw new BrandManifestError(`resolvedManifest is missing URL for "${rel}"`);
    }
    normalized[rel] = normalizeHttpsUrl(urlMap[rel], `resolvedManifest.urls[${JSON.stringify(rel)}]`);
  }
  return normalized;
}

function normalizeHttpsBase(raw, label) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new BrandManifestError(`${label} must be a valid https:// URL, got ${JSON.stringify(raw)}`);
  }
  if (parsed.protocol !== "https:") {
    throw new BrandManifestError(`${label} must use https:, got ${JSON.stringify(raw)}`);
  }
  return parsed.href.endsWith("/") ? parsed.href : `${parsed.href}/`;
}

function isPublishedPath(relPath, publicList) {
  return publicList.some((entry) => (entry.endsWith("/") ? relPath.startsWith(entry) : entry === relPath));
}

function resolveContainedFile(baseDirReal, relPath, fieldPath) {
  const full = resolve(baseDirReal, relPath);
  if (full !== baseDirReal && !full.startsWith(baseDirReal + sep)) {
    throw new BrandManifestError(`Path escapes baseDir at ${fieldPath}: ${relPath}`, [
      { path: fieldPath, message: `path escapes baseDir: ${relPath}` },
    ]);
  }
  let real;
  try {
    real = realpathSync(full);
  } catch {
    throw new BrandManifestError(`Referenced file not found at ${fieldPath}: ${relPath}`, [
      { path: fieldPath, message: `file not found: ${relPath}` },
    ]);
  }
  if (real !== baseDirReal && !real.startsWith(baseDirReal + sep)) {
    throw new BrandManifestError(`Symlink escapes baseDir at ${fieldPath}: ${relPath}`, [
      { path: fieldPath, message: `symlink escapes baseDir: ${relPath}` },
    ]);
  }
  if (!statSync(real).isFile()) {
    throw new BrandManifestError(`Referenced path is not a file at ${fieldPath}: ${relPath}`, [
      { path: fieldPath, message: `not a file: ${relPath}` },
    ]);
  }
  return real;
}

// ---------------------------------------------------------------- CSS theme parsing & colour conversion to #RRGGBB

function parseThemeBlocks(css) {
  const blocks = {};
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, rawSelector = "", body = ""] of stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = [];
    for (const [, prop = "", value = ""] of body.matchAll(/--([\w-]+)\s*:\s*([^;]+?)(?:;|$)/g)) {
      const trimmed = value.trim();
      if (trimmed) props.push([prop.trim(), trimmed]);
    }
    if (props.length === 0) continue;
    for (const selector of rawSelector.split(",").map((s) => s.trim())) {
      if (!selector) continue;
      const target = (blocks[selector] ??= {});
      for (const [prop, value] of props) target[prop] = value;
    }
  }
  return blocks;
}

function resolveVar(token, block, fallback, depth = 0) {
  if (depth > 8) return undefined;
  const raw = block[token] ?? fallback[token];
  if (!raw) return undefined;
  const ref = raw.match(/^var\(\s*--([\w-]+)\s*\)$/);
  if (ref?.[1]) return resolveVar(ref[1], block, fallback, depth + 1);
  return raw;
}

const STRICT_NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const parseNum = (s) => (STRICT_NUM.test(s) && Number.isFinite(Number(s)) ? Number(s) : undefined);

function parseAlpha(raw) {
  if (raw === undefined) return 1;
  const t = raw.trim().toLowerCase();
  if (t === "none") return 0;
  if (t.endsWith("%")) {
    const p = parseNum(t.slice(0, -1));
    return p === undefined ? undefined : clamp01(p / 100);
  }
  const v = parseNum(t);
  return v === undefined ? undefined : clamp01(v);
}

function parseHue(raw) {
  const t = raw.trim().toLowerCase();
  if (t === "none") return 0;
  if (t.endsWith("deg")) return parseNum(t.slice(0, -3));
  if (t.endsWith("grad")) {
    const v = parseNum(t.slice(0, -4));
    return v === undefined ? undefined : v * 0.9;
  }
  if (t.endsWith("rad")) {
    const v = parseNum(t.slice(0, -3));
    return v === undefined ? undefined : (v * 180) / Math.PI;
  }
  if (t.endsWith("turn")) {
    const v = parseNum(t.slice(0, -4));
    return v === undefined ? undefined : v * 360;
  }
  return parseNum(t);
}

function linearToSrgb(c) {
  const clamped = clamp01(c);
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function oklchToRgba(L, C, hueDeg, a) {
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

function hslToRgba(hDeg, sPct, lPct, a) {
  const h = ((hDeg % 360) + 360) % 360;
  const s = clamp01(sPct / 100);
  const l = clamp01(lPct / 100);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: r1 + m, g: g1 + m, b: b1 + m, a };
}

function parseCssColor(raw) {
  const value = raw.trim();
  const lower = value.toLowerCase();
  if (lower === "white") return { r: 1, g: 1, b: 1, a: 1 };
  if (lower === "black") return { r: 0, g: 0, b: 0, a: 1 };
  if (lower === "transparent") return { r: 0, g: 0, b: 0, a: 0 };

  const hex = value.match(/^#([0-9a-f]+)$/i);
  if (hex) {
    const d = hex[1];
    if (d.length === 3 || d.length === 4) {
      const [r, g, b, a = 1] = d.split("").map((ch) => parseInt(ch + ch, 16) / 255);
      return { r, g, b, a };
    }
    if (d.length === 6 || d.length === 8) {
      return {
        r: parseInt(d.slice(0, 2), 16) / 255,
        g: parseInt(d.slice(2, 4), 16) / 255,
        b: parseInt(d.slice(4, 6), 16) / 255,
        a: d.length === 8 ? parseInt(d.slice(6, 8), 16) / 255 : 1,
      };
    }
    return undefined;
  }

  const oklch = value.match(/^oklch\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/)]+)(?:\s*\/\s*([^)]+))?\s*\)$/i);
  if (oklch) {
    const parseL = (s) => {
      const t = s.trim().toLowerCase();
      if (t === "none") return 0;
      if (t.endsWith("%")) {
        const p = parseNum(t.slice(0, -1));
        return p === undefined ? undefined : clamp01(p / 100);
      }
      const v = parseNum(t);
      return v === undefined ? undefined : clamp01(v);
    };
    const parseC = (s) => {
      const t = s.trim().toLowerCase();
      if (t === "none") return 0;
      if (t.endsWith("%")) {
        const p = parseNum(t.slice(0, -1));
        return p === undefined ? undefined : Math.max(0, (p / 100) * 0.4);
      }
      const v = parseNum(t);
      return v === undefined ? undefined : Math.max(0, v);
    };
    const L = parseL(oklch[1]);
    const C = parseC(oklch[2]);
    const H = parseHue(oklch[3]);
    const a = parseAlpha(oklch[4]);
    if (L === undefined || C === undefined || H === undefined || a === undefined) return undefined;
    return oklchToRgba(L, C, H, a);
  }

  const rgbMatch = value.match(/^rgba?\(\s*([^)]+)\s*\)$/i);
  if (rgbMatch) {
    const [channelsPart = "", alphaPart, extra] = rgbMatch[1].split("/");
    if (extra !== undefined) return undefined;
    const parts = channelsPart.trim().split(/[\s,]+/).filter(Boolean);
    if (parts.length !== 3 && !(parts.length === 4 && alphaPart === undefined)) return undefined;
    const ch = (p) => {
      const t = p.toLowerCase();
      if (t === "none") return 0;
      if (t.endsWith("%")) {
        const v = parseNum(t.slice(0, -1));
        return v === undefined ? undefined : clamp01(v / 100);
      }
      const v = parseNum(t);
      return v === undefined ? undefined : clamp01(v / 255);
    };
    const r = ch(parts[0]);
    const g = ch(parts[1]);
    const b = ch(parts[2]);
    const a = parseAlpha(alphaPart ?? parts[3]);
    if (r === undefined || g === undefined || b === undefined || a === undefined) return undefined;
    return { r, g, b, a };
  }

  const hslMatch = value.match(/^hsla?\(\s*([^)]+)\s*\)$/i);
  if (hslMatch) {
    const [channelsPart = "", alphaPart, extra] = hslMatch[1].split("/");
    if (extra !== undefined) return undefined;
    const parts = channelsPart.trim().split(/[\s,]+/).filter(Boolean);
    if (parts.length !== 3 && !(parts.length === 4 && alphaPart === undefined)) return undefined;
    const pct = (p) => {
      const t = p.toLowerCase();
      if (t === "none") return 0;
      return parseNum(t.endsWith("%") ? t.slice(0, -1) : t);
    };
    const h = parseHue(parts[0]);
    const s = pct(parts[1]);
    const l = pct(parts[2]);
    const a = parseAlpha(alphaPart ?? parts[3]);
    if (h === undefined || s === undefined || l === undefined || a === undefined) return undefined;
    return hslToRgba(h, s, l, a);
  }

  return undefined;
}

function rgbaToHex(c, bg) {
  let r = c.r;
  let g = c.g;
  let b = c.b;
  if (c.a < 1 && bg) {
    r = r * c.a + bg.r * (1 - c.a);
    g = g * c.a + bg.g * (1 - c.a);
    b = b * c.a + bg.b * (1 - c.a);
  }
  const toByte = (v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0").toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function extractEmailScheme(block, fallback, defaultBg) {
  if (!block) return undefined;
  const bgRaw = resolveVar("background", block, fallback);
  const bg = (bgRaw ? parseCssColor(bgRaw) : undefined) ?? defaultBg;
  const out = {};
  for (const key of EMAIL_COLORS) {
    const raw = resolveVar(key, block, fallback);
    if (!raw) continue;
    const parsed = parseCssColor(raw);
    if (parsed) out[key] = rgbaToHex(parsed, bg);
  }
  return out;
}

// ---------------------------------------------------------------- palette & colourway resolution

function resolvePalette(entries) {
  const seen = new Set();
  const list = [];
  const byKey = new Map();
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const token = entry.token ?? slugifyToken(entry.name);
    if (!token || !/^[a-z][a-z0-9-]*$/.test(token)) {
      throw new BrandManifestError(`palette[${i}] could not derive a valid token from name ${JSON.stringify(entry.name)}`, [
        { path: `/palette/${i}/name`, message: "must produce a valid lowercase token or provide an explicit token" },
      ]);
    }
    if (seen.has(token)) {
      throw new BrandManifestError(`Duplicate palette token "${token}" at /palette/${i}`, [
        { path: `/palette/${i}`, message: `duplicate palette token "${token}"` },
      ]);
    }
    seen.add(token);
    const resolved = Object.freeze({
      token,
      name: entry.name,
      hex: entry.hex.toUpperCase(),
      role: entry.role,
    });
    list.push(resolved);
    byKey.set(token, resolved);
    byKey.set(entry.name.toLowerCase(), resolved);
  }
  return { list: Object.freeze(list), byKey };
}

function resolveColorRef(ref, paletteByKey, fieldPath) {
  if (/^#[0-9A-Fa-f]{6}$/.test(ref)) return ref.toUpperCase();
  const entry = paletteByKey.get(ref.toLowerCase());
  if (!entry) {
    throw new BrandManifestError(`Unknown palette colour ${JSON.stringify(ref)} at ${fieldPath}`, [
      { path: fieldPath, message: `unknown palette colour ${JSON.stringify(ref)}` },
    ]);
  }
  return entry.hex;
}

function resolveColourways(rawColourways, paletteByKey) {
  const out = {};
  for (const [key, cw] of Object.entries(rawColourways)) {
    const ground = cw.ground ?? null;
    const groundHex = ground === null ? null : resolveColorRef(ground, paletteByKey, `/colourways/${key}/ground`);
    const markHex = resolveColorRef(cw.mark, paletteByKey, `/colourways/${key}/mark`);
    const wordHex = resolveColorRef(cw.word, paletteByKey, `/colourways/${key}/word`);
    out[key] = Object.freeze({
      ground,
      mark: cw.mark,
      word: cw.word,
      groundHex,
      markHex,
      wordHex,
      ...(cw.note ? { note: cw.note } : {}),
    });
  }
  return Object.freeze(out);
}

// ---------------------------------------------------------------- client logo section for DESIGN.md

function buildClientLogoSection(manifest, colourwaysResolved) {
  const lockupList = SVG_LOGO_KEYS.filter((k) => Boolean(manifest.logos[k]));
  const lines = [];
  if (lockupList.length) {
    lines.push(`- Lockups: ${lockupList.join(", ")}.`);
  }
  if (manifest.rules?.clearSpace) {
    lines.push(`- Clear space: ${manifest.rules.clearSpace}.`);
  }
  if (manifest.rules?.minWidth && Object.keys(manifest.rules.minWidth).length) {
    const widths = Object.entries(manifest.rules.minWidth)
      .map(([k, v]) => `${k} ${v} px`)
      .join(", ");
    lines.push(`- Smallest on screen: ${widths}.`);
  }
  const rows = Object.entries(colourwaysResolved).map(([k, cw]) => [
    `\`${k}\``,
    cw.groundHex ? `${cw.ground} \`${cw.groundHex}\`` : "transparent / mono",
    `${cw.mark} \`${cw.markHex}\``,
    `${cw.word} \`${cw.wordHex}\``,
    cw.note ?? "",
  ]);
  if (rows.length) {
    const head = ["Colourway", "Ground", "Mark", "Wordmark", "Note"];
    const table = [
      `| ${head.join(" | ")} |`,
      `| ${head.map(() => "---").join(" | ")} |`,
      ...rows.map((r) => `| ${r.join(" | ")} |`),
    ].join("\n");
    lines.push("- Approved colourways:", "", table);
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------- createBrand()

/**
 * Validates a brand manifest (brand/brand.json) against brand-manifest-v1.json and resolves its files from `baseDir`,
 * returning a Brand object with adapters for `@angleos/ui`, `@angleos/email`, `@angleos/ui/design-md`, and print (#207).
 */
export function createBrand(manifest, options) {
  const result = validateBrandManifest(manifest);
  if (!result.valid) {
    const summary = result.errors.map((e) => `${e.path || "/"}: ${e.message}`).join("; ");
    throw new BrandManifestError(`Invalid brand manifest: ${summary}`, result.errors);
  }

  if (!options || typeof options.baseDir !== "string" || !options.baseDir.trim()) {
    throw new BrandManifestError("createBrand(manifest, { baseDir, cdnBase? }) requires a non-empty baseDir path");
  }

  let baseDirReal;
  try {
    baseDirReal = realpathSync(options.baseDir);
  } catch {
    throw new BrandManifestError(`baseDir does not exist: ${options.baseDir}`);
  }
  if (!statSync(baseDirReal).isDirectory()) {
    throw new BrandManifestError(`baseDir is not a directory: ${options.baseDir}`);
  }

  const cdnBase = options.cdnBase
    ? normalizeHttpsBase(options.cdnBase, "cdnBase")
    : `${DEFAULT_CLIENT_CDN_BASE}${manifest.slug}/`;

  const emailLogoPaths = [manifest.logos.email.light, ...(manifest.logos.email.dark ? [manifest.logos.email.dark] : [])];
  const defaultResolvedEmailUrls = options.resolvedManifest
    ? validateResolvedManifest(options.resolvedManifest, manifest.slug, emailLogoPaths)
    : null;

  // Cross-field checks: colourways reference palette or hex; email logos are in publish.public.
  const { list: resolvedPalette, byKey: paletteByKey } = resolvePalette(manifest.palette);
  const resolvedColourways = resolveColourways(manifest.colourways, paletteByKey);

  const publicPaths = manifest.publish.public;
  for (const variant of ["light", "dark"]) {
    const rel = manifest.logos.email[variant];
    if (rel && !isPublishedPath(rel, publicPaths)) {
      const path = `/logos/email/${variant}`;
      throw new BrandManifestError(
        `Email logo ${path} (${JSON.stringify(rel)}) must be covered by publish.public so it is hosted on the CDN`,
        [{ path, message: `${rel} is not covered by publish.public` }],
      );
    }
  }

  // Resolve and verify all referenced files inside baseDir.
  const themeCssPath = resolveContainedFile(baseDirReal, manifest.theme, "/theme");
  const themeCss = readFileSync(themeCssPath, "utf8");

  // Verify email raster files exist on disk.
  resolveContainedFile(baseDirReal, manifest.logos.email.light, "/logos/email/light");
  if (manifest.logos.email.dark) {
    resolveContainedFile(baseDirReal, manifest.logos.email.dark, "/logos/email/dark");
  }

  // Load SVG lockups.
  const loadedSvgs = {};
  for (const key of SVG_LOGO_KEYS) {
    const rel = manifest.logos[key];
    if (!rel) continue;
    const fullPath = resolveContainedFile(baseDirReal, rel, `/logos/${key}`);
    const svg = readFileSync(fullPath, "utf8").trim();
    loadedSvgs[key] = Object.freeze({
      path: fullPath,
      svg,
      dataUri: svgToDataUri(svg),
      alt: manifest.name,
    });
  }

  // Resolve font files.
  const resolvedFonts = Object.freeze(
    manifest.fonts.map((f, fi) => {
      const files = f.files ?? [];
      const resolvedFiles = files.map((rel, idx) =>
        resolveContainedFile(baseDirReal, rel, `/fonts/${fi}/files/${idx}`),
      );
      return Object.freeze({
        role: f.role,
        family: f.family,
        use: f.use ?? DEFAULT_FONT_USE[f.role],
        files: Object.freeze([...files]),
        resolvedFiles: Object.freeze(resolvedFiles),
        ...(f.license ? { license: f.license } : {}),
      });
    }),
  );

  const frozenManifest = Object.freeze(structuredClone(manifest));
  const publish = Object.freeze({ public: Object.freeze([...publicPaths]) });
  const themeBlocks = parseThemeBlocks(themeCss);
  const rootBlock = themeBlocks[":root"] ?? {};
  const darkBlock = themeBlocks[".dark"];

  const rulesNormalized = Object.freeze({
    ...(manifest.rules?.clearSpace ? { clearSpace: manifest.rules.clearSpace } : {}),
    minWidth: Object.freeze({ ...(manifest.rules?.minWidth ?? {}) }),
    do: Object.freeze([...(manifest.rules?.do ?? [])]),
    dont: Object.freeze([...(manifest.rules?.dont ?? [])]),
  });

  return Object.freeze({
    slug: manifest.slug,
    name: manifest.name,
    ...(manifest.url ? { url: manifest.url } : {}),
    manifest: frozenManifest,
    baseDir: baseDirReal,
    cdnBase,
    palette: resolvedPalette,
    colourways: resolvedColourways,
    fonts: resolvedFonts,
    publish,

    toUiTheme() {
      const primaryLogo = loadedSvgs.horizontal;
      const darkLogo = loadedSvgs.dark ?? loadedSvgs["mono-light"];
      return {
        themeCssPath,
        themeCss,
        themeImport: `./${manifest.theme}`,
        logo: {
          svg: primaryLogo.svg,
          dataUri: primaryLogo.dataUri,
          alt: manifest.name,
          ...(darkLogo ? { darkSvg: darkLogo.svg, darkDataUri: darkLogo.dataUri } : {}),
        },
        logos: { ...loadedSvgs },
      };
    },

    toEmailTheme(emailOptions) {
      const activeResolvedUrls =
        emailOptions && emailOptions.resolvedManifest !== undefined
          ? validateResolvedManifest(emailOptions.resolvedManifest, manifest.slug, emailLogoPaths)
          : defaultResolvedEmailUrls;
      const light = extractEmailScheme(rootBlock, {}, { r: 1, g: 1, b: 1, a: 1 }) ?? {};
      const dark = darkBlock ? extractEmailScheme(darkBlock, rootBlock, { r: 0.067, g: 0.067, b: 0.067, a: 1 }) : undefined;
      const sansFont = resolvedFonts.find((f) => f.role === "sans");
      const monoFont = resolvedFonts.find((f) => f.role === "mono");
      const fontSans =
        resolveVar("font-sans", rootBlock, {}) ??
        (sansFont ? `"${sansFont.family}", Arial, Helvetica, sans-serif` : undefined);
      const fontMono =
        resolveVar("font-mono", rootBlock, {}) ??
        (monoFont ? `"${monoFont.family}", "Courier New", Courier, monospace` : undefined);
      const themeRadius = resolveVar("radius", rootBlock, {});
      const resolveEmailUrl = (rel) => (activeResolvedUrls ? activeResolvedUrls[rel] : `${cdnBase}${rel}`);
      const emailLogo = {
        src: resolveEmailUrl(manifest.logos.email.light),
        ...(manifest.logos.email.dark ? { darkSrc: resolveEmailUrl(manifest.logos.email.dark) } : {}),
        width: manifest.logos.email.width,
        height: manifest.logos.email.height,
        alt: manifest.logos.email.alt ?? manifest.name,
      };
      return {
        name: manifest.name,
        light,
        ...(dark && Object.keys(dark).length > 0 ? { dark } : {}),
        ...(fontSans ? { fontSans } : {}),
        ...(fontMono ? { fontMono } : {}),
        ...(themeRadius ? { radius: themeRadius } : {}),
        logo: emailLogo,
        ...(manifest.url ? { url: manifest.url } : {}),
        ...(manifest.address ? { address: manifest.address } : {}),
      };
    },

    toDesignBrand() {
      const logoSection = buildClientLogoSection(manifest, resolvedColourways);
      return {
        name: manifest.name,
        ...(manifest.design?.intro ? { intro: manifest.design.intro } : {}),
        ...(manifest.design?.atmosphere ? { atmosphere: manifest.design.atmosphere } : {}),
        ...(manifest.design?.themeNames ? { themeNames: { ...manifest.design.themeNames } } : {}),
        palette: resolvedPalette.map((c) => ({
          name: c.name,
          hex: c.hex,
          role: c.role,
          token: c.token,
        })),
        fonts: resolvedFonts.map((f) => ({
          role: f.role,
          family: f.family,
          use: f.use,
        })),
        ...(logoSection ? { sections: [{ title: "The logo", body: logoSection }] } : {}),
        ...(rulesNormalized.do.length ? { do: [...rulesNormalized.do] } : {}),
        ...(rulesNormalized.dont.length ? { dont: [...rulesNormalized.dont] } : {}),
      };
    },

    toPrint() {
      const paletteRecord = Object.fromEntries(
        resolvedPalette.map((c) => [c.token, { name: c.name, hex: c.hex, role: c.role }]),
      );
      const printLogos = {};
      for (const key of SVG_LOGO_KEYS) {
        if (Object.hasOwn(loadedSvgs, key)) {
          printLogos[key] = { svg: loadedSvgs[key].svg, path: loadedSvgs[key].path };
        }
      }
      const availableLockups = Object.keys(printLogos).filter((k) => LAYOUT_LOCKUP_KEYS.has(k));
      return {
        slug: manifest.slug,
        name: manifest.name,
        ...(manifest.url ? { url: manifest.url } : {}),
        palette: paletteRecord,
        colourways: { ...resolvedColourways },
        logos: printLogos,
        logoSvg({ lockup = "horizontal", colourway } = {}) {
          if (colourway !== undefined && !Object.hasOwn(resolvedColourways, colourway)) {
            throw new BrandManifestError(
              `${manifest.name}: unapproved colourway ${JSON.stringify(colourway)} (${Object.keys(resolvedColourways).join(", ")})`,
            );
          }
          if (!LAYOUT_LOCKUP_KEYS.has(lockup) || !Object.hasOwn(printLogos, lockup)) {
            throw new BrandManifestError(
              `${manifest.name}: no lockup ${JSON.stringify(lockup)} (${availableLockups.join(", ")})`,
            );
          }
          if (colourway !== undefined && COLOURWAY_SLOT_KEYS.has(colourway)) {
            if (lockup !== "horizontal") {
              throw new BrandManifestError(
                `${manifest.name}: no SVG asset for lockup ${JSON.stringify(lockup)} in colourway ${JSON.stringify(colourway)}`,
              );
            }
            if (!Object.hasOwn(printLogos, colourway)) {
              throw new BrandManifestError(
                `${manifest.name}: no SVG asset for colourway ${JSON.stringify(colourway)}`,
              );
            }
            return printLogos[colourway].svg;
          }
          return printLogos[lockup].svg;
        },
        fonts: resolvedFonts.map((f) => ({
          role: f.role,
          family: f.family,
          files: [...f.resolvedFiles],
          ...(f.license ? { license: f.license } : {}),
        })),
        rules: {
          ...(rulesNormalized.clearSpace ? { clearSpace: rulesNormalized.clearSpace } : {}),
          minWidth: { ...rulesNormalized.minWidth },
          do: [...rulesNormalized.do],
          dont: [...rulesNormalized.dont],
        },
        motifSvg: undefined,
      };
    },
  });
}

// ---------------------------------------------------------------- angleBrand()

const citeRule = (r) => (r.page ? `${r.text.replace(/\.$/, "")} (p. ${r.page}).` : r.text);
const pickEmailColors = (colors) => Object.fromEntries(EMAIL_COLORS.map((k) => [k, colors[k]]));

/**
 * Builds the Angle brand in the exact same Brand shape as `createBrand()`, directly from `@angleos/brand`
 * (`lib/brand.js`, `lib/marks.js`, `lib/theme.js`, `fonts/`) without copying any assets.
 */
export function angleBrand() {
  const pkgRoot = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
  const themeCssPath = resolve(pkgRoot, "dist/tokens/theme.css");
  const cdnFontsPath = resolve(pkgRoot, "dist/fonts/fonts.css");

  const paletteEntries = Object.entries(palette).map(([token, c]) => ({
    token,
    name: c.name,
    hex: c.hex,
    role: c.role,
  }));
  const colourwayEntries = Object.fromEntries(
    Object.entries(colourways).map(([k, c]) => [
      k,
      { ground: c.ground, mark: c.mark, word: c.word, ...(c.note ? { note: c.note } : {}) },
    ]),
  );

  const fontFilesByRole = {
    display: fontFiles.filter((f) => f.startsWith("fonts/michroma/")),
    sans: fontFiles.filter((f) => f.startsWith("fonts/geist/Geist-")),
    mono: fontFiles.filter((f) => f.startsWith("fonts/geist/GeistMono-")),
  };
  const fontManifestEntries = Object.entries(type).map(([role, t]) => ({
    role,
    family: t.family,
    use: t.use + (t.stands_in_for ? `; stands in for ${t.stands_in_for} (p. 16)` : ""),
    files: fontFilesByRole[role],
    license: "OFL-1.1",
  }));

  const rulesDo = logoRules.do.map(citeRule);
  const rulesDont = [...logoRules.dont.map(citeRule), "Use the line motif in dense, working UI."];

  const manifest = Object.freeze({
    $schema: BRAND_MANIFEST_SCHEMA_ID,
    slug: "angle",
    name: "Angle",
    url: "https://anglehq.net",
    palette: paletteEntries,
    colourways: colourwayEntries,
    theme: "dist/tokens/theme.css",
    fonts: fontManifestEntries,
    logos: {
      horizontal: "dist/logo/svg/angle-horizontal-paper.svg",
      vertical: "dist/logo/svg/angle-vertical-paper.svg",
      icon: "dist/logo/svg/angle-icon-castleton.svg",
      wordmark: "dist/logo/svg/angle-wordmark-night.svg",
      dark: "dist/logo/svg/angle-horizontal-night.svg",
      "mono-dark": "dist/logo/svg/angle-horizontal-mono-night.svg",
      "mono-light": "dist/logo/svg/angle-horizontal-mono-white.svg",
      email: {
        light: "email/angle-email-logo-light.png",
        dark: "email/angle-email-logo-night.png",
        width: 400,
        height: 56,
        alt: "Angle",
      },
    },
    rules: {
      clearSpace: "1 cap height",
      minWidth: { ...MIN_WIDTH },
      do: rulesDo,
      dont: rulesDont,
    },
    publish: {
      public: ["email/", "fonts/", "logo/", "schemas/", "signature/"],
    },
    design: {
      themeNames: { light: "Paper", dark: "Night" },
    },
  });

  const { list: resolvedPalette, byKey: paletteByKey } = resolvePalette(paletteEntries);
  const resolvedColourways = resolveColourways(colourwayEntries, paletteByKey);
  const resolvedFonts = Object.freeze(
    fontManifestEntries.map((f) =>
      Object.freeze({
        role: f.role,
        family: f.family,
        use: f.use,
        files: Object.freeze([...f.files]),
        resolvedFiles: Object.freeze(f.files.map((rel) => resolve(pkgRoot, rel))),
        license: f.license,
      }),
    ),
  );
  const publish = Object.freeze({ public: Object.freeze([...manifest.publish.public]) });

  const makeLogoSlot = (lockup, colourway) => {
    const svg = logoSvg({ lockup, colourway, title: "Angle" });
    return Object.freeze({
      svg,
      dataUri: logoDataUri({ lockup, colourway, title: "Angle" }),
      alt: "Angle",
    });
  };

  return Object.freeze({
    slug: "angle",
    name: "Angle",
    url: "https://anglehq.net",
    manifest,
    baseDir: pkgRoot,
    cdnBase: ANGLE_CDN_BASE,
    palette: resolvedPalette,
    colourways: resolvedColourways,
    fonts: resolvedFonts,
    publish,

    toUiTheme() {
      const themeCss = readFileSync(themeCssPath, "utf8");
      const horizontal = makeLogoSlot("horizontal", "paper");
      const dark = makeLogoSlot("horizontal", "night");
      return {
        themeCssPath,
        themeCss,
        themeImport: "@angleos/brand/theme.css",
        logo: {
          svg: horizontal.svg,
          dataUri: horizontal.dataUri,
          alt: "Angle",
          darkSvg: dark.svg,
          darkDataUri: dark.dataUri,
        },
        logos: {
          horizontal,
          vertical: makeLogoSlot("vertical", "paper"),
          icon: makeLogoSlot("icon", "paper"),
          wordmark: makeLogoSlot("wordmark", "paper"),
          dark,
          "mono-dark": makeLogoSlot("horizontal", "mono-night"),
          "mono-light": makeLogoSlot("horizontal", "mono-white"),
        },
      };
    },

    toEmailTheme() {
      const fontFaceCss = readFileSync(cdnFontsPath, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").trim();
      return {
        name: "Angle",
        light: pickEmailColors(themes.paper.colors),
        dark: pickEmailColors(themes.night.colors),
        fontSans: `"${type.sans.family}", "${type.sans.family} Fallback", Arial, Helvetica, sans-serif`,
        fontMono: `"${type.mono.family}", "${type.mono.family} Fallback", "Courier New", Courier, monospace`,
        fontFaceCss,
        radius,
        logo: {
          src: `${ANGLE_CDN_BASE}email/angle-email-logo-light.png`,
          darkSrc: `${ANGLE_CDN_BASE}email/angle-email-logo-night.png`,
          width: 400,
          height: 56,
          alt: "Angle",
        },
        url: "https://anglehq.net",
      };
    },

    toDesignBrand() {
      return angleDesignBrand();
    },

    toPrint() {
      const paletteRecord = Object.fromEntries(
        resolvedPalette.map((c) => [c.token, { name: c.name, hex: c.hex, role: c.role }]),
      );
      const printLogos = {
        horizontal: { svg: logoSvg({ lockup: "horizontal", colourway: "paper", title: "Angle" }) },
        vertical: { svg: logoSvg({ lockup: "vertical", colourway: "paper", title: "Angle" }) },
        icon: { svg: logoSvg({ lockup: "icon", colourway: "paper", title: "Angle" }) },
        wordmark: { svg: logoSvg({ lockup: "wordmark", colourway: "paper", title: "Angle" }) },
        dark: { svg: logoSvg({ lockup: "horizontal", colourway: "night", title: "Angle" }) },
        "mono-dark": { svg: logoSvg({ lockup: "horizontal", colourway: "mono-night", title: "Angle" }) },
        "mono-light": { svg: logoSvg({ lockup: "horizontal", colourway: "mono-white", title: "Angle" }) },
      };
      return {
        slug: "angle",
        name: "Angle",
        url: "https://anglehq.net",
        palette: paletteRecord,
        colourways: { ...resolvedColourways },
        logos: printLogos,
        logoSvg({ lockup = "horizontal", colourway = "night" } = {}) {
          if (!Object.hasOwn(resolvedColourways, colourway)) {
            throw new BrandManifestError(
              `Angle: unapproved colourway ${JSON.stringify(colourway)} (${Object.keys(resolvedColourways).join(", ")})`,
            );
          }
          if (!Object.hasOwn(lockups, lockup)) {
            throw new BrandManifestError(
              `Angle: no lockup ${JSON.stringify(lockup)} (${Object.keys(lockups).join(", ")})`,
            );
          }
          return logoSvg({ lockup, colourway, title: "Angle" });
        },
        fonts: resolvedFonts.map((f) => ({
          role: f.role,
          family: f.family,
          files: [...f.resolvedFiles],
          license: f.license,
        })),
        rules: {
          clearSpace: "1 cap height",
          minWidth: { ...MIN_WIDTH },
          do: [...rulesDo],
          dont: [...rulesDont],
        },
        motifSvg,
      };
    },
  });
}
