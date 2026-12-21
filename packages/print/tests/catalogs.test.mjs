// Vendor catalog integrity tests for @angleos/print (AngleOS/projects#2093, design#324).
// Every row of a vendor catalog (thread, ink, or fabric codes) must carry an https:// `source` URL to the vendor's
// chart and must never copy a hex value from @angleos/brand's palette (a brand palette hex in a vendor row means it
// was copied instead of looked up).
import assert from "node:assert/strict";
import { test } from "node:test";
import { palette as anglePalette } from "@angleos/brand";
import {
  family as angleGamesFamily,
  hues as angleGamesHues,
  neutrals as angleGamesNeutrals,
} from "@angleos/brand/angle-games";
import * as printPkg from "../src/index.mjs";
import {
  GARMENT_BLANKS,
  GARMENT_BLANK_CATALOG,
  ISACORD_THREADS,
  MADEIRA_THREADS,
  THREAD_CHARTS,
  normalizeHex,
} from "../src/index.mjs";

const PLACEHOLDER_HOSTS = new Set(["localhost", "127.0.0.1", "example.com", "example.org", "example.net"]);

/** Collects every hex in @angleos/brand's Angle and Angle Games palettes, keyed by uppercase #RRGGBB. */
function brandPaletteHexes() {
  const entries = new Map();
  for (const [k, v] of Object.entries(anglePalette)) {
    entries.set(normalizeHex(v.hex), `@angleos/brand palette.${k}`);
  }
  for (const [k, v] of Object.entries(angleGamesHues)) {
    entries.set(normalizeHex(v.hex), `@angleos/brand/angle-games hues.${k}`);
  }
  for (const [k, v] of Object.entries(angleGamesNeutrals)) {
    entries.set(normalizeHex(v.hex), `@angleos/brand/angle-games neutrals.${k}`);
  }
  for (const [k, v] of Object.entries(angleGamesFamily)) {
    const h = normalizeHex(v.hex);
    if (!entries.has(h)) entries.set(h, `@angleos/brand/angle-games family.${k}`);
  }
  return entries;
}

const BRAND_HEXES = brandPaletteHexes();

/** Validates a vendor chart `source` URL (must be https:// on a real vendor hostname). */
function validateSourceUrl(source) {
  if (typeof source !== "string" || source.trim() === "") return "missing source URL";
  let parsed;
  try {
    parsed = new URL(source);
  } catch {
    return `invalid source URL ${JSON.stringify(source)}`;
  }
  if (parsed.protocol !== "https:") return `source URL must use https: (${JSON.stringify(source)})`;
  const host = parsed.hostname.toLowerCase();
  if (!host.includes(".") || PLACEHOLDER_HOSTS.has(host) || /\.(example|test|invalid|localhost)$/.test(host)) {
    return `source URL must point to a real vendor host (${JSON.stringify(source)})`;
  }
  return null;
}

/**
 * Validates every row of a vendor catalog (threads, inks, fabrics).
 * Pure gamut endpoints `#FFFFFF` / `#000000` are allowed only on rows explicitly named White / Black (since official
 * charts define e.g. Madeira 1801 White and Isacord 0015 White as `#FFFFFF`). Every other `@angleos/brand` palette
 * hex is rejected.
 */
function validateVendorCatalog(catalogName, rows, paletteHexes = BRAND_HEXES) {
  const problems = [];
  if (!Array.isArray(rows) || rows.length === 0) {
    return [`${catalogName}: expected non-empty array of vendor rows`];
  }

  const seenCodes = new Set();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const label = `${catalogName}[${i}] (${row?.code ?? row?.id ?? "unknown"} ${row?.name ?? ""})`.trim();

    if (!row || typeof row !== "object") {
      problems.push(`${label}: row is not an object`);
      continue;
    }

    const sourceErr = validateSourceUrl(row.source);
    if (sourceErr) problems.push(`${label}: ${sourceErr}`);

    if (typeof row.code !== "string" || row.code.trim() === "") {
      problems.push(`${label}: missing vendor code`);
    } else {
      const codeKey = `${row.chart ?? row.vendor ?? catalogName}:${row.code}`;
      if (seenCodes.has(codeKey)) problems.push(`${label}: duplicate vendor code ${JSON.stringify(row.code)}`);
      seenCodes.add(codeKey);
    }

    if (typeof row.name !== "string" || row.name.trim() === "") {
      problems.push(`${label}: missing vendor colour name`);
    }

    let hex;
    try {
      hex = normalizeHex(row.hex);
    } catch {
      problems.push(`${label}: invalid hex ${JSON.stringify(row.hex)}`);
      continue;
    }

    const brandMatch = paletteHexes.get(hex);
    if (brandMatch) {
      const isPureWhiteNamedWhite = hex === "#FFFFFF" && /\bwhite\b/i.test(String(row.name ?? ""));
      const isPureBlackNamedBlack = hex === "#000000" && /\bblack\b/i.test(String(row.name ?? ""));
      if (!isPureWhiteNamedWhite && !isPureBlackNamedBlack) {
        problems.push(`${label}: hex ${hex} matches ${brandMatch} (copied from brand palette, not looked up)`);
      }
    }
  }

  return problems;
}

