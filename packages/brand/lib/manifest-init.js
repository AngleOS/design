// @angleos/brand/manifest/init: scaffold an empty, commented client brand/ folder or draft one from a website
// (--from-url). Lives in its own optional subpath so apps importing @angleos/brand or @angleos/brand/manifest never
// load CLI or website-extraction code. Zero runtime dependencies (Node built-ins only; optional @resvg/resvg-js for
// SVG-to-PNG email header rendering when installed).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { scale } from "./brand.js";
import { BRAND_MANIFEST_SCHEMA_ID, createBrand, validateBrandManifest } from "./manifest.js";

export const USER_AGENT = "angle-brand (+https://github.com/AngleOS/design)";
const MAX_STYLESHEETS = 8;
const MAX_ASSET_BYTES = 5 * 1024 * 1024;
const MAX_LICENSE_BYTES = 128 * 1024;
const DEFAULT_TIMEOUT_MS = 15_000;
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MANIFEST_URL_RE = /^https:\/\/[^\s]+$/;

// Well-known open-licensed web font families (OFL-1.1, Apache-2.0, UFL-1.0) that may be copied into brand/fonts/.
const OPEN_FONT_LICENSES = new Map([
  ["inter", "OFL-1.1"],
  ["inter tight", "OFL-1.1"],
  ["geist", "OFL-1.1"],
  ["geist mono", "OFL-1.1"],
  ["ibm plex sans", "OFL-1.1"],
  ["ibm plex serif", "OFL-1.1"],
  ["ibm plex mono", "OFL-1.1"],
  ["plus jakarta sans", "OFL-1.1"],
  ["dm sans", "OFL-1.1"],
  ["dm serif display", "OFL-1.1"],
  ["dm mono", "OFL-1.1"],
  ["space grotesk", "OFL-1.1"],
  ["space mono", "OFL-1.1"],
  ["work sans", "OFL-1.1"],
  ["source sans 3", "OFL-1.1"],
  ["source sans pro", "OFL-1.1"],
  ["source serif 4", "OFL-1.1"],
  ["source serif pro", "OFL-1.1"],
  ["source code pro", "OFL-1.1"],
  ["fira sans", "OFL-1.1"],
  ["fira code", "OFL-1.1"],
  ["fira mono", "OFL-1.1"],
  ["jetbrains mono", "OFL-1.1"],
  ["lato", "OFL-1.1"],
  ["montserrat", "OFL-1.1"],
  ["poppins", "OFL-1.1"],
  ["nunito", "OFL-1.1"],
  ["nunito sans", "OFL-1.1"],
  ["lora", "OFL-1.1"],
  ["merriweather", "OFL-1.1"],
  ["playfair display", "OFL-1.1"],
  ["instrument serif", "OFL-1.1"],
  ["instrument sans", "OFL-1.1"],
  ["fraunces", "OFL-1.1"],
  ["manrope", "OFL-1.1"],
  ["outfit", "OFL-1.1"],
  ["sora", "OFL-1.1"],
  ["rubik", "OFL-1.1"],
  ["archivo", "OFL-1.1"],
  ["barlow", "OFL-1.1"],
  ["public sans", "OFL-1.1"],
  ["atkinson hyperlegible", "OFL-1.1"],
  ["libre baskerville", "OFL-1.1"],
  ["eb garamond", "OFL-1.1"],
  ["bitter", "OFL-1.1"],
  ["newsreader", "OFL-1.1"],
  ["jost", "OFL-1.1"],
  ["michroma", "OFL-1.1"],
  ["raleway", "OFL-1.1"],
  ["oswald", "OFL-1.1"],
  ["mulish", "OFL-1.1"],
  ["karla", "OFL-1.1"],
  ["figtree", "OFL-1.1"],
  ["bricolage grotesque", "OFL-1.1"],
  ["syne", "OFL-1.1"],
  ["inconsolata", "OFL-1.1"],
  ["roboto", "Apache-2.0"],
  ["roboto mono", "Apache-2.0"],
  ["roboto slab", "Apache-2.0"],
  ["open sans", "OFL-1.1"],
  ["noto sans", "OFL-1.1"],
  ["noto serif", "OFL-1.1"],
  ["noto sans mono", "OFL-1.1"],
  ["arimo", "Apache-2.0"],
  ["tinos", "Apache-2.0"],
  ["cousine", "Apache-2.0"],
  ["ubuntu", "UFL-1.0"],
  ["ubuntu mono", "UFL-1.0"],
]);

const OPEN_FONT_MATCHES = [
  [/helvetica|arial|graphik|söhne|soehne|sf pro|san francisco|segoe|suisse|untitled sans|aktiv/i, "Inter"],
  [/circular|gt walsheim|cera|averta|sofia pro|product sans|google sans/i, "DM Sans"],
  [/proxima nova|gotham|brandon/i, "Montserrat"],
  [/futura|avenir|century gothic|twentieth century/i, "Jost"],
  [/gt america|founders grotesk|neue haas|aeonik|basis grotesque|apercu/i, "Inter Tight"],
  [/garamond|caslon|tiempos|georgia|times|freight text|lyon/i, "EB Garamond"],
  [/sf mono|menlo|consolas|monaco|operator mono|dank mono|berkeley mono/i, "JetBrains Mono"],
];

const GENERIC_FONT_FAMILIES = new Set([
  "inherit",
  "initial",
  "unset",
  "revert",
  "system-ui",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "sans-serif",
  "serif",
  "monospace",
  "cursive",
  "fantasy",
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "arial",
  "helvetica",
  "helvetica neue",
  "times new roman",
  "courier new",
]);

const NAMED_COLORS = {
  white: "#FFFFFF",
  black: "#000000",
  red: "#FF0000",
  green: "#008000",
  blue: "#0000FF",
  navy: "#000080",
  teal: "#008080",
  maroon: "#800000",
  purple: "#800080",
  olive: "#808000",
  orange: "#FFA500",
  crimson: "#DC143C",
  coral: "#FF7F50",
  indigo: "#4B0082",
  gold: "#FFD700",
  slate: "#708090",
};

const MONO_RE = /mono|code|consol|courier/i;
const SERIF_RE = /serif|garamond|baskerville|merriweather|lora|playfair|fraunces|bitter|newsreader|georgia|times|palatino|caslon|tinos/i;

// ---------------------------------------------------------------- helpers: slugs, entities, colours, contrast

export function slugifyBrand(raw) {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/, "");
  return cleaned && SLUG_RE.test(cleaned) ? cleaned : "client-brand";
}

export function openFontMatch(family) {
  return OPEN_FONT_MATCHES.find(([re]) => re.test(family))?.[1];
}

export function openFontLicense(family) {
  return OPEN_FONT_LICENSES.get(String(family ?? "").trim().toLowerCase());
}

function decodeHtmlEntities(str) {
  return String(str ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&nbsp;/g, " ");
}

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const STRICT_NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const parseNum = (s) => (STRICT_NUM.test(s) && Number.isFinite(Number(s)) ? Number(s) : undefined);

