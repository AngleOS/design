// The brand's invariants: approved colourways stay legible, the marks keep the source geometry, and the container
// formats are well formed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkThemeContrast, parseThemeBlocks } from "@angleos/ui/checks";
import { colourways, contrast, lockups, luminance, palette, place, rgb, scale, scales, ICON, WORD } from "../lib/brand.js";
import { ase, icns, ico, jpegSize, png, pngAsync, pngSize } from "../src/formats.mjs";
import { themes } from "../lib/theme.js";
import { tokens } from "../src/tokens.mjs";

const P = (k) => palette[k].hex;

test("every colourway's logo stands out from its ground (WCAG non-text 3:1)", () => {
  for (const [k, c] of Object.entries(colourways)) {
    if (!c.ground) continue;
    // `light` is the guide's own hero (p. 6): Pear on white, for print and art, never UI. Its wordmark must pass.
    if (k !== "light") assert.ok(contrast(P(c.mark), P(c.ground)) >= 3, `${k}: mark ${contrast(P(c.mark), P(c.ground)).toFixed(2)}:1`);
    assert.ok(contrast(P(c.word), P(c.ground)) >= 4.5, `${k}: wordmark ${contrast(P(c.word), P(c.ground)).toFixed(2)}:1`);
  }
});

test("contrast matches WCAG's reference values", () => {
  assert.equal(contrast("#000000", "#FFFFFF").toFixed(1), "21.0");
  assert.equal(contrast(P("pear"), "#FFFFFF").toFixed(1), "1.3");
});

test("the horizontal lockup keeps the source logo's geometry", () => {
  // angle-logo-on-night.svg: viewBox="33.1758 48.3203 93.6484 11.3633".
  assert.equal(+lockups.horizontal.w.toFixed(4), 93.6484);
  assert.equal(+lockups.horizontal.h.toFixed(4), 11.3633);
  assert.equal(ICON.d.length, 1);
  assert.equal(WORD.d.length, 5);
});

test("place centres a lockup at the width asked", () => {
  const g = place("icon", { cx: 100, cy: 50, width: 62.6016, mark: "#000" });
  assert.match(g, /^<g transform="translate\(68\.6992 38\.6367\) scale\(2\)">/);
});

test("tint scales run light to dark around the colour", () => {
  for (const s of Object.values(scales)) {
    const steps = Object.keys(s).map(Number);
    assert.deepEqual(steps, [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]);
    for (let i = 1; i < steps.length; i++) assert.ok(contrast(s[steps[i]], "#FFFFFF") > contrast(s[steps[i - 1]], "#FFFFFF"));
  }
});

test("tokens carry every palette colour in every format", () => {
  const t = tokens();
  for (const c of Object.values(palette)) {
    for (const f of ["angle.css", "angle.scss", "angle.tokens.json"]) assert.ok(t[f].includes(c.hex), `${f} lacks ${c.name}`);
  }
  assert.doesNotThrow(() => JSON.parse(t["angle.tokens.json"]));
});

test("PNG, ICO and ICNS are well formed", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
  const a = png(svg, 16), b = png(svg, 32);
  assert.deepEqual(pngSize(b), { w: 32, h: 32 });
  const i = ico([a, b]);
  assert.equal(i.readUInt16LE(2), 1);
  assert.equal(i.readUInt16LE(4), 2);
  assert.equal(i[6 + 16], 32);
  assert.equal(i.readUInt32LE(6 + 8), a.length);
  assert.equal(i.readUInt32LE(6 + 12), 6 + 16 * 2);
  const sizes = Object.fromEntries([16, 32, 64, 128, 256, 512, 1024].map((s) => [s, png(svg, s)]));
  const m = icns(sizes);
  assert.equal(m.subarray(0, 4).toString(), "icns");
  assert.equal(m.readUInt32BE(4), m.length);
});

test("ASE holds named RGB swatches", () => {
  const f = ase([{ name: "Pear", rgb: [227, 239, 38] }]);
  assert.equal(f.subarray(0, 4).toString(), "ASEF");
  assert.equal(f.readUInt32BE(8), 1);
  assert.equal(f.subarray(f.length - 2 - 12 - 4, f.length - 2 - 12).toString(), "RGB ");
});

test("jpegSize reads a JPEG's frame size", () => {
  // SOI, then a baseline SOF0 for 7×5.
  const j = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x05, 0x00, 0x07, 0x03]);
  assert.deepEqual(jpegSize(j), { w: 7, h: 5 });
});

