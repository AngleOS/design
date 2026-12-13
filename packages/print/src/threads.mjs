// Embroidery thread-colour matching (Madeira Polyneon 40 and Isacord 40) using perceptual CIE Lab Delta E.
// Pure JS (runs identically in Node CLI and Storybook browser).
// Standard Printful 15-thread Madeira Polyneon set aligns with kb/Print kit ordering.md.
import { normalizeHex, rgb } from "./color.mjs";

/**
 * Madeira Polyneon 40 thread catalog.
 * Entries marked `printfulStandard: true` are Printful's fixed 15-colour standard embroidery palette.
 * Additional commercial Madeira Polyneon 40 shades allow commercial digitizers to match brand spot colours accurately.
 */
export const MADEIRA_THREADS = Object.freeze([
  // Printful 15-colour standard Madeira Polyneon 40 set
  Object.freeze({ chart: "madeira", code: "1801", name: "White", hex: "#FFFFFF", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1800", name: "Black", hex: "#000000", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1718", name: "Grey", hex: "#96A1A8", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1672", name: "Old Gold", hex: "#A67843", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1951", name: "Gold", hex: "#FFCC00", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1987", name: "Orange", hex: "#E25C27", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1910", name: "Flamingo", hex: "#CC3366", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1839", name: "Red", hex: "#CC3333", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1784", name: "Maroon", hex: "#660000", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1966", name: "Navy", hex: "#333366", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1842", name: "Royal", hex: "#005397", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1695", name: "Aqua", hex: "#3399FF", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1832", name: "Purple", hex: "#6B5294", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1751", name: "Kelly Green", hex: "#01784E", printfulStandard: true }),
  Object.freeze({ chart: "madeira", code: "1848", name: "Kiwi Green", hex: "#7BA35A", printfulStandard: true }),

  // Commercial Madeira Polyneon 40 spot threads
  Object.freeze({ chart: "madeira", code: "1804", name: "Natural Cream", hex: "#FAF5EE", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1970", name: "Warm Linen", hex: "#F5ECE0", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1810", name: "Silver", hex: "#C8C8C8", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1918", name: "Charcoal", hex: "#2C2C2C", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1851", name: "Hunter Green", hex: "#145237", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1949", name: "Chartreuse Lime", hex: "#DCEB2B", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1725", name: "Honey Gold", hex: "#F2B84B", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1921", name: "Warm Amber", hex: "#D98D54", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1635", name: "Terracotta", hex: "#9E4B1E", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1758", name: "Espresso", hex: "#30231B", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1759", name: "Dark Roast", hex: "#241D18", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1954", name: "Dusty Rose", hex: "#C7758D", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1633", name: "Deep Rose", hex: "#94475E", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1620", name: "Soft Blush", hex: "#E7B4C3", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1912", name: "Dusty Lilac", hex: "#A38BD6", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1732", name: "Deep Plum", hex: "#241B2F", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1989", name: "Sage Leaf", hex: "#9DBF98", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1676", name: "Slate Blue", hex: "#4B6785", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1843", name: "Midnight Navy", hex: "#1A2742", printfulStandard: false }),
  Object.freeze({ chart: "madeira", code: "1693", name: "Deep Teal", hex: "#0E6E6E", printfulStandard: false }),
]);

/** Isacord 40 Polyester thread catalog. */
export const ISACORD_THREADS = Object.freeze([
  Object.freeze({ chart: "isacord", code: "0015", name: "White", hex: "#FFFFFF", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0020", name: "Black", hex: "#000000", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0112", name: "Lead Grey", hex: "#96A1A8", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0142", name: "Sterling Silver", hex: "#C8C8C8", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "4174", name: "Charcoal", hex: "#2C2C2C", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "5510", name: "Forest Green", hex: "#145237", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "5415", name: "Emerald", hex: "#01784E", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0310", name: "Electric Lime", hex: "#DFEB2A", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "5633", name: "Kiwi", hex: "#7BA35A", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0504", name: "Canary Gold", hex: "#FFCC00", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0822", name: "Honey Gold", hex: "#F2B84B", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0933", name: "Old Gold", hex: "#A67843", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "1311", name: "Warm Amber", hex: "#D98D54", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "1352", name: "Terracotta", hex: "#9C4A1A", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "1304", name: "Flame Orange", hex: "#E25C27", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "1902", name: "Red", hex: "#CC3333", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "2123", name: "Maroon", hex: "#660000", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "2224", name: "Dusty Rose", hex: "#C7758D", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "2333", name: "Deep Rose", hex: "#94475E", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "2550", name: "Flamingo", hex: "#CC3366", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "2920", name: "Lilac", hex: "#A38BD6", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "2830", name: "Purple", hex: "#6B5294", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "2764", name: "Deep Plum", hex: "#241B2F", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "3554", name: "Navy", hex: "#333366", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "3622", name: "Royal Blue", hex: "#005397", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "3820", name: "Aqua", hex: "#3399FF", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "5833", name: "Sage", hex: "#9DBF98", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0761", name: "Cream", hex: "#FAF5EE", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "0781", name: "Linen", hex: "#F5ECE0", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "1366", name: "Espresso", hex: "#30231B", printfulStandard: false }),
  Object.freeze({ chart: "isacord", code: "1375", name: "Dark Roast", hex: "#241D18", printfulStandard: false }),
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