function hexToRgb(hex) {
  const m = String(hex).match(/^#([0-9a-f]{6})$/i);
  if (!m) return [0, 0, 0];
  const d = m[1];
  return [parseInt(d.slice(0, 2), 16), parseInt(d.slice(2, 4), 16), parseInt(d.slice(4, 6), 16)];
}

function rgbToHex(r, g, b) {
  const byte = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0").toUpperCase();
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

export function hexToHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

export function hslToHex(hDeg, s, l) {
  const h = ((hDeg % 360) + 360) % 360;
  const cs = clamp01(s);
  const cl = clamp01(l);
  const c = (1 - Math.abs(2 * cl - 1)) * cs;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = cl - c / 2;
  const [r1, g1, b1] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}

function linearToSrgb(c) {
  const clamped = clamp01(c);
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function oklchToHex(L, C, hueDeg) {
  const rad = (hueDeg * Math.PI) / 180;
  const okA = C * Math.cos(rad);
  const okB = C * Math.sin(rad);
  const l_ = L + 0.3963377774 * okA + 0.2158037573 * okB;
  const m_ = L - 0.1055613458 * okA - 0.0638541728 * okB;
  const s_ = L - 0.0894841775 * okA - 1.291485548 * okB;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  const linR = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const linG = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const linB = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return rgbToHex(linearToSrgb(linR) * 255, linearToSrgb(linG) * 255, linearToSrgb(linB) * 255);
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

function resolveCssVars(value, props) {
  let out = String(value ?? "");
  for (let depth = 0; depth < 6 && out.includes("var("); depth++) {
    out = out.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (_, name, fallback) => props[name] ?? fallback ?? "");
  }
  return out;
}

/** Parses a CSS colour (hex, rgb/rgba, hsl/hsla, oklch, basic named) into `#RRGGBB`, or `undefined`. */
export function parseCssColorToHex(value, props = {}) {
  const raw = resolveCssVars(value, props).trim().replace(/\s*!important$/i, "").trim();
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower === "transparent" || lower === "none" || lower === "currentcolor" || lower === "inherit") return undefined;
  if (Object.hasOwn(NAMED_COLORS, lower)) return NAMED_COLORS[lower];

  const hex = lower.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    const d = hex[1];
    if (d.length === 3 || d.length === 4) {
      if (d.length === 4 && parseInt(d[3] + d[3], 16) < 128) return undefined;
      return `#${d[0]}${d[0]}${d[1]}${d[1]}${d[2]}${d[2]}`.toUpperCase();
    }
    if (d.length === 8 && parseInt(d.slice(6, 8), 16) < 128) return undefined;
    return `#${d.slice(0, 6)}`.toUpperCase();
  }

  const oklch = raw.match(/^oklch\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/)]+)(?:\s*\/\s*([^)]+))?\s*\)$/i);
  if (oklch) {
    const L = oklch[1].endsWith("%") ? (parseNum(oklch[1].slice(0, -1)) ?? NaN) / 100 : (parseNum(oklch[1]) ?? NaN);
    const C = oklch[2].endsWith("%") ? ((parseNum(oklch[2].slice(0, -1)) ?? NaN) / 100) * 0.4 : (parseNum(oklch[2]) ?? NaN);
    const H = parseHue(oklch[3]);
    if (!Number.isFinite(L) || !Number.isFinite(C) || H === undefined) return undefined;
    return oklchToHex(clamp01(L), Math.max(0, C), H);
  }

  const rgbMatch = raw.match(/^rgba?\(\s*([^)]+)\s*\)$/i);
  if (rgbMatch) {
    const [channelsPart = "", alphaPart] = rgbMatch[1].split("/");
    const parts = channelsPart.trim().split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) return undefined;
    const alphaRaw = alphaPart ?? parts[3];
    if (alphaRaw !== undefined) {
      const a = alphaRaw.endsWith("%") ? (parseNum(alphaRaw.slice(0, -1)) ?? 100) / 100 : (parseNum(alphaRaw) ?? 1);
      if (a < 0.5) return undefined;
    }
    const ch = (p) => (p.endsWith("%") ? (parseNum(p.slice(0, -1)) ?? NaN) * 2.55 : (parseNum(p) ?? NaN));
    const r = ch(parts[0]);
    const g = ch(parts[1]);
    const b = ch(parts[2]);
    if (![r, g, b].every(Number.isFinite)) return undefined;
    return rgbToHex(r, g, b);
  }

  const hslMatch = raw.match(/^hsla?\(\s*([^)]+)\s*\)$/i);
  if (hslMatch) {
    const [channelsPart = "", alphaPart] = hslMatch[1].split("/");
    const parts = channelsPart.trim().split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) return undefined;
    const alphaRaw = alphaPart ?? parts[3];
    if (alphaRaw !== undefined) {
      const a = alphaRaw.endsWith("%") ? (parseNum(alphaRaw.slice(0, -1)) ?? 100) / 100 : (parseNum(alphaRaw) ?? 1);
      if (a < 0.5) return undefined;
    }
    const h = parseHue(parts[0]);
    const s = parseNum(parts[1].replace(/%$/, ""));
    const l = parseNum(parts[2].replace(/%$/, ""));
    if (h === undefined || s === undefined || l === undefined) return undefined;
    return hslToHex(h, s / 100, l / 100);
  }

  return undefined;
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

function blendHex(fgHex, bgHex, alpha) {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  return rgbToHex(
    fg[0] * alpha + bg[0] * (1 - alpha),
    fg[1] * alpha + bg[1] * (1 - alpha),
    fg[2] * alpha + bg[2] * (1 - alpha),
  );
}

function isColourful(hex) {
  const [, s, l] = hexToHsl(hex);
  return s >= 0.25 && l >= 0.1 && l <= 0.9;
}

/** Adjusts `fgHex`'s lightness away from `bgHex` until `contrastRatio(result, bgHex) >= minRatio`. */
function ensureContrast(fgHex, bgHex, minRatio = 4.5, tintAlpha) {
  const passes = (candidate) => {
    if (contrastRatio(candidate, bgHex) < minRatio) return false;
    if (tintAlpha !== undefined) {
      const tintedBg = blendHex(candidate, bgHex, tintAlpha);
      if (contrastRatio(candidate, tintedBg) < minRatio) return false;
    }
    return true;
  };
  if (passes(fgHex)) return fgHex;

  const [h, s, l0] = hexToHsl(fgHex);
  const bgLum = luminance(bgHex);
  const goDarker = bgLum > 0.18;

  let lo = goDarker ? 0 : l0;
  let hi = goDarker ? l0 : 1;
  let best = goDarker ? "#000000" : "#FFFFFF";
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const cand = hslToHex(h, s, mid);
    if (passes(cand)) {
      best = cand;
      if (goDarker) lo = mid;
      else hi = mid;
    } else if (goDarker) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return passes(best) ? best : contrastRatio("#000000", bgHex) >= contrastRatio("#FFFFFF", bgHex) ? "#000000" : "#FFFFFF";
}

function bestTextOn(bgHex) {
  return contrastRatio("#FFFFFF", bgHex) >= contrastRatio("#111111", bgHex) ? "#FFFFFF" : "#111111";
}

// ---------------------------------------------------------------- pure-JS PNG encoder & image dimension reader

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBytes, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/**
 * Encodes a clean placeholder email header PNG (transparent background, brand-coloured square mark on the left and a
 * wordmark placeholder bar on the right) using built-in zlib, with zero external dependencies.
 */
export function encodePlaceholderEmailPng({ width = 320, height = 80, accentHex = "#262626", inkHex = "#111111" } = {}) {
  const [ar, ag, ab] = hexToRgb(accentHex);
  const [ir, ig, ib] = hexToRgb(inkHex);
  const rowLen = 1 + width * 4;
  const raw = Buffer.alloc(rowLen * height);

  const pad = Math.max(4, Math.floor(height * 0.15));
  const markSize = height - pad * 2;
  const markX0 = pad;
  const markX1 = markX0 + markSize;
  const barX0 = markX1 + Math.max(8, Math.floor(height * 0.2));
  const barX1 = width - pad;
  const barY0 = Math.floor(height * 0.34);
  const barY1 = Math.floor(height * 0.66);

  for (let y = 0; y < height; y++) {
    const rowStart = y * rowLen;
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      if (x >= markX0 && x < markX1 && y >= pad && y < pad + markSize) {
        raw[px] = ar;
        raw[px + 1] = ag;
        raw[px + 2] = ab;
        raw[px + 3] = 255;
      } else if (x >= barX0 && x < barX1 && y >= barY0 && y < barY1) {
        raw[px] = ir;
        raw[px + 1] = ig;
        raw[px + 2] = ib;
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", deflateSync(raw)), pngChunk("IEND", Buffer.alloc(0))]);
}

function isPngBytes(bytes) {
  return bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function isJpegBytes(bytes) {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function readPngDimensions(bytes) {
  if (!isPngBytes(bytes)) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  return width > 0 && height > 0 ? { width, height } : undefined;
}

function readJpegDimensions(bytes) {
  if (!isJpegBytes(bytes)) return undefined;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = bytes[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) break;
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2) break;
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      return width > 0 && height > 0 ? { width, height } : undefined;
    }
    i += 2 + len;
  }
  return undefined;
}

function readSvgDimensions(svg) {
  const open = svg.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  const attrs = parseTagAttributes(open);
  if (attrs.viewbox) {
    const parts = attrs.viewbox.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) return { width: parts[2], height: parts[3] };
  }
  const w = parseFloat(attrs.width ?? "");
  const h = parseFloat(attrs.height ?? "");
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) return { width: w, height: h };
  return undefined;
}

function scaleEmailDimensions(natural, maxW = 200, maxH = 56) {
  if (!natural || natural.width <= 0 || natural.height <= 0) return { width: 160, height: 40 };
  const scale = Math.min(1, maxW / natural.width, maxH / natural.height);
  return {
    width: Math.max(1, Math.min(1200, Math.round(natural.width * scale))),
    height: Math.max(1, Math.min(600, Math.round(natural.height * scale))),
  };
}