test("night scale shades 600–950 follow the black-mix shade rule and ship in every token format", () => {
  const expectedShades = {
    500: "#07120F",
    600: "#060E0C",
    700: "#040B09",
    800: "#030706",
    900: "#010403",
    950: "#010202",
  };
  const weights = { 600: 0.8, 700: 0.6, 800: 0.4, 900: 0.2, 950: 0.1 };
  const baseRgb = rgb(palette.night.hex);
  assert.equal(scales.night[500], expectedShades[500]);
  for (const [step, weight] of Object.entries(weights)) {
    const computed =
      "#" + baseRgb.map((v) => Math.round(v * weight).toString(16).padStart(2, "0")).join("").toUpperCase();
    assert.equal(scales.night[step], computed, `night-${step} follows black-mix rule`);
    assert.equal(scales.night[step], expectedShades[step], `night-${step} matches expected hex`);
  }

  const t = tokens();
  const json = JSON.parse(t["angle.tokens.json"]);
  const gpl = readFileSync(new URL("../dist/tokens/angle.gpl", import.meta.url), "utf8");
  const aseBuf = readFileSync(new URL("../dist/tokens/angle.ase", import.meta.url));
  for (const [step, hex] of Object.entries(scales.night)) {
    assert.ok(t["angle.css"].includes(`--angle-night-${step}: ${hex};`), `angle.css night-${step}`);
    assert.ok(t["angle.scss"].includes(`$angle-night-${step}: ${hex};`), `angle.scss night-${step}`);
    assert.ok(t["tailwind.css"].includes(`--color-night-${step}: ${hex};`), `tailwind.css night-${step}`);
    assert.equal(json.color["night-scale"][step].$value, hex, `angle.tokens.json night-${step}`);
    assert.ok(gpl.includes(`Night ${step}`), `angle.gpl Night ${step}`);
    // ASE stores swatch names as UTF-16BE.
    const utf16be = Buffer.from(`Night ${step}`, "utf16le").swap16();
    assert.ok(aseBuf.includes(utf16be), `angle.ase Night ${step}`);
  }
});

