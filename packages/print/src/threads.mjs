// Embroidery thread-colour matching (Madeira Polyneon 40 and Isacord 40 Polyester) using perceptual CIE Lab Delta E.
// Pure JS (runs identically in Node CLI and Storybook browser).
//
// Sources (each row carries its `source` URL):
// - Printful 15-colour standard Madeira Polyneon 40 set: Printful catalog API (https://api.printful.com/products/206).
// - Extended commercial Madeira Polyneon 40 spot shades: Madeira USA Polyneon 40 color names & chart
//   (https://www.madeirausa.com/_resources/common/userfiles/file/Resources/Madeira%20Color%20names/Polyneon%20ColorNames2015.pdf).
// - Isacord 40 Polyester shades: OESD / Amann Isacord 40 thread chart
//   (https://oesd.com/content/assets/Isacord-Thread-Chart.pdf).
// Digital hex values are catalog approximations (never copied from brand palettes); always confirm critical runs
// against a physical manufacturer shade card.
import { normalizeHex, rgb } from "./color.mjs";

const PRINTFUL_MADEIRA_SOURCE = "https://api.printful.com/products/206";
const MADEIRA_POLYNEON_SOURCE =
  "https://www.madeirausa.com/_resources/common/userfiles/file/Resources/Madeira%20Color%20names/Polyneon%20ColorNames2015.pdf";
const ISACORD_CHART_SOURCE = "https://oesd.com/content/assets/Isacord-Thread-Chart.pdf";

/**
 * Madeira Polyneon 40 thread catalog.
 * Entries marked `printfulStandard: true` are Printful's fixed 15-colour standard embroidery palette.
 * Additional entries are verified commercial Madeira Polyneon 40 spot threads.
 */