/** Discovers every exported array of hex-bearing swatch rows in @angleos/print so future catalogs are checked automatically. */
function exportedCatalogs() {
  const found = [];
  for (const [exportName, value] of Object.entries(printPkg)) {
    if (Array.isArray(value) && value.length > 0 && value.every((r) => r && typeof r === "object" && "hex" in r)) {
      found.push([exportName, value]);
    }
  }
  return found;
}

test("every vendor catalog in @angleos/print has sourced rows and zero copied @angleos/brand palette hexes", () => {
  const catalogs = exportedCatalogs();
  const names = catalogs.map(([n]) => n);
  assert.ok(names.includes("MADEIRA_THREADS"), "discovers MADEIRA_THREADS");
  assert.ok(names.includes("ISACORD_THREADS"), "discovers ISACORD_THREADS");
  assert.ok(names.includes("GARMENT_BLANK_CATALOG"), "discovers GARMENT_BLANK_CATALOG");

  for (const [name, rows] of catalogs) {
    assert.deepEqual(validateVendorCatalog(name, rows), [], `${name} catalog check`);
  }
  for (const [chartId, chart] of Object.entries(THREAD_CHARTS)) {
    assert.deepEqual(validateVendorCatalog(`THREAD_CHARTS.${chartId}`, chart.threads), []);
  }
});

test("GARMENT_BLANKS matches the sourced GARMENT_BLANK_CATALOG 1:1 with zero copied brand palette hexes", () => {
  assert.deepEqual(
    Object.keys(GARMENT_BLANKS).sort(),
    GARMENT_BLANK_CATALOG.map((r) => r.id).sort(),
  );
  for (const row of GARMENT_BLANK_CATALOG) {
    assert.equal(GARMENT_BLANKS[row.id], row.hex, `GARMENT_BLANKS.${row.id}`);
  }
});

test("matchThreadColor exposes the row's vendor chart source URL", () => {
  const m = printPkg.matchThreadColor("#E3EF26", { chart: "madeira" });
  assert.equal(validateSourceUrl(m.source), null);
  const p = printPkg.matchThreadColor("#07120F", { chart: "madeira", printfulOnly: true });
  assert.equal(validateSourceUrl(p.source), null);
  const i = printPkg.matchThreadColor("#E3EF26", { chart: "isacord" });
  assert.equal(validateSourceUrl(i.source), null);
});

test("validator fails on rows with missing, non-HTTPS, or placeholder source URLs", () => {
  const badRows = [
    { chart: "madeira", code: "1999", name: "No Source", hex: "#123456" },
    { chart: "madeira", code: "1998", name: "Empty Source", hex: "#123457", source: "" },
    { chart: "madeira", code: "1997", name: "Plain Text", hex: "#123458", source: "Madeira USA chart" },
    { chart: "madeira", code: "1996", name: "Insecure HTTP", hex: "#123459", source: "http://www.madeirausa.com/chart.pdf" },
    { chart: "madeira", code: "1995", name: "Placeholder Host", hex: "#12345A", source: "https://example.com/chart.pdf" },
  ];
  const problems = validateVendorCatalog("BAD_SOURCES", badRows);
  assert.equal(problems.length, badRows.length, problems.join("\n"));
  assert.match(problems[0], /missing source URL/);
  assert.match(problems[1], /missing source URL/);
  assert.match(problems[2], /invalid source URL/);
  assert.match(problems[3], /must use https:/);
  assert.match(problems[4], /real vendor host/);
});

test("validator fails on rows whose hex is copied from @angleos/brand's palette (Angle or Angle Games)", () => {
  const url = "https://www.madeirausa.com/resources";
  const copiedRows = [
    { chart: "madeira", code: "9001", name: "Fake Pear", hex: anglePalette.pear.hex, source: url },
    { chart: "madeira", code: "9002", name: "Fake Castleton", hex: anglePalette.castleton.hex, source: url },
    { chart: "madeira", code: "9003", name: "Fake Night", hex: anglePalette.night.hex, source: url },
    { chart: "madeira", code: "9004", name: "Fake Jet", hex: anglePalette.jet.hex, source: url },
    { chart: "madeira", code: "9005", name: "Fake Silver", hex: anglePalette.silver.hex, source: url },
    { chart: "madeira", code: "9006", name: "Chartreuse", hex: anglePalette.white.hex, source: url },
    { chart: "isacord", code: "9007", name: "Fake Petal", hex: angleGamesHues.petal.hex, source: url },
    { chart: "isacord", code: "9008", name: "Fake Dusk", hex: angleGamesNeutrals.dusk.hex, source: url },
  ];
  const problems = validateVendorCatalog("COPIED_PALETTE", copiedRows);
  assert.equal(problems.length, copiedRows.length, problems.join("\n"));
  for (const p of problems) assert.match(p, /copied from brand palette/);
});

test("validator fails on malformed hex and duplicate vendor codes", () => {
  const url = "https://www.madeirausa.com/resources";
  const problems = validateVendorCatalog("BAD_ROWS", [
    { chart: "madeira", code: "1801", name: "Super White", hex: "#FFFFFF", source: url },
    { chart: "madeira", code: "1801", name: "Duplicate", hex: "#123456", source: url },
    { chart: "madeira", code: "1802", name: "Bad Hex", hex: "not-a-hex", source: url },
  ]);
  assert.equal(problems.length, 2, problems.join("\n"));
  assert.match(problems[0], /duplicate vendor code/);
  assert.match(problems[1], /invalid hex/);
});