test("sunken differs from and sits below background on every theme, with AA contrast for text and code", () => {
  const css = readFileSync(new URL("../dist/tokens/theme.css", import.meta.url), "utf8");
  assert.equal(themes.night.colors.sunken, scales.night[700]);
  assert.equal(themes.jet.colors.sunken, scale(palette.jet.hex)[700]);
  assert.equal(themes.castleton.colors.sunken, scales.castleton[700]);

  for (const [k, t] of Object.entries(themes)) {
    const { background, sunken } = t.colors;
    assert.notEqual(sunken.toUpperCase(), background.toUpperCase(), `${k}: sunken differs from background`);
    assert.ok(luminance(sunken) < luminance(background), `${k}: sunken (${sunken}) is darker than background (${background})`);
    if (t.scheme === "light") {
      assert.ok(contrast(sunken, background) >= 1.1, `${k}: light sunken is visibly distinct from background (${contrast(sunken, background).toFixed(2)}:1)`);
    }
    for (const fg of ["foreground", "muted-foreground", "destructive", "code-keyword", "code-string", "code-title", "code-number", "code-attr", "code-green"]) {
      assert.ok(contrast(t.colors[fg], sunken) >= 4.5, `${k}: ${fg} on sunken (${contrast(t.colors[fg], sunken).toFixed(2)}:1)`);
    }
    const blockMatch = css.match(new RegExp(`\\.angle-${k} \\{[^}]*--sunken: ([^;]+);`));
    assert.ok(blockMatch, `.angle-${k} sets --sunken in theme.css`);
    assert.equal(blockMatch[1].trim(), sunken, `.angle-${k} --sunken matches theme.js`);
  }
  assert.match(css, /^:root \{[^}]*--sunken: #EEF2ED;/m);
  assert.match(css, /^\.dark \{[^}]*--sunken: #040B09;/m);
});

test("the Angle UI theme: each one a colourway, its text pairs readable (WCAG AA), in theme.css", () => {
  const css = readFileSync(new URL("../dist/tokens/theme.css", import.meta.url), "utf8");
  for (const [k, t] of Object.entries(themes)) {
    assert.ok(colourways[k], k);
    for (const [bg, fg] of [["background", "foreground"], ["card", "card-foreground"], ["primary", "primary-foreground"],
      ["muted", "muted-foreground"], ["sidebar", "sidebar-foreground"], ["background", "caution"], ["card", "caution"],
      ["background", "success"], ["card", "success"],
      ["muted", "code-keyword"], ["muted", "code-string"], ["muted", "code-title"], ["muted", "code-number"],
      ["muted", "code-attr"], ["muted", "code-green"]]) {
      assert.ok(contrast(t.colors[bg], t.colors[fg]) >= 4.5, `${k}: ${fg} on ${bg}`);
    }
    assert.match(css, new RegExp(`\\.angle-${k} \\{\\n  color-scheme: ${t.scheme};\\n  --background: ${t.colors.background};`));
  }
  assert.match(css, /^\.dark \{\n  color-scheme: dark;\n  --background: #07120F;/m);
});

test("Night's built focus rings use castleton-300, keep Pear for primary actions, and hold 3:1 against every Night surface", () => {
  const css = readFileSync(new URL("../dist/tokens/theme.css", import.meta.url), "utf8");
  const blocks = parseThemeBlocks(css);
  const nightSurfaces = [
    "background",
    "card",
    "popover",
    "secondary",
    "muted",
    "accent",
    "input",
    "sidebar",
    "sidebar-accent",
  ];
  const ringPairs = [
    ...nightSurfaces.map((background) => ({ foreground: "ring", background, minRatio: 3 })),
    ...["background", "sidebar", "sidebar-accent"].map((background) => ({
      foreground: "sidebar-ring",
      background,
      minRatio: 3,
    })),
  ];

  for (const selector of [".dark", ".angle-night"]) {
    assert.equal(blocks[selector]?.ring, scales.castleton[300], `${selector} --ring is castleton-300`);
    assert.equal(blocks[selector]?.["sidebar-ring"], scales.castleton[300], `${selector} --sidebar-ring is castleton-300`);
    assert.equal(blocks[selector]?.primary, palette.pear.hex, `${selector} --primary stays Pear`);
    assert.equal(blocks[selector]?.["sidebar-primary"], palette.pear.hex, `${selector} --sidebar-primary stays Pear`);
  }

  assert.deepEqual(
    checkThemeContrast(css, { file: "dist/tokens/theme.css", selectors: [".dark", ".angle-night"], pairs: ringPairs }),
    [],
  );

  // Guard against a future darker pick: castleton-400 fails 3:1 on hover/secondary/muted/accent and input surfaces.
  const darkerCss = css.replaceAll(`--ring: ${scales.castleton[300]};`, `--ring: ${scales.castleton[400]};`);
  const darkerIssues = checkThemeContrast(darkerCss, {
    file: "dist/tokens/theme.css",
    selectors: [".dark", ".angle-night"],
    pairs: ringPairs,
  });
  for (const surface of ["secondary", "muted", "accent", "input", "sidebar-accent"]) {
    assert.ok(
      darkerIssues.some((v) => v.message.includes(`.dark: --ring on --${surface}`)),
      `castleton-400 must fail 3:1 on Night's --${surface}`,
    );
  }
});

test("--angle-line holds 3:1 contrast on every UI colourway across theme.css and brand tokens", () => {
  const expected = {
    night: "pear",
    jet: "pear",
    castleton: "pear",
    pear: "night",
    silver: "jet",
    paper: "castleton",
  };
  const t = tokens();
  const committedTheme = readFileSync(new URL("../dist/tokens/theme.css", import.meta.url), "utf8");
  assert.equal(committedTheme, t["theme.css"], "dist/tokens/theme.css matches tokens()");
  const json = JSON.parse(t["angle.tokens.json"]);

  const lineIn = (css, selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = css.match(new RegExp(`^${escaped} \\{[^}]*--angle-line: ([^;]+);`, "m"));
    assert.ok(m, `${selector}: --angle-line declaration found`);
    return m[1].trim();
  };

  for (const [k, lineName] of Object.entries(expected)) {
    const lineHex = P(lineName);
    assert.equal(lineIn(committedTheme, `.angle-${k}`), lineHex, `theme.css .angle-${k} --angle-line`);
    assert.equal(lineIn(t["angle.css"], `.angle-${k}`), `var(--angle-${lineName})`, `angle.css .angle-${k} --angle-line`);
    assert.ok(t["angle.scss"].includes(`"${k}": (ground: $angle-${colourways[k].ground}, mark: $angle-${colourways[k].mark}, word: $angle-${colourways[k].word}, line: $angle-${lineName}),`), `angle.scss ${k}`);
    assert.equal(json.colourway[k].line.$value, `{color.${lineName}}`, `angle.tokens.json ${k}`);
    assert.ok(contrast(lineHex, themes[k].colors.background) >= 3, `${k}: --angle-line on theme background`);
    assert.ok(contrast(lineHex, P(colourways[k].ground)) >= 3, `${k}: --angle-line on colourway ground`);
  }
  assert.equal(lineIn(committedTheme, ":root"), P("castleton"), "theme.css :root (Paper) --angle-line");
  assert.equal(lineIn(committedTheme, ".dark"), P("pear"), "theme.css .dark (Night) --angle-line");
  // `light` is print and hero art on white (p. 6; not for UI), so its line stays Pear.
  assert.equal(lineIn(t["angle.css"], ".angle-light"), "var(--angle-pear)");
  assert.equal(json.colourway.light.line.$value, "{color.pear}");
});

test("index.d.ts ThemeColor matches the keys of themes[colourway].colors", () => {
  const dts = readFileSync(new URL("../lib/index.d.ts", import.meta.url), "utf8");
  const match = dts.match(/export type ThemeColor =([\s\S]*?);/);
  assert.ok(match, "ThemeColor declaration found in lib/index.d.ts");
  const declared = [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
  for (const [k, t] of Object.entries(themes)) {
    assert.deepEqual(Object.keys(t.colors).sort(), declared, `${k}: ThemeColor in lib/index.d.ts matches themes.${k}.colors`);
  }
});

test("each Finder folder renders at every icns size with the mark on its front", async () => {
  const { FOLDERS, folder } = await import("../src/compose.mjs");
  assert.deepEqual(Object.keys(FOLDERS), ["blue", "castleton", "night"]);
  for (const v of Object.keys(FOLDERS)) {
    const svg = folder(v);
    assert.ok(svg.includes(FOLDERS[v].mark), `${v}: the mark is drawn in its colour`);
    for (const s of [16, 1024]) assert.deepEqual(pngSize(png(svg, s)), { w: s, h: s });
  }
  assert.ok(contrast(FOLDERS.castleton.mark, FOLDERS.castleton.front[0]) >= 3, "Pear reads on the Castleton front");
});

test("a labelled card escapes its text, aligns it with the logo's left edge and renders; an unlabelled one has no text", async () => {
  const { card } = await import("../src/compose.mjs");
  const svg = card(1280, 640, "night", { label: { title: "r&d", line: "a <b>" } });
  assert.ok(svg.includes(">R&amp;D</text>"), "the title is upper-cased and escaped");
  assert.ok(svg.includes(">a &lt;b&gt;</text>"), "the line is escaped");
  const logoX = svg.match(/<g transform="translate\(([\d.]+) [\d.]+\) scale\(/)[1];   // place()'s lockup group
  const xs = [...svg.matchAll(/<text x="([\d.]+)"/g)].map((m) => m[1]);
  assert.deepEqual(xs, [logoX, logoX], "title and line start at the logo's left edge");
  assert.deepEqual(pngSize(await pngAsync(svg, 1280)), { w: 1280, h: 640 });
  for (const [W, H] of [[1200, 630], [1280, 640], [1500, 500], [1584, 396]]) assert.ok(!card(W, H, "night").includes("<text"), `${W}×${H}`);
});

test("the GitHub profile cover sets the signature's tagline under the logo, on a transparent ground", async () => {
  const { profile } = await import("../src/compose.mjs");
  const { SIGNATURE } = await import("../lib/signature.js");
  for (const [cw, mark] of [["paper", "castleton"], ["night", "pear"]]) {
    const svg = profile(cw);
    assert.ok(svg.includes(`>${SIGNATURE.tagline.join(" \u2022 ")}</text>`), `${cw}: the tagline, verbatim`);
    assert.ok(svg.includes(P(mark)), `${cw}: the mark in ${mark}`);
    assert.ok(!svg.includes("<rect"), `${cw}: no ground`);
    assert.deepEqual(pngSize(await pngAsync(svg, 1600)), { w: 1600, h: 300 });
  }
});

test("pngAsync matches png output and reclaims native resvg memory across large renders", async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#07120F"/></svg>';
  assert.deepEqual(await pngAsync(svg, 64), png(svg, 64));

  // Warm up allocator with one 3200×1800 render (~23 MB raw RGBA), then repeat 8× (~184 MB if leaked).
  await pngAsync(svg, 3200);
  const baseline = process.memoryUsage().rss;
  for (let i = 0; i < 8; i++) await pngAsync(svg, 3200);
  const growthMiB = (process.memoryUsage().rss - baseline) / (1024 * 1024);
  assert.ok(growthMiB < 64, `expected bounded RSS after 8× 3200×1800 renders, grew by ${growthMiB.toFixed(1)} MiB`);
});