export const MADEIRA_THREADS = Object.freeze([
  // Printful 15-colour standard Madeira Polyneon 40 set (Printful catalog API)
  Object.freeze({ chart: "madeira", code: "1801", name: "Super White", hex: "#FFFFFF", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1800", name: "Black", hex: "#000000", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1718", name: "Grey", hex: "#96A1A8", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1672", name: "Old Gold", hex: "#A67843", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1951", name: "Gold", hex: "#FFCC00", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1987", name: "Orange", hex: "#E25C27", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1910", name: "Flamingo", hex: "#CC3366", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1839", name: "Red", hex: "#CC3333", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1784", name: "Maroon", hex: "#660000", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1966", name: "Navy", hex: "#333366", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1842", name: "Royal", hex: "#005397", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1695", name: "Aqua", hex: "#3399FF", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1832", name: "Purple", hex: "#6B5294", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1751", name: "Kelly Green", hex: "#01784E", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1848", name: "Kiwi Green", hex: "#7BA35A", printfulStandard: true, source: PRINTFUL_MADEIRA_SOURCE }),

  // Verified commercial Madeira Polyneon 40 spot threads (Madeira USA Polyneon 40 color card)
  Object.freeze({ chart: "madeira", code: "1804", name: "Natural White", hex: "#ECECE6", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1803", name: "Cream White", hex: "#EDECDF", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1687", name: "Sterling Silver", hex: "#BDC5C3", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1641", name: "Obsidian", hex: "#35393D", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1659", name: "Coffee Bean", hex: "#523834", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1773", name: "Autumn Gold", hex: "#B06632", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1870", name: "Orange Sorbet", hex: "#EBA66D", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1626", name: "Peaches 'n' Cream", hex: "#F8C578", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1935", name: "Fluorescent Yellow Green", hex: "#E8FF00", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1703", name: "Fir", hex: "#0A5D42", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1900", name: "Celadon", hex: "#9ABA9B", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1991", name: "Malachite", hex: "#007379", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1815", name: "Baby Pink", hex: "#FCBED2", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1917", name: "Dusty Rose", hex: "#CB7387", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1631", name: "Velvet Violet", hex: "#8D679D", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
  Object.freeze({ chart: "madeira", code: "1997", name: "Plum Pudding", hex: "#3B303D", printfulStandard: false, source: MADEIRA_POLYNEON_SOURCE }),
]);

/** Verified Amann / OESD Isacord 40 Polyester thread catalog. */
export const ISACORD_THREADS = Object.freeze([
  Object.freeze({ chart: "isacord", code: "0015", name: "White", hex: "#FFFFFF", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "0020", name: "Black", hex: "#000000", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "2170", name: "Chiffon", hex: "#FFFAF5", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "0003", name: "Ghost White", hex: "#E9E8DE", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "3971", name: "Silver", hex: "#CCCCCC", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "0112", name: "Leadville", hex: "#7F7F7F", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "1776", name: "Blackberry", hex: "#312E2F", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "1375", name: "Dark Charcoal", hex: "#282821", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "1115", name: "Copper", hex: "#9E540A", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "1342", name: "Rust", hex: "#BE7D41", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "1321", name: "Dark Orange", hex: "#D25E1E", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "1720", name: "Not Quite Red", hex: "#D82C30", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "2022", name: "Rio Red", hex: "#8C2633", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "1906", name: "Tulip", hex: "#CC3366", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "2222", name: "Burgundy", hex: "#994B66", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "2241", name: "Mauve", hex: "#CC8C96", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "2560", name: "Azalea Pink", hex: "#FFB9CC", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "2920", name: "Purple", hex: "#8977BA", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "3211", name: "Twilight", hex: "#624A93", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "2954", name: "Aubergine", hex: "#2B253E", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "3363", name: "Midnight Blue", hex: "#242E46", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "3332", name: "Forget Me Not", hex: "#3E5AA0", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "3900", name: "Cerulean", hex: "#007FCC", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "4116", name: "Dark Teal", hex: "#006D75", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "5324", name: "Bright Green", hex: "#024930", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "5326", name: "Evergreen", hex: "#007350", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "5450", name: "Basic Seafoam", hex: "#A6D8B1", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "5933", name: "Grasshopper", hex: "#8CA05A", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "6010", name: "Mountain Dew", hex: "#FFFF3F", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "0811", name: "Candlelight", hex: "#FFCC00", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "0741", name: "Wheat", hex: "#DEBE69", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
  Object.freeze({ chart: "isacord", code: "0941", name: "Golden Grain", hex: "#B48246", printfulStandard: false, source: ISACORD_CHART_SOURCE }),
]);

export const THREAD_CHARTS = Object.freeze({
  madeira: Object.freeze({
    id: "madeira",
    label: "Madeira Polyneon 40",
    threads: MADEIRA_THREADS,
  }),
  isacord: Object.freeze({
    id: "isacord",
    label: "Isacord 40 Polyester",
    threads: ISACORD_THREADS,
  }),
});

/** Resolves a thread chart name (`madeira` or `isacord`). */
export function resolveThreadChart(chart = "madeira") {
  const key = String(chart ?? "madeira").trim().toLowerCase();
  if (key === "madeira" || key === "madeira-polyneon" || key === "polyneon") return THREAD_CHARTS.madeira;
  if (key === "isacord" || key === "isacord-40") return THREAD_CHARTS.isacord;
  throw new Error(`Unsupported thread chart ${JSON.stringify(chart)} (use "madeira" or "isacord")`);
}

// ---------------------------------------------------------------- Perceptual CIE Lab color distance

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** Converts #RRGGBB to CIE Lab [L*, a*, b*] (D65 observer). */
export function hexToLab(hex) {
  const [r8, g8, b8] = rgb(normalizeHex(hex));
  const r = srgbToLinear(r8);
  const g = srgbToLinear(g8);
  const b = srgbToLinear(b8);

  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.072175) / 1.0;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;

  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Computes CIE76 Delta E perceptual colour distance between two hex colours. */
export function deltaE(hexA, hexB) {
  const [l1, a1, b1] = hexToLab(hexA);
  const [l2, a2, b2] = hexToLab(hexB);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/**
 * Matches a brand hex colour to its closest thread in `chart` (`"madeira"` or `"isacord"`).
 * When `printfulOnly` is true (Madeira only), restricts candidates to Printful's fixed 15-colour set.
 */
export function matchThreadColor(hex, { chart = "madeira", printfulOnly = false, token, name } = {}) {
  const sourceHex = normalizeHex(hex);
  const chartSpec = resolveThreadChart(chart);
  const pool =
    printfulOnly && chartSpec.id === "madeira"
      ? chartSpec.threads.filter((t) => t.printfulStandard)
      : chartSpec.threads;

  let best = pool[0];
  let bestDist = Infinity;
  for (const candidate of pool) {
    const d = deltaE(sourceHex, candidate.hex);
    if (d < bestDist) {
      bestDist = d;
      best = candidate;
    }
  }

  let note;
  if (chartSpec.id === "madeira" && !best.printfulStandard) {
    note = "Commercial Madeira spot thread (outside Printful's 15-thread standard set; use a local embroiderer, Coloreel Unlimited Color, or a mono colourway).";
  }

  return {
    sourceHex,
    ...(token ? { paletteToken: token } : {}),
    ...(name ? { paletteName: name } : {}),
    chart: chartSpec.id,
    chartLabel: chartSpec.label,
    code: best.code,
    name: best.name,
    threadHex: best.hex,
    deltaE: +bestDist.toFixed(2),
    printfulStandard: best.printfulStandard,
    source: best.source,
    ...(note ? { note } : {}),
  };
}

/** Looks up the matching palette token/name for `hex` in `brand.palette`, if present. */
export function findBrandPaletteEntry(brand, hex) {
  const norm = normalizeHex(hex);
  for (const [token, entry] of Object.entries(brand?.palette ?? {})) {
    if (entry?.hex && normalizeHex(entry.hex) === norm) {
      return { token, name: entry.name ?? token, hex: norm };
    }
  }
  return null;
}

/** Maps every colour in `brand.palette` to a thread colour in `chart`. */
export function mapBrandPaletteToThreads(brand, { chart = "madeira", printfulOnly = false } = {}) {
  return Object.entries(brand?.palette ?? {}).map(([token, entry]) =>
    matchThreadColor(entry.hex, { chart, printfulOnly, token, name: entry.name ?? token }),
  );
}

/** Formats a digitizer-ready plain-text thread sheet for an embroidery design. */
export function formatThreadListText({
  brandName,
  productLabel,
  placementLabel,
  colourway,
  garmentHex,
  artworkWidthIn,
  artworkHeightIn,
  hoopWidthIn,
  hoopHeightIn,
  chartLabel,
  threads,
  paletteThreads = [],
}) {
  const mm = (inches) => (inches * 25.4).toFixed(1);
  const lines = [
    `${brandName} — Embroidery Digitizer Specification`,
    `Product:    ${productLabel} (${placementLabel})`,
    `Colourway:  ${colourway} (garment ${normalizeHex(garmentHex)})`,
    `Artwork:    ${artworkWidthIn.toFixed(2)} × ${artworkHeightIn.toFixed(2)} in (${mm(artworkWidthIn)} × ${mm(artworkHeightIn)} mm)`,
    `Hoop area:  ${hoopWidthIn.toFixed(2)} × ${hoopHeightIn.toFixed(2)} in (${mm(hoopWidthIn)} × ${mm(hoopHeightIn)} mm)`,
    `Chart:      ${chartLabel}`,
    `Threads:    ${threads.length} colour${threads.length === 1 ? "" : "s"} (flat stitch only, zero gradients)`,
    "",
    "Design threads (stitch order):",
  ];

  threads.forEach((t, idx) => {
    const label = t.paletteName ? `${t.paletteName} (${t.sourceHex})` : t.sourceHex;
    const std = t.chart === "madeira" ? (t.printfulStandard ? " [Printful-15]" : " [Spot / Coloreel]") : "";
    lines.push(`  ${idx + 1}. ${t.chart.toUpperCase()} ${t.code} — ${t.name} (${t.threadHex})  <- ${label}  dE=${t.deltaE}${std}`);
    if (t.note) lines.push(`     Note: ${t.note}`);
  });

  if (paletteThreads.length > 0) {
    lines.push("", `Full ${brandName} palette thread reference (${chartLabel}):`);
    for (const t of paletteThreads) {
      const label = t.paletteName ? `${t.paletteName} (${t.sourceHex})` : t.sourceHex;
      const std = t.chart === "madeira" ? (t.printfulStandard ? " [Printful-15]" : " [Spot]") : "";
      lines.push(`  - ${label} -> ${t.chart.toUpperCase()} ${t.code} ${t.name} (${t.threadHex}, dE=${t.deltaE})${std}`);
    }
  }

  lines.push(
    "",
    "Digitizer notes:",
    "  - Minimum satin stitch / line width: 0.05 in (1.27 mm).",
    "  - Minimum negative-space gap: 0.04 in (1.0 mm).",
    "  - Flat solid fills only; no gradients, shading fades, or DST/PES auto-conversion included.",
    "",
  );
  return lines.join("\n");
}