async function defaultRasterizeSvg(svg, targetWidth) {
  try {
    const pkgName = "@resvg/resvg-js";
    const { Resvg } = await import(pkgName);
    const resvg = new Resvg(svg, { fitTo: { mode: "width", value: Math.max(32, Math.round(targetWidth)) } });
    return Buffer.from(resvg.render().asPng());
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------- robots.txt & polite fetching

/** Whether `robots.txt` allows `angle-brand` to read `path` (agent-specific rules beat `*`; longest path wins). */
export function permitsRobots(robots, path) {
  const groups = [];
  let inAgents = false;
  for (const line of String(robots ?? "").split(/\r?\n/)) {
    const [, key = "", value = ""] = line.replace(/#.*/, "").trim().match(/^([\w-]+)\s*:\s*(.*)$/) ?? [];
    const field = key.toLowerCase();
    if (field === "user-agent") {
      if (!inAgents) groups.push({ agents: [], rules: [] });
      groups[groups.length - 1].agents.push(value.toLowerCase());
    } else if ((field === "allow" || field === "disallow") && groups.length && value) {
      groups[groups.length - 1].rules.push({ allow: field === "allow", path: value });
    }
    if (key) inAgents = field === "user-agent";
  }
  const group = groups.find((g) => g.agents.includes("angle-brand")) ?? groups.find((g) => g.agents.includes("*"));
  const matching = (group?.rules ?? []).filter((r) => robotsPattern(r.path).test(path));
  const longest = matching.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return longest?.allow ?? true;
}

const robotsPattern = (path) =>
  new RegExp(`^${path.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\?\$$/, "$")}`);

async function politeFetch(fetchFn, url, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const parsed = new URL(String(url));
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(parsed.href, {
      headers: { "user-agent": USER_AGENT },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readBoundedBytes(response, maxBytes = MAX_ASSET_BYTES) {
  const contentLength = Number(response.headers?.get?.("content-length") ?? 0);
  if (contentLength > maxBytes) return undefined;
  const buf = new Uint8Array(await response.arrayBuffer());
  if (buf.byteLength > maxBytes) return undefined;
  return buf;
}

// ---------------------------------------------------------------- HTML & CSS extraction

function parseTagAttributes(tag) {
  const pairs = [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)];
  return Object.fromEntries(pairs.map((m) => [m[1].toLowerCase(), decodeHtmlEntities(m[2] ?? m[3] ?? m[4])]));
}

function findTags(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map((m) => ({
    attrs: parseTagAttributes(m[0]),
    raw: m[0],
    index: m.index ?? 0,
  }));
}

function normalizeSingleLine(raw, maxLength = 120) {
  const cleaned = String(raw ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength)
    .trim();
  return cleaned || undefined;
}

function normalizeManifestUrl(raw) {
  if (typeof raw !== "string") return undefined;
  return raw.length <= 256 && MANIFEST_URL_RE.test(raw) ? raw : undefined;
}

function safeDecodeURIComponent(str) {
  try {
    return decodeURIComponent(str);
  } catch {
    return undefined;
  }
}

function extractSiteName(html, pageUrl) {
  const metas = findTags(html, "meta").map((t) => t.attrs);
  const ogSite = normalizeSingleLine(
    metas.find((m) => m.property?.toLowerCase() === "og:site_name" && m.content?.trim())?.content,
    120,
  );
  if (ogSite) return ogSite;
  const appName = normalizeSingleLine(
    metas.find((m) => m.name?.toLowerCase() === "application-name" && m.content?.trim())?.content,
    120,
  );
  if (appName) return appName;

  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    const cleanTitle = normalizeSingleLine(decodeHtmlEntities(titleMatch[1]), 400);
    if (cleanTitle) {
      const parts = cleanTitle.split(/\s+[|—–·-]\s+/).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1) {
        const picked = /^(home|welcome|index)$/i.test(parts[0]) ? parts[parts.length - 1] : parts[0];
        const normalizedPicked = normalizeSingleLine(picked, 120);
        if (normalizedPicked) return normalizedPicked;
      }
      return normalizeSingleLine(cleanTitle, 120);
    }
  }

  const host = pageUrl.hostname.replace(/^www\./i, "");
  if (host && !/^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(host)) {
    const base = host.split(".")[0];
    return normalizeSingleLine(base.replace(/(^|[-_])\w/g, (s) => s.toUpperCase()).replace(/[-_]/g, " "), 120);
  }
  return undefined;
}

/** Strips dark-mode blocks so light/default CSS custom properties are preferred for the primary ground/accent. */
function stripDarkBlocks(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/@media\s*\([^)]*prefers-color-scheme\s*:\s*dark[^)]*\)\s*\{(?:[^{}]*|\{[^{}]*\})*\}/gi, "")
    .replace(/(?:^|[},;\s])(?:\.dark|\[data-theme\s*=\s*["']?dark["']?\])[^{]*\{[^{}]*\}/gi, "");
}

function extractCustomProperties(css) {
  const cleaned = stripDarkBlocks(css);
  const props = {};
  for (const [, name, value] of cleaned.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) {
    if (!Object.hasOwn(props, name)) props[name] = value.trim();
  }
  return props;
}

function sanitizeSvg(svg) {
  let clean = svg
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\b(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, "")
    .trim();
  if (!/\bxmlns\s*=/i.test(clean.match(/<svg\b[^>]*>/i)?.[0] ?? "")) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return clean;
}

function decodeDataUri(uri) {
  const m = String(uri ?? "").match(/^data:([^;,]+)?(?:;(base64))?,([\s\S]*)$/i);
  if (!m) return undefined;
  const mime = (m[1] ?? "").toLowerCase();
  const isBase64 = Boolean(m[2]);
  let data;
  if (isBase64) {
    data = Buffer.from(m[3], "base64");
  } else {
    const decoded = safeDecodeURIComponent(m[3]);
    if (decoded === undefined) return undefined;
    data = Buffer.from(decoded, "utf8");
  }
  return { mime, bytes: new Uint8Array(data) };
}

function classifyLogoBytes(bytes, mimeHint = "") {
  if (isPngBytes(bytes)) return { kind: "png", bytes };
  if (isJpegBytes(bytes)) return { kind: "jpeg", bytes };
  const text = new TextDecoder().decode(bytes);
  if (/<svg[\s>]/i.test(text) || mimeHint.includes("svg")) {
    const start = text.search(/<svg[\s>]/i);
    const end = text.lastIndexOf("</svg>");
    if (start !== -1 && end !== -1) {
      return { kind: "svg", svg: sanitizeSvg(text.slice(start, end + 6)) };
    }
  }
  return undefined;
}

async function fetchLogoCandidate(candidate, pageUrl, fetchFn, timeoutMs) {
  if (candidate.svg) return { kind: "svg", svg: sanitizeSvg(candidate.svg), from: candidate.from };
  const src = candidate.src?.trim();
  if (!src) return undefined;
  if (src.startsWith("data:")) {
    const decoded = decodeDataUri(src);
    if (!decoded) return undefined;
    const classified = classifyLogoBytes(decoded.bytes, decoded.mime);
    return classified ? { ...classified, from: candidate.from } : undefined;
  }
  let target;
  try {
    target = new URL(src, pageUrl);
  } catch {
    return undefined;
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return undefined;
  const resp = await politeFetch(fetchFn, target, timeoutMs).catch(() => undefined);
  if (!resp?.ok) return undefined;
  const bytes = await readBoundedBytes(resp);
  if (!bytes) return undefined;
  const mime = resp.headers?.get?.("content-type") ?? "";
  const classified = classifyLogoBytes(bytes, mime);
  return classified ? { ...classified, from: candidate.from, url: target.href } : undefined;
}

async function extractLogos(html, links, pageUrl, fetchFn, timeoutMs) {
  const headerRegions = [
    ...(html.match(/<header\b[\s\S]*?<\/header>/gi) ?? []),
    ...(html.match(/<nav\b[\s\S]*?<\/nav>/gi) ?? []),
  ];
  const headerHtml = headerRegions[0] ?? "";
  const saysLogo = (region, at) => /logo|brand|home/i.test(region.slice(Math.max(0, at - 300), region.indexOf(">", at) + 1));

  const headerCandidates = [];
  for (const region of headerRegions.slice(0, 2)) {
    const isHeader = /^<header\b/i.test(region);
    for (const m of region.matchAll(/<svg\b[\s\S]*?<\/svg>/gi)) {
      if (/<use\b/i.test(m[0])) continue;
      const at = m.index ?? 0;
      if (!isHeader && !saysLogo(region, at)) continue;
      headerCandidates.push({ priority: saysLogo(region, at) ? 0 : 1, at, svg: m[0], from: "header SVG" });
    }
    for (const m of region.matchAll(/<img\b[^>]*>/gi)) {
      const attrs = parseTagAttributes(m[0]);
      const src = attrs.src ?? "";
      const at = m.index ?? 0;
      if (/\.svg(?:[?#]|$)/i.test(src) || /^data:image\/svg\+xml/i.test(src)) {
        if (!isHeader && !saysLogo(region, at) && !/logo|brand/i.test(attrs.alt ?? "")) continue;
        headerCandidates.push({ priority: saysLogo(region, at) || /logo|brand/i.test(attrs.alt ?? "") ? 0 : 1, at, src, from: "header SVG" });
      }
    }
  }
  headerCandidates.sort((a, b) => a.priority - b.priority || a.at - b.at);

  const svgIcons = links
    .filter((l) => /\bicon\b/i.test(l.rel ?? "") && (/\.svg(?:[?#]|$)/i.test(l.href ?? "") || l.type === "image/svg+xml" || /^data:image\/svg\+xml/i.test(l.href ?? "")))
    .map((l) => ({ src: l.href, from: "icon" }));

  const rasterIcons = links
    .filter((l) => /\bicon\b/i.test(l.rel ?? "") && !/apple-touch-icon/i.test(l.rel ?? "") && /\.(?:png|jpe?g)(?:[?#]|$)/i.test(l.href ?? ""))
    .map((l) => ({ src: l.href, from: "icon" }));

  const touchIcons = links
    .filter((l) => /apple-touch-icon/i.test(l.rel ?? "") && l.href)
    .map((l) => ({ src: l.href, from: "apple-touch-icon" }));

  const ogImages = findTags(html, "meta")
    .map((t) => t.attrs)
    .filter((m) => /^(?:og:image|og:image:url|twitter:image)$/i.test(m.property ?? m.name ?? "") && m.content)
    .map((m) => ({ src: m.content, from: "og:image" }));

  const ordered = [...headerCandidates, ...svgIcons, ...rasterIcons, ...touchIcons, ...ogImages];
  let primary;
  for (const cand of ordered) {
    primary = await fetchLogoCandidate(cand, pageUrl, fetchFn, timeoutMs);
    if (primary) break;
  }

  // If primary came from header SVG, also try grabbing a separate SVG icon for logos.icon.
  let iconSvg;
  if (primary?.kind === "svg" && primary.from === "header SVG" && svgIcons.length) {
    for (const cand of svgIcons) {
      const found = await fetchLogoCandidate(cand, pageUrl, fetchFn, timeoutMs);
      if (found?.kind === "svg" && found.svg !== primary.svg) {
        iconSvg = found;
        break;
      }
    }
  }

  return { primary, iconSvg, headerHtml };
}

function extractAccent(html, links, props, svgText) {
  // Prefer explicit brand/primary/accent CSS custom properties, ignoring foreground/surface/border tokens.
  const namedProps = Object.entries(props)
    .filter(([name]) => /(?:brand|primary|accent)/i.test(name) && !/(?:foreground|fg|bg|background|surface|muted|border|ring|subtle)/i.test(name))
    .map(([, value]) => value);

  const metas = findTags(html, "meta")
    .map((t) => t.attrs)
    .filter((m) => /^(?:theme-color|msapplication-tilecolor)$/i.test(m.name ?? ""))
    .map((m) => m.content ?? "");

  const maskIcons = links
    .filter((l) => /mask-icon/i.test(l.rel ?? "") && l.color)
    .map((l) => l.color);

  const svgColors = [];
  if (svgText) {
    for (const m of svgText.matchAll(/(?:fill|stroke|stop-color)\s*[=:]\s*["']?(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\))/gi)) {
      svgColors.push(m[1]);
    }
  }
  const counts = new Map();
  for (const raw of svgColors) {
    const hex = parseCssColorToHex(raw, props);
    if (hex) counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  const svgByFrequency = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);

  for (const raw of [...namedProps, ...metas, ...maskIcons, ...svgByFrequency]) {
    const hex = parseCssColorToHex(raw, props);
    if (hex && isColourful(hex)) return hex;
  }
  return undefined;
}

function extractGround(html, css, props) {
  const cleanedCss = stripDarkBlocks(css);
  const namedProps = Object.entries(props)
    .filter(([name]) => /^--(?:color-)?(?:background|bg|canvas|surface|ground)$/i.test(name))
    .map(([, v]) => v);

  const inlineStyles = [...html.matchAll(/<(?:html|body)\b[^>]*\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)]
    .map((m) => (m[1] ?? m[2] ?? "").match(/background(?:-color)?\s*:\s*([^;]+)/i)?.[1] ?? "")
    .filter(Boolean);

  const bodyRules = [...cleanedCss.matchAll(/(?:^|[},\s])(?:html|body)\s*\{([^}]*)\}/gi)]
    .map((m) => m[1].match(/background(?:-color)?\s*:\s*([^;]+)/i)?.[1] ?? "")
    .filter(Boolean);

  for (const raw of [...namedProps, ...inlineStyles, ...bodyRules]) {
    const hex = parseCssColorToHex(raw, props);
    if (hex) {
      const mode = contrastRatio(hex, "#000000") > contrastRatio(hex, "#FFFFFF") ? "light" : "dark";
      return { mode, hex };
    }
  }
  return undefined;
}

function normalizeFontFamilyName(raw) {
  const stripped = String(raw ?? "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^__(.+?)_[0-9a-f]{6}$/i, "$1")
    .replace(/_/g, " ");
  const cleaned = normalizeSingleLine(stripped, 120);
  if (!cleaned || GENERIC_FONT_FAMILIES.has(cleaned.toLowerCase())) return undefined;
  if (cleaned === cleaned.toLowerCase()) return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
  return cleaned;
}

function inferFontRole(family, hintRole) {
  if (hintRole) return hintRole;
  if (MONO_RE.test(family)) return "mono";
  if (SERIF_RE.test(family)) return "serif";
  return "sans";
}

function unicodeRangeCoversLatin(rangeStr) {
  if (!rangeStr) return true;
  for (const token of rangeStr.split(",")) {
    const m = token.trim().match(/^U\+([0-9a-f?]+)(?:-([0-9a-f]+))?$/i);
    if (!m) continue;
    const start = parseInt(m[1].replace(/\?/g, "0"), 16);
    const end = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "f"), 16);
    if (Number.isFinite(start) && Number.isFinite(end) && start <= 0x0041 && end >= 0x007a) {
      return true;
    }
  }
  return false;
}

function detectOpenLicenseText(text) {
  if (/SIL Open Font License/i.test(text) || /\bOFL\b/.test(text)) return "OFL-1.1";
  if (/Apache License/i.test(text)) return "Apache-2.0";
  return undefined;
}

function parseFontFaces(css, baseUrl) {
  const faces = [];
  const regex = /(\/\*[\s\S]*?\*\/\s*)?@font-face\s*\{([^}]*)\}/gi;
  for (const m of css.matchAll(regex)) {
    const comment = m[1] ?? "";
    const body = m[2] ?? "";
    const famRaw = body.match(/font-family\s*:\s*([^;]+)/i)?.[1];
    const family = normalizeFontFamilyName(famRaw);
    if (!family) continue;
    const rawWeight = Number(body.match(/font-weight\s*:\s*(\d+)/i)?.[1] ?? 400);
    const weight = Number.isInteger(rawWeight) && rawWeight >= 1 && rawWeight <= 1000 ? rawWeight : 400;
    const style = (body.match(/font-style\s*:\s*(\w+)/i)?.[1] ?? "normal").toLowerCase();
    const unicodeRange = body.match(/unicode-range\s*:\s*([^;]+)/i)?.[1]?.trim();
    const urls = [...body.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)]
      .map((u) => u[1].trim())
      .filter((u) => /\.(?:woff2|woff|ttf|otf)(?:[?#]|$)/i.test(u));
    // Prefer woff2 over ttf/otf/woff.
    urls.sort((a, b) => {
      const rank = (u) => (/\.woff2/i.test(u) ? 0 : /\.ttf/i.test(u) ? 1 : /\.otf/i.test(u) ? 2 : 3);
      return rank(a) - rank(b);
    });
    let srcUrl;
    if (urls[0]) {
      try {
        srcUrl = new URL(urls[0], baseUrl).href;
      } catch {
        srcUrl = undefined;
      }
    }
    let commentLicense = detectOpenLicenseText(comment);
    if (!commentLicense && /\bMIT\b/.test(comment)) commentLicense = "MIT";
    faces.push({ family, weight, style, unicodeRange, srcUrl, commentLicense });
  }
  return faces;
}

async function extractFonts(html, links, sheetsWithBase, props, pageUrl, fetchFn, timeoutMs) {
  const allCss = sheetsWithBase.map((s) => s.css).join("\n");
  const allFaces = sheetsWithBase.flatMap((s) => parseFontFaces(s.css, s.baseUrl));

  // 1. Collect Google Fonts (or local css2?family=...) declarations.
  const googleFamilySet = new Set();
  const googleCssUrls = new Set();
  const linkAndImportUrls = [
    ...links.filter((l) => /\bstylesheet\b/i.test(l.rel ?? "") && l.href).map((l) => l.href),
    ...[...allCss.matchAll(/@import\s+(?:url\()?["']?([^"')\s]+)["']?\)?/gi)].map((m) => m[1]),
  ];
  for (const href of linkAndImportUrls) {
    let resolved;
    try {
      resolved = new URL(href, pageUrl);
    } catch {
      continue;
    }
    if (/fonts\.googleapis\.com\/css2?/i.test(resolved.href) || /\/css2?\?.*family=/i.test(resolved.href)) {
      googleCssUrls.add(resolved.href);
      for (const m of resolved.search.matchAll(/family=([^&]+)/gi)) {
        const decoded = safeDecodeURIComponent(m[1].replace(/\+/g, " "));
        if (!decoded) continue;
        const famRaw = decoded.split(":")[0];
        const fam = normalizeFontFamilyName(famRaw);
        if (fam) googleFamilySet.add(fam);
      }
    }
  }

  // Fetch any external Google Fonts stylesheets not already in sheetsWithBase to get @font-face file URLs.
  const fetchedUrls = new Set(sheetsWithBase.map((s) => s.baseUrl));
  for (const cssUrl of googleCssUrls) {
    if (fetchedUrls.has(cssUrl)) continue;
    const resp = await politeFetch(fetchFn, cssUrl, timeoutMs).catch(() => undefined);
    if (!resp?.ok) continue;
    const text = await resp.text();
    allFaces.push(...parseFontFaces(text, cssUrl));
  }

  // 2. Collect role hints from CSS custom properties and element rules.
  const roleHints = new Map();
  const recordHint = (rawValue, role) => {
    if (!rawValue) return;
    const resolved = resolveCssVars(rawValue, props);
    for (const part of resolved.split(",")) {
      const fam = normalizeFontFamilyName(part);
      if (fam) {
        if (!roleHints.has(fam.toLowerCase())) roleHints.set(fam.toLowerCase(), role);
        return fam;
      }
    }
    return undefined;
  };

  const detectedOrder = [];
  const pushDetected = (fam) => {
    if (fam && !detectedOrder.some((f) => f.toLowerCase() === fam.toLowerCase())) detectedOrder.push(fam);
  };

  for (const fam of googleFamilySet) pushDetected(fam);

  for (const [prop, val] of Object.entries(props)) {
    if (/^--font-(?:sans|body|ui)$/i.test(prop)) pushDetected(recordHint(val, "sans"));
    else if (/^--font-(?:display|heading)$/i.test(prop)) pushDetected(recordHint(val, "display"));
    else if (/^--font-serif$/i.test(prop)) pushDetected(recordHint(val, "serif"));
    else if (/^--font-(?:mono|code)$/i.test(prop)) pushDetected(recordHint(val, "mono"));
  }

  for (const m of allCss.matchAll(/(?:^|[},\s])(?:html|body)\s*\{([^}]*)\}/gi)) {
    const val = m[1].match(/font-family\s*:\s*([^;]+)/i)?.[1];
    pushDetected(recordHint(val, undefined));
  }
  for (const m of allCss.matchAll(/(?:^|[},\s])h1\s*\{([^}]*)\}/gi)) {
    const val = m[1].match(/font-family\s*:\s*([^;]+)/i)?.[1];
    pushDetected(recordHint(val, "display"));
  }
  for (const m of allCss.matchAll(/(?:^|[},\s])(?:code|pre)\s*\{([^}]*)\}/gi)) {
    const val = m[1].match(/font-family\s*:\s*([^;]+)/i)?.[1];
    pushDetected(recordHint(val, "mono"));
  }
  for (const face of allFaces) pushDetected(face.family);

  // 3. Classify open-licensed vs proprietary, and fetch open-licensed font files when hosted.
  const openFonts = [];
  const proprietaryFonts = [];
  const usedBases = new Set();

  for (const family of detectedOrder) {
    const key = family.toLowerCase();
    const facesForFamily = allFaces.filter((f) => f.family.toLowerCase() === key && f.style === "normal");
    const isGoogle = [...googleFamilySet].some((g) => g.toLowerCase() === key);
    const knownOpenLicense = openFontLicense(family);
    const recognizedProprietary = !knownOpenLicense && Boolean(openFontMatch(family));
    let license = knownOpenLicense ?? facesForFamily.find((f) => f.commentLicense)?.commentLicense ?? (isGoogle ? "OFL-1.1" : undefined);

    // Check for a sibling OFL.txt / LICENSE.txt next to a hosted @font-face file — never infer an open license from a
    // shared directory for families recognized as proprietary, and reject HTML / oversized responses.
    let licenseText;
    let licenseFileName;
    const httpFace = facesForFamily.find((f) => f.srcUrl && /^https?:/i.test(f.srcUrl));
    if (httpFace && !recognizedProprietary) {
      const baseDirUrl = new URL(".", httpFace.srcUrl);
      for (const candidateName of ["OFL.txt", "LICENSE.txt", "LICENSE"]) {
        const resp = await politeFetch(fetchFn, new URL(candidateName, baseDirUrl), timeoutMs).catch(() => undefined);
        if (!resp?.ok) continue;
        const contentType = (resp.headers?.get?.("content-type") ?? "").toLowerCase();
        if (contentType.includes("text/html") || contentType.includes("application/xhtml")) continue;
        const rawBytes = await readBoundedBytes(resp, MAX_LICENSE_BYTES);
        if (!rawBytes || rawBytes.byteLength === 0) continue;
        const txt = new TextDecoder().decode(rawBytes);
        if (/^\s*</.test(txt)) continue;
        const detected = detectOpenLicenseText(txt);
        if (detected) {
          license ??= detected;
          licenseText = txt;
          licenseFileName = candidateName === "LICENSE" ? "LICENSE.txt" : candidateName;
          break;
        }
      }
    }

    if (!license) {
      proprietaryFonts.push({ family, suggestion: openFontMatch(family) });
      continue;
    }

    // Download up to 4 weights for this open-licensed family, preferring full or Latin-covering subsets.
    const downloaded = [];
    const seenWeights = new Set();
    const preferredWeights = [400, 500, 600, 700];
    const subsetRank = (f) => (!f.unicodeRange ? 0 : unicodeRangeCoversLatin(f.unicodeRange) ? 1 : 2);
    const sortedFaces = [...facesForFamily].sort((a, b) => {
      const ia = preferredWeights.indexOf(a.weight);
      const ib = preferredWeights.indexOf(b.weight);
      const weightDiff = (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      if (weightDiff !== 0) return weightDiff;
      return subsetRank(a) - subsetRank(b);
    });

    const rawBase = family.replace(/[^A-Za-z0-9]+/g, "").slice(0, 64) || "font";
    let safeBase = rawBase;
    let suffix = 2;
    while (usedBases.has(safeBase.toLowerCase())) {
      safeBase = `${rawBase.slice(0, 60)}${suffix++}`;
    }
    usedBases.add(safeBase.toLowerCase());

    for (const face of sortedFaces) {
      if (!face.srcUrl || seenWeights.has(face.weight) || downloaded.length >= 4) continue;
      const resp = await politeFetch(fetchFn, face.srcUrl, timeoutMs).catch(() => undefined);
      if (!resp?.ok) continue;
      const bytes = await readBoundedBytes(resp);
      if (!bytes || bytes.byteLength === 0) continue;
      const extMatch = new URL(face.srcUrl).pathname.match(/\.(woff2|woff|ttf|otf)$/i);
      const ext = (extMatch?.[1] ?? "woff2").toLowerCase();
      seenWeights.add(face.weight);
      downloaded.push({
        weight: face.weight,
        file: `fonts/${safeBase}-${face.weight}.${ext}`,
        bytes,
      });
    }

    const role = inferFontRole(family, roleHints.get(key));
    openFonts.push({
      role,
      family,
      license,
      downloaded,
      ...(licenseText && licenseFileName ? { licenseFile: { file: `fonts/${safeBase}-${licenseFileName}`, text: licenseText } } : {}),
    });
  }

  return { openFonts, proprietaryFonts };
}

/**
 * Fetches a website (respecting robots.txt) and extracts its brand name, logo, accent and ground colours, and
 * open-licensed fonts. Does not crawl beyond the page, its CSS, and linked brand assets.
 */
export async function extractSiteBrand(rawUrl, options = {}) {
  const fetchFn = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const asked = new URL(normalized);

  // Respect robots.txt
  const robotsResp = await politeFetch(fetchFn, new URL("/robots.txt", asked), timeoutMs).catch(() => undefined);
  if (robotsResp?.ok) {
    const robotsTxt = await robotsResp.text();
    if (!permitsRobots(robotsTxt, asked.pathname + asked.search)) {
      throw new Error(`robots.txt disallows reading ${asked.href}`);
    }
  }

  const pageResp = await politeFetch(fetchFn, asked, timeoutMs);
  if (!pageResp.ok) {
    throw new Error(`Failed to fetch ${asked.href}: HTTP ${pageResp.status}`);
  }
  const pageUrl = new URL(pageResp.url || asked.href);
  const html = await pageResp.text();
  const links = findTags(html, "link").map((t) => t.attrs);

  const inlineCss = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const sheetsWithBase = inlineCss ? [{ css: inlineCss, baseUrl: pageUrl.href }] : [];

  const stylesheetLinks = links
    .filter((l) => /\bstylesheet\b/i.test(l.rel ?? "") && l.href && !/fonts\.googleapis\.com/i.test(l.href))
    .slice(0, MAX_STYLESHEETS);

  const fetchedSheets = await Promise.all(
    stylesheetLinks.map(async (l) => {
      let sheetUrl;
      try {
        sheetUrl = new URL(l.href, pageUrl);
      } catch {
        return undefined;
      }
      const resp = await politeFetch(fetchFn, sheetUrl, timeoutMs).catch(() => undefined);
      if (!resp?.ok) return undefined;
      return { css: await resp.text(), baseUrl: sheetUrl.href };
    }),
  );
  for (const s of fetchedSheets) {
    if (s) sheetsWithBase.push(s);
  }

  const css = sheetsWithBase.map((s) => s.css).join("\n");
  const props = extractCustomProperties(css);
  const name = extractSiteName(html, pageUrl);
  const { primary: logo, iconSvg } = await extractLogos(html, links, pageUrl, fetchFn, timeoutMs);
  const svgText = logo?.kind === "svg" ? logo.svg : "";
  const accent = extractAccent(html, links, props, svgText);
  const ground = extractGround(html, css, props);
  const { openFonts, proprietaryFonts } = await extractFonts(html, links, sheetsWithBase, props, pageUrl, fetchFn, timeoutMs);

  const missing = [];
  if (!logo) missing.push("logo (no header SVG, icon, apple-touch-icon, or og:image found)");
  else if (logo.kind !== "svg") missing.push(`vector SVG logo (embedded ${logo.kind.toUpperCase()} from ${logo.from}; replace with a vector SVG)`);
  if (!accent) missing.push("accent colour");
  if (!ground) missing.push("ground colour");
  if (!openFonts.length) {
    if (proprietaryFonts.length) {
      const desc = proprietaryFonts
        .map((p) => (p.suggestion ? `${p.family} (open match: ${p.suggestion})` : p.family))
        .join(", ");
      missing.push(`open-licensed font (site uses non-open font: ${desc})`);
    } else {
      missing.push("open-licensed font");
    }
  } else {
    const withoutFiles = openFonts.filter((f) => f.downloaded.length === 0).map((f) => f.family);
    if (withoutFiles.length) {
      missing.push(`font files for ${withoutFiles.join(", ")} (place .woff2/.ttf in fonts/)`);
    }
  }

  return {
    url: pageUrl.href,
    name,
    logo,
    iconSvg,
    accent,
    ground,
    openFonts,
    proprietaryFonts,
    missing,
  };
}

// ---------------------------------------------------------------- theme.css, placeholder SVG & brand/ template builder

function buildPaletteAndTheme({ accentHex, ground, fonts, isTemplate }) {
  const hasAccent = Boolean(accentHex);
  const rawAccent = (accentHex ?? "#262626").toUpperCase();
  const [h, s] = hexToHsl(rawAccent);
  const tintS = hasAccent ? Math.min(s, 0.14) : 0;

  // Light scheme
  const lightBg = ground?.mode === "light" && luminance(ground.hex) > 0.7 ? ground.hex : "#FFFFFF";
  const lightFg = ensureContrast(hasAccent ? hslToHex(h, Math.min(s, 0.25), 0.1) : "#141414", lightBg, 7);
  const lightSunken = hasAccent ? hslToHex(h, Math.min(s, 0.12), 0.93) : "#EFEFEF";
  const lightCard = lightBg === "#FFFFFF" ? "#FFFFFF" : ensureContrast("#FFFFFF", lightFg, 7);
  const lightMuted = hasAccent ? hslToHex(h, Math.min(s, 0.12), 0.95) : "#F5F5F5";
  const lightMutedFg = ensureContrast(
    ensureContrast(
      ensureContrast(
        ensureContrast(hasAccent ? hslToHex(h, Math.min(s, 0.12), 0.36) : "#525252", lightBg, 4.6),
        lightCard,
        4.6,
      ),
      lightMuted,
      4.6,
    ),
    lightSunken,
    4.6,
  );
  const lightSecondary = hasAccent ? hslToHex(h, Math.min(s, 0.15), 0.94) : "#F4F4F5";
  const lightSecondaryFg = ensureContrast(lightFg, lightSecondary, 4.6);
  const lightAccentSurface = hasAccent ? hslToHex(h, Math.min(s, 0.18), 0.93) : "#F4F4F5";
  const lightAccentFg = ensureContrast(lightFg, lightAccentSurface, 4.6);
  const lightPrimary = hasAccent ? ensureContrast(rawAccent, lightBg, 3.0) : "#171717";
  const lightPrimaryFg = ensureContrast(bestTextOn(lightPrimary), lightPrimary, 4.6);
  const lightBorder = hasAccent ? hslToHex(h, tintS, 0.88) : "#E5E5E5";
  const lightInput = hasAccent ? hslToHex(h, tintS, 0.85) : "#E5E5E5";
  const lightRing = lightPrimary;
  const lightSidebar = hasAccent ? hslToHex(h, Math.min(s, 0.1), 0.97) : "#FAFAFA";
  const lightSidebarFg = ensureContrast(lightFg, lightSidebar, 4.6);
  const lightSidebarAccent = lightAccentSurface;
  const lightSidebarAccentFg = ensureContrast(lightFg, lightSidebarAccent, 4.6);
  const lightDestructive = ensureContrast("#B91C1C", lightBg, 4.6, 0.1);
  const lightCaution = ensureContrast("#92400E", lightBg, 4.6);
  const lightSuccess = ensureContrast("#15803D", lightBg, 4.6, 0.1);

  // Dark scheme
  const darkBg = ground?.mode === "dark" && luminance(ground.hex) < 0.14 ? ground.hex : hasAccent ? hslToHex(h, Math.min(s, 0.25), 0.08) : "#111111";
  const darkFg = ensureContrast(hasAccent ? hslToHex(h, Math.min(s, 0.12), 0.95) : "#F5F5F5", darkBg, 7);
  const darkSunken = scale(darkBg)[700];
  const darkCard = hasAccent ? hslToHex(h, Math.min(s, 0.2), 0.12) : "#1A1A1A";
  const darkCardFg = ensureContrast(darkFg, darkCard, 7);
  const darkMuted = hasAccent ? hslToHex(h, Math.min(s, 0.16), 0.17) : "#262626";
  const darkMutedFg = ensureContrast(
    ensureContrast(
      ensureContrast(
        ensureContrast(hasAccent ? hslToHex(h, Math.min(s, 0.12), 0.72) : "#B5B5B5", darkBg, 4.6),
        darkCard,
        4.6,
      ),
      darkMuted,
      4.6,
    ),
    darkSunken,
    4.6,
  );
  const darkSecondary = hasAccent ? hslToHex(h, Math.min(s, 0.16), 0.18) : "#262626";
  const darkSecondaryFg = ensureContrast(darkFg, darkSecondary, 4.6);
  const darkAccentSurface = hasAccent ? hslToHex(h, Math.min(s, 0.18), 0.2) : "#262626";
  const darkAccentFg = ensureContrast(darkFg, darkAccentSurface, 4.6);
  const darkPrimary = hasAccent ? ensureContrast(rawAccent, darkBg, 3.2) : "#EAEAEA";
  const darkPrimaryFg = ensureContrast(bestTextOn(darkPrimary), darkPrimary, 4.6);
  const darkBorder = hasAccent ? hslToHex(h, Math.min(s, 0.14), 0.24) : "#333333";
  const darkInput = hasAccent ? hslToHex(h, Math.min(s, 0.14), 0.28) : "#3A3A3A";
  const darkRing = darkPrimary;
  const darkSidebar = hasAccent ? hslToHex(h, Math.min(s, 0.22), 0.1) : "#161616";
  const darkSidebarFg = ensureContrast(darkFg, darkSidebar, 4.6);
  const darkSidebarAccent = darkAccentSurface;
  const darkSidebarAccentFg = ensureContrast(darkFg, darkSidebarAccent, 4.6);
  const darkDestructive = ensureContrast("#F87171", darkBg, 4.6, 0.1);
  const darkCaution = ensureContrast("#FBBF24", darkBg, 4.6);
  const darkSuccess = ensureContrast("#4ADE80", darkBg, 4.6, 0.1);

  const sansFont = fonts.find((f) => f.role === "sans") ?? fonts.find((f) => f.role === "serif");
  const displayFont = fonts.find((f) => f.role === "display");
  const monoFont = fonts.find((f) => f.role === "mono");

  const fontSansStack =
    sansFont && sansFont.family !== "system-ui"
      ? `"${sansFont.family}", ${sansFont.role === "serif" ? "Georgia, serif" : "ui-sans-serif, system-ui, sans-serif"}`
      : 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const fontDisplayStack =
    displayFont && displayFont.family !== "system-ui"
      ? `"${displayFont.family}", ${fontSansStack}`
      : "var(--font-sans)";
  const fontMonoStack =
    monoFont && monoFont.family !== "ui-monospace"
      ? `"${monoFont.family}", ui-monospace, Menlo, Consolas, monospace`
      : 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

  const headerComment = isTemplate
    ? `/* Client brand theme for @angleos/ui.\n` +
      `   Replace the neutral placeholder colours and font stacks below with your client's tokens.\n` +
      `   Every foreground/surface pair must pass WCAG 2.1 AA (>= 4.5:1), checked by checkThemeContrast(). */`
    : `/* Draft client brand theme for @angleos/ui, generated by brand init --from-url.\n` +
      `   Review and tune surfaces, accents and font stacks before publishing.\n` +
      `   Every foreground/surface pair is adjusted to pass WCAG 2.1 AA (>= 4.5:1). */`;

  // Also emit @font-face rules for any downloaded font files in brand/fonts/.
  const fontFaceRules = fonts
    .flatMap((f) =>
      (f.downloaded ?? []).map((d) => {
        const format = d.file.endsWith(".woff2")
          ? "woff2"
          : d.file.endsWith(".woff")
            ? "woff"
            : d.file.endsWith(".otf")
              ? "opentype"
              : "truetype";
        return (
          `@font-face {\n` +
          `  font-family: "${f.family}";\n` +
          `  font-style: normal;\n` +
          `  font-weight: ${d.weight};\n` +
          `  font-display: swap;\n` +
          `  src: url("./${d.file}") format("${format}");\n` +
          `}`
        );
      }),
    )
    .join("\n\n");

  const themeCss = `${headerComment}\n${fontFaceRules ? `\n${fontFaceRules}\n` : ""}
:root {
  color-scheme: light;
  /* Typography and corner radius */
  --font-sans: ${fontSansStack};
  --font-mono: ${fontMonoStack};
  --font-display: ${fontDisplayStack};
  --radius: 0.625rem;

  /* Surfaces and text */
  --background: ${lightBg};
  --foreground: ${lightFg};
  --sunken: ${lightSunken};
  --card: ${lightCard};
  --card-foreground: ${lightFg};
  --popover: ${lightCard};
  --popover-foreground: ${lightFg};

  /* Brand primary, secondary, muted and hover accents */
  --primary: ${lightPrimary};
  --primary-foreground: ${lightPrimaryFg};
  --secondary: ${lightSecondary};
  --secondary-foreground: ${lightSecondaryFg};
  --muted: ${lightMuted};
  --muted-foreground: ${lightMutedFg};
  --accent: ${lightAccentSurface};
  --accent-foreground: ${lightAccentFg};

  /* Status tokens (pass 4.5:1 on --background and 10% tint) */
  --destructive: ${lightDestructive};
  --caution: ${lightCaution};
  --success: ${lightSuccess};

  /* Borders, inputs and focus ring */
  --border: ${lightBorder};
  --input: ${lightInput};
  --ring: ${lightRing};

  /* Data visualisation */
  --chart-1: ${lightPrimary};
  --chart-2: ${hslToHex((h + 45) % 360, hasAccent ? Math.max(0.35, s * 0.7) : 0.05, 0.48)};
  --chart-3: ${hslToHex((h + 150) % 360, hasAccent ? Math.max(0.3, s * 0.6) : 0.05, 0.44)};
  --chart-4: ${hslToHex((h + 210) % 360, hasAccent ? Math.max(0.3, s * 0.6) : 0.05, 0.52)};
  --chart-5: ${hslToHex((h + 300) % 360, hasAccent ? Math.max(0.25, s * 0.5) : 0.05, 0.46)};

  /* Sidebar */
  --sidebar: ${lightSidebar};
  --sidebar-foreground: ${lightSidebarFg};
  --sidebar-primary: ${lightPrimary};
  --sidebar-primary-foreground: ${lightPrimaryFg};
  --sidebar-accent: ${lightSidebarAccent};
  --sidebar-accent-foreground: ${lightSidebarAccentFg};
  --sidebar-border: ${lightBorder};
  --sidebar-ring: ${lightRing};

  /* Syntax highlighting */
  --code-keyword: #9B2C2C;
  --code-string: #1E40AF;
  --code-title: #6B21A8;
  --code-number: #1D4ED8;
  --code-attr: #9A3412;
  --code-green: #166534;
}

.dark {
  color-scheme: dark;
  /* Surfaces and text */
  --background: ${darkBg};
  --foreground: ${darkFg};
  --sunken: ${darkSunken};
  --card: ${darkCard};
  --card-foreground: ${darkCardFg};
  --popover: ${darkCard};
  --popover-foreground: ${darkCardFg};

  /* Brand primary, secondary, muted and hover accents */
  --primary: ${darkPrimary};
  --primary-foreground: ${darkPrimaryFg};
  --secondary: ${darkSecondary};
  --secondary-foreground: ${darkSecondaryFg};
  --muted: ${darkMuted};
  --muted-foreground: ${darkMutedFg};
  --accent: ${darkAccentSurface};
  --accent-foreground: ${darkAccentFg};

  /* Status tokens (pass 4.5:1 on --background and 10% tint) */
  --destructive: ${darkDestructive};
  --caution: ${darkCaution};
  --success: ${darkSuccess};

  /* Borders, inputs and focus ring */
  --border: ${darkBorder};
  --input: ${darkInput};
  --ring: ${darkRing};

  /* Data visualisation */
  --chart-1: ${darkPrimary};
  --chart-2: ${hslToHex((h + 45) % 360, hasAccent ? Math.max(0.4, s * 0.75) : 0.05, 0.64)};
  --chart-3: ${hslToHex((h + 150) % 360, hasAccent ? Math.max(0.35, s * 0.65) : 0.05, 0.62)};
  --chart-4: ${hslToHex((h + 210) % 360, hasAccent ? Math.max(0.35, s * 0.65) : 0.05, 0.68)};
  --chart-5: ${hslToHex((h + 300) % 360, hasAccent ? Math.max(0.3, s * 0.55) : 0.05, 0.66)};

  /* Sidebar */
  --sidebar: ${darkSidebar};
  --sidebar-foreground: ${darkSidebarFg};
  --sidebar-primary: ${darkPrimary};
  --sidebar-primary-foreground: ${darkPrimaryFg};
  --sidebar-accent: ${darkSidebarAccent};
  --sidebar-accent-foreground: ${darkSidebarAccentFg};
  --sidebar-border: ${darkBorder};
  --sidebar-ring: ${darkRing};

  /* Syntax highlighting */
  --code-keyword: #FCA5A5;
  --code-string: #93C5FD;
  --code-title: #D8B4FE;
  --code-number: #93C5FD;
  --code-attr: #FDBA74;
  --code-green: #86EFAC;
}
`;

  const palette = [
    { token: "primary", name: "Primary", hex: lightPrimary, role: "Primary brand accent on light grounds" },
    { token: "primary-dark", name: "Primary Dark", hex: darkPrimary, role: "Primary brand accent on dark grounds" },
    { token: "light-ground", name: "Light Ground", hex: lightBg, role: "Default light surface ground" },
    { token: "light-ink", name: "Light Ink", hex: lightFg, role: "Primary text on light grounds" },
    { token: "dark-ground", name: "Dark Ground", hex: darkBg, role: "Default dark surface ground" },
    { token: "dark-ink", name: "Dark Ink", hex: darkFg, role: "Primary text on dark grounds" },
  ];

  const colourways = {
    light: { ground: "light-ground", mark: "primary", word: "light-ink", note: "default light surface" },
    dark: { ground: "dark-ground", mark: "primary-dark", word: "dark-ink", note: "default dark surface" },
    "mono-dark": { ground: null, mark: "light-ink", word: "light-ink", note: "on light photography" },
    "mono-light": { ground: null, mark: "dark-ink", word: "dark-ink", note: "on dark photography" },
  };

  return { themeCss, palette, colourways, lightPrimary, lightFg };
}

function buildPlaceholderLogoSvg(name, accentHex, inkHex) {
  const safeName = escapeXml(name);
  const approxWidth = Math.max(160, Math.min(360, 56 + name.length * 13));
  return (
    `<!-- Placeholder horizontal lockup: replace with the client's vector SVG logo. -->\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${approxWidth} 40" width="${approxWidth}" height="40" role="img" aria-label="${safeName}">` +
    `<title>${safeName}</title>` +
    `<rect x="2" y="6" width="28" height="28" rx="6" fill="${accentHex}"/>` +
    `<text x="42" y="27" fill="${inkHex}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="20" font-weight="600">${safeName}</text>` +
    `</svg>\n`
  );
}

function wrapRasterAsSvg(bytes, kind, dimensions, name) {
  const mime = kind === "jpeg" ? "image/jpeg" : "image/png";
  const w = dimensions?.width ?? 160;
  const h = dimensions?.height ?? 40;
  const safeName = escapeXml(name);
  const b64 = Buffer.from(bytes).toString("base64");
  return (
    `<!-- Raster ${kind.toUpperCase()} embedded as a temporary draft; replace with the client's vector SVG logo. -->\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${safeName}">` +
    `<title>${safeName}</title>` +
    `<image width="${w}" height="${h}" href="data:${mime};base64,${b64}"/>` +
    `</svg>\n`
  );
}

function buildBrandReadme({ name, slug, fromUrl, missing }) {
  const lines = [
    `# ${name} brand`,
    "",
    fromUrl
      ? `Drafted from ${fromUrl} by \`angle-brand init\`. Review each file before publishing to \`cdn.anglehq.net/brands/${slug}/\`.`
      : `Client brand template for \`${slug}\`, validated against \`brand-manifest-v1.json\`. Replace each placeholder with the client's files.`,
    "",
    "## Files",
    "",
    "- `brand.json`: brand manifest validated by `@angleos/brand/manifest` (`createBrand()`).",
    "- `theme.css`: `@angleos/ui` semantic tokens for `:root` (light) and `.dark`.",
    "- `logo/`: vector SVG lockups (`horizontal`, optional `icon`, `dark`, `mono-dark`, `mono-light`).",
    "- `email/`: 2x PNG or JPEG header logos hosted on the CDN (`publish.public`).",
    "- `fonts/`: self-hosted open-licensed font files (`.woff2`, `.ttf`) and their license (`OFL.txt` or `LICENSE.txt`). List each file under `fonts[].files` in `brand.json` and add `@font-face` rules in `theme.css`; only place redistributable or client-licensed font files here.",
    "",
  ];
  if (missing.length) {
    lines.push("## Missing or needs review", "");
    for (const item of missing) lines.push(`- ${item}`);
    lines.push("");
  }
  return lines.join("\n");
}

/**
 * Builds the in-memory file set for an empty, commented client `brand/` template. Reusable by `pj new --client`
 * (`projects#1173`) without invoking the CLI.
 */
export function buildBrandTemplate(options = {}) {
  const name = normalizeSingleLine(options.name ?? "Client Brand", 120) ?? "Client Brand";
  const slug = options.slug ? options.slug.trim() : slugifyBrand(name);
  if (!SLUG_RE.test(slug)) {
    throw new Error(`Invalid brand slug ${JSON.stringify(slug)}: must match ${SLUG_RE}`);
  }
  const url = normalizeManifestUrl(options.url);

  const fonts = [
    { role: "sans", family: "system-ui", use: "UI and body text (replace with client typeface)", files: [] },
    { role: "mono", family: "ui-monospace", use: "Code, labels and technical text", files: [] },
  ];

  const { themeCss, palette, colourways, lightPrimary, lightFg } = buildPaletteAndTheme({
    accentHex: undefined,
    ground: undefined,
    fonts,
    isTemplate: true,
  });

  const horizontalRel = `logo/${slug}-horizontal.svg`;
  const emailLightRel = `email/${slug}-email-light.png`;

  const manifest = {
    $schema: BRAND_MANIFEST_SCHEMA_ID,
    slug,
    name,
    ...(url ? { url } : {}),
    palette,
    colourways,
    theme: "theme.css",
    fonts,
    logos: {
      horizontal: horizontalRel,
      email: {
        light: emailLightRel,
        width: 160,
        height: 40,
        alt: name,
      },
    },
    rules: {
      clearSpace: "1 cap height",
      minWidth: { horizontal: 96 },
    },
    publish: {
      public: ["logo/", "email/", "fonts/"],
    },
    design: {
      intro: `${name} design tokens and brand assets (template: replace placeholders with client values).`,
      themeNames: { light: "Light", dark: "Dark" },
    },
  };

  const validation = validateBrandManifest(manifest);
  if (!validation.valid) {
    throw new Error(`Generated template failed schema validation: ${validation.errors.map((e) => `${e.path}: ${e.message}`).join("; ")}`);
  }

  const files = new Map([
    ["brand.json", `${JSON.stringify(manifest, null, 2)}\n`],
    ["theme.css", themeCss],
    [horizontalRel, buildPlaceholderLogoSvg(name, lightPrimary, lightFg)],
    [emailLightRel, encodePlaceholderEmailPng({ width: 320, height: 80, accentHex: lightPrimary, inkHex: lightFg })],
    ["fonts/.gitkeep", ""],
    ["README.md", buildBrandReadme({ name, slug, fromUrl: undefined, missing: [] })],
  ]);

  return { slug, name, manifest, files, missing: [] };
}

/**
 * Writes a client `brand/` folder to `outDir`: either an empty, commented template or a draft extracted from `fromUrl`.
 * Validates the generated `brand.json` against the v1 schema and checks it with `createBrand()`.
 */
export async function initBrand(options = {}) {
  const outDir = resolve(options.outDir ?? "brand");
  if (!options.force && existsSync(join(outDir, "brand.json"))) {
    throw new Error(`Refusing to overwrite existing ${join(outDir, "brand.json")}; pass --force to replace it.`);
  }

  let slug;
  let name;
  let manifest;
  let files;
  let missing = [];
  let found = {};

  if (!options.fromUrl) {
    const defaultName = options.name ?? (basename(outDir) !== "brand" ? basename(outDir).replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Client Brand");
    const tpl = buildBrandTemplate({ name: defaultName, slug: options.slug, url: options.url });
    ({ slug, name, manifest, files, missing } = tpl);
  } else {
    const extracted = await extractSiteBrand(options.fromUrl, {
      fetch: options.fetch,
      timeoutMs: options.timeoutMs,
    });
    name = normalizeSingleLine(options.name ?? extracted.name ?? "Client Brand", 120) ?? "Client Brand";
    slug = options.slug ? options.slug.trim() : slugifyBrand(name);
    if (!SLUG_RE.test(slug)) {
      throw new Error(`Invalid brand slug ${JSON.stringify(slug)}: must match ${SLUG_RE}`);
    }

    missing = [...extracted.missing];
    found = {
      url: extracted.url,
      logo: extracted.logo ? `${extracted.logo.kind.toUpperCase()} from ${extracted.logo.from}` : null,
      accent: extracted.accent ?? null,
      ground: extracted.ground ? `${extracted.ground.mode} (${extracted.ground.hex})` : null,
      fonts: extracted.openFonts.map((f) => `${f.family} (${f.role}, ${f.license})`),
    };

    const manifestFonts = extracted.openFonts.length
      ? extracted.openFonts.map((f) => ({
          role: f.role,
          family: f.family,
          files: f.downloaded.map((d) => d.file),
          license: f.license,
          downloaded: f.downloaded,
        }))
      : [{ role: "sans", family: "system-ui", use: "UI and body text (replace with client typeface)", files: [] }];

    const { themeCss, palette, colourways, lightPrimary, lightFg } = buildPaletteAndTheme({
      accentHex: extracted.accent,
      ground: extracted.ground,
      fonts: manifestFonts,
      isTemplate: false,
    });

    const horizontalRel = `logo/${slug}-horizontal.svg`;
    let horizontalSvg;
    let emailRel;
    let emailBytes;
    let emailDims;

    const rasterize = options.rasterizeSvg === false ? undefined : (options.rasterizeSvg ?? defaultRasterizeSvg);

    if (extracted.logo?.kind === "svg") {
      horizontalSvg = `${extracted.logo.svg}\n`;
      const svgDims = readSvgDimensions(extracted.logo.svg);
      emailDims = scaleEmailDimensions(svgDims, 200, 48);
      emailRel = `email/${slug}-email-light.png`;
      const rendered = rasterize ? await rasterize(extracted.logo.svg, emailDims.width * 2) : undefined;
      if (rendered && isPngBytes(rendered)) {
        emailBytes = rendered;
      } else {
        emailBytes = encodePlaceholderEmailPng({
          width: emailDims.width * 2,
          height: emailDims.height * 2,
          accentHex: lightPrimary,
          inkHex: lightFg,
        });
        missing.push("email PNG logo (placeholder written; export a 2x PNG from your SVG)");
      }
    } else if (extracted.logo?.kind === "png" || extracted.logo?.kind === "jpeg") {
      const ext = extracted.logo.kind === "jpeg" ? "jpg" : "png";
      const natural = extracted.logo.kind === "jpeg" ? readJpegDimensions(extracted.logo.bytes) : readPngDimensions(extracted.logo.bytes);
      emailDims = scaleEmailDimensions(natural, 200, 56);
      emailRel = `email/${slug}-email-light.${ext}`;
      emailBytes = Buffer.from(extracted.logo.bytes);
      horizontalSvg = wrapRasterAsSvg(extracted.logo.bytes, extracted.logo.kind, natural ?? emailDims, name);
    } else {
      horizontalSvg = buildPlaceholderLogoSvg(name, lightPrimary, lightFg);
      emailDims = { width: 160, height: 40 };
      emailRel = `email/${slug}-email-light.png`;
      emailBytes = encodePlaceholderEmailPng({ width: 320, height: 80, accentHex: lightPrimary, inkHex: lightFg });
    }

    const logos = {
      horizontal: horizontalRel,
      ...(extracted.iconSvg ? { icon: `logo/${slug}-icon.svg` } : {}),
      email: {
        light: emailRel,
        width: emailDims.width,
        height: emailDims.height,
        alt: name,
      },
    };

    const manifestUrl = normalizeManifestUrl(extracted.url);
    const introUrl = extracted.url.length > 256 ? `${extracted.url.slice(0, 253)}...` : extracted.url;

    manifest = {
      $schema: BRAND_MANIFEST_SCHEMA_ID,
      slug,
      name,
      ...(manifestUrl ? { url: manifestUrl } : {}),
      palette,
      colourways,
      theme: "theme.css",
      fonts: manifestFonts.map(({ downloaded: _d, ...entry }) => entry),
      logos,
      rules: {
        clearSpace: "1 cap height",
        minWidth: { horizontal: 96 },
      },
      publish: {
        public: ["logo/", "email/", "fonts/"],
      },
      design: {
        intro: `${name} draft brand tokens and assets extracted from ${introUrl}.`,
        themeNames: { light: "Light", dark: "Dark" },
      },
    };

    const validation = validateBrandManifest(manifest);
    if (!validation.valid) {
      throw new Error(`Generated manifest failed schema validation: ${validation.errors.map((e) => `${e.path}: ${e.message}`).join("; ")}`);
    }

    files = new Map([
      ["brand.json", `${JSON.stringify(manifest, null, 2)}\n`],
      ["theme.css", themeCss],
      [horizontalRel, horizontalSvg],
      [emailRel, emailBytes],
      ["fonts/.gitkeep", ""],
      ["README.md", buildBrandReadme({ name, slug, fromUrl: extracted.url, missing })],
    ]);

    if (extracted.iconSvg) {
      files.set(`logo/${slug}-icon.svg`, `${extracted.iconSvg.svg}\n`);
    }
    for (const f of extracted.openFonts) {
      for (const d of f.downloaded) files.set(d.file, Buffer.from(d.bytes));
      if (f.licenseFile) files.set(f.licenseFile.file, f.licenseFile.text);
    }
  }

  // Write directory structure (including empty subdirectories if needed).
  for (const sub of ["logo", "email", "fonts"]) {
    mkdirSync(join(outDir, sub), { recursive: true });
  }
  const writtenFiles = [];
  for (const [rel, content] of files) {
    const dest = join(outDir, rel);
    mkdirSync(resolve(dest, ".."), { recursive: true });
    writeFileSync(dest, content);
    writtenFiles.push(rel);
  }

  // Verify the written folder passes createBrand() end-to-end.
  const brand = createBrand(manifest, { baseDir: outDir });

  return {
    outDir,
    slug,
    name,
    manifest,
    brand,
    files: writtenFiles.sort(),
    found,
    missing,
  };
}
