// Renders every file in assets/, tokens/ and godot/ from src/palette.mjs and @angleos/brand. Node 22+, no design app:
//   npm run build          everything
//   npm run build:godot    only the Godot resources (optionally: --out <dir> --res res://path/)
// The outputs are committed (Godot users shouldn't need npm to open a game), and CI fails when they're stale.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import { motif, themes as angleThemes, n } from "../../../lib/index.js";
import {
  hues, neutrals, family, scales, themes, colourways, themePairs, colourwayPairs, color, radius, spacing, fontSizes,
} from "./palette.mjs";
import { root, fontPath, lockups, place, resolve, heightAt, doc, sparkle, petal, mark, altMark, altLockup, CLEAR, MIN_WIDTH, TWINKLE } from "./logo.mjs";
import { ICON } from "../../../lib/index.js";
import { loadFont, layout } from "./text.mjs";
import { themeTres, tokenData, tokenCfg, FONT_FILES } from "./godot.mjs";

const require = createRequire(import.meta.url);
const brandDir = root;
const argv = process.argv[1] && process.argv[1].endsWith("angle-games/build.mjs") ? process.argv.slice(2) : [];
const only = argv.includes("--godot-only");
const opt = (name, dflt) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : dflt);

const write = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
};
const png = (svg, width) => new Resvg(svg, { fitTo: { mode: "width", value: width }, background: undefined }).render().asPng();
const text = (str, x, y, size, fontFile, fill, { anchor = "start", spacing: sp = 0 } = {}) => {
  const font = loadFont(fontFile);
  const w = layout(font, str, 0, 0, size, { spacing: sp }).width;
  const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  return `<path fill="${fill}" d="${layout(font, str, x0, y, size, { spacing: sp }).d}"/>`;
};
const GEIST = path.join(brandDir, "fonts/geist/Geist-Regular.ttf");
const GEIST_MED = path.join(brandDir, "fonts/geist/Geist-Medium.ttf");
const GEIST_SEMI = path.join(brandDir, "fonts/geist/Geist-SemiBold.ttf");

// ---------------------------------------------------------------- godot

function buildGodot(outDir, resPath) {
  for (const name of Object.keys(themes)) write(path.join(outDir, `angle_games_${name}.tres`), themeTres(name, resPath));
  write(path.join(outDir, "angle_games_tokens.cfg"), tokenCfg() + "\n");
  write(path.join(outDir, "angle_games_tokens.json"), JSON.stringify(tokenData(), null, 2) + "\n");
  // Godot can only load fonts from inside the project, so the fonts the theme names travel with it.
  const sources = {
    "Geist-Regular.ttf": path.join(brandDir, "fonts/geist/Geist-Regular.ttf"),
    "Geist-Medium.ttf": path.join(brandDir, "fonts/geist/Geist-Medium.ttf"),
    "Geist-SemiBold.ttf": path.join(brandDir, "fonts/geist/Geist-SemiBold.ttf"),
    "Geist-Bold.ttf": path.join(brandDir, "fonts/geist/Geist-Bold.ttf"),
    "Nunito-SemiBold.ttf": path.join(root, "fonts/nunito/Nunito-SemiBold.ttf"),
    "Nunito-Bold.ttf": path.join(root, "fonts/nunito/Nunito-Bold.ttf"),
  };
  fs.rmSync(path.join(outDir, "fonts"), { recursive: true, force: true }); // drop fonts a previous build shipped
  fs.mkdirSync(path.join(outDir, "fonts"), { recursive: true });
  for (const file of Object.values(FONT_FILES)) fs.copyFileSync(sources[file], path.join(outDir, "fonts", file));
  fs.copyFileSync(path.join(brandDir, "fonts/geist/OFL.txt"), path.join(outDir, "fonts/OFL-Geist.txt"));
  fs.copyFileSync(path.join(root, "fonts/nunito/OFL.txt"), path.join(outDir, "fonts/OFL-Nunito.txt"));
}

if (only) {
  const out = path.resolve(opt("--out", path.join(root, "dist/brands/angle-games/godot")));
  buildGodot(out, opt("--res", "res://brand/"));
  console.log(`godot resources → ${out}`);
  process.exit(0);
}

// ---------------------------------------------------------------- logo files

const OUT = (...p) => path.join(root, "dist/brands/angle-games", ...p);
const lockupNames = ["horizontal", "vertical", "mark"];
const baseWidth = { horizontal: 512, vertical: 256, mark: 256 };
const pngWidth = { horizontal: 1600, vertical: 800, mark: 800 };

function logoSvg(kind, cwName) {
  const cw = resolve(cwName);
  const W = baseWidth[kind];
  const H = heightAt(kind, W);
  return doc(W, H, place(kind, cw, { cx: W / 2, cy: H / 2, width: W }));
}

for (const kind of lockupNames) {
  for (const cwName of Object.keys(colourways)) {
    const svg = logoSvg(kind, cwName);
    write(OUT(`assets/logo/svg/angle-games-${kind}-${cwName}.svg`), svg);
    write(OUT(`assets/logo/png/angle-games-${kind}-${cwName}.png`), png(svg, pngWidth[kind]));
  }
}

// ---------------------------------------------------------------- approved alternate marks (1-3), mark alone and in both lockups
// Variant 0 (Angle's icon + twinkle) is the primary mark and is what every file above uses.
{
  const ALT = { 1: "outline", 2: "outline-accent", 3: "two-tone" };
  for (const [v, slug] of Object.entries(ALT)) {
    for (const cwName of Object.keys(colourways)) {
      const cw = resolve(cwName);
      for (const kind of ["mark", "horizontal", "vertical"]) {
        const L = lockups[kind];
        // swap the primary mark for the alternate by redrawing: the lockup body is rebuilt from its parts
        const body = altLockup(Number(v), kind, cw);
        const W = baseWidth[kind], H = heightAt(kind, W), sc = W / L.w;
        const svg = doc(W, H, `<g transform="translate(0 0) scale(${n(sc)})">${body}</g>`);
        write(OUT(`assets/logo/alternates/angle-games-${kind}-alt${v}-${slug}-${cwName}.svg`), svg);
        write(OUT(`assets/logo/alternates/angle-games-${kind}-alt${v}-${slug}-${cwName}.png`), png(svg, pngWidth[kind]));
      }
    }
  }
}

// ---------------------------------------------------------------- app icon, favicon

function iconSvg(size, cwName, { rounded = true } = {}) {
  const cw = resolve(cwName);
  const markW = size * 0.56;
  const s = markW / lockups.mark.w;
  const mx = (size - markW) / 2;
  const my = (size - lockups.mark.h * s) / 2;
  const rx = rounded ? size * 0.28 : 0;
  const body = `<rect width="${size}" height="${size}" rx="${n(rx)}" fill="${cw.ground}"/>` +
    `<g transform="translate(${n(mx)} ${n(my)}) scale(${n(s)})">${lockups.mark.draw(cw)}</g>`;
  return doc(size, size, body);
}
const faviconSvg = (cwName = "dusk") => {
  const cw = resolve(cwName);
  const markW = 32 * 0.7;
  const s = markW / lockups.mark.w;
  return doc(32, 32,
    `<rect width="32" height="32" rx="9" fill="${cw.ground}"/><g transform="translate(${n((32 - markW) / 2)} ${n((32 - lockups.mark.h * s) / 2)}) scale(${n(s)})">${lockups.mark.draw(cw)}</g>`);
};

for (const cwName of ["dusk", "cream"]) {
  write(OUT(`assets/app-icon/angle-games-icon-${cwName}.svg`), iconSvg(1024, cwName));
  write(OUT(`assets/app-icon/icon-1024-${cwName}.png`), png(iconSvg(1024, cwName), 1024));
}
write(OUT("assets/app-icon/icon-512.png"), png(iconSvg(1024, "dusk"), 512));
write(OUT("assets/app-icon/icon-192.png"), png(iconSvg(1024, "dusk"), 192));
write(OUT("assets/app-icon/apple-touch-icon.png"), png(iconSvg(1024, "dusk", { rounded: false }), 180)); // iOS rounds it
write(OUT("assets/app-icon/favicon.svg"), faviconSvg("dusk"));
write(OUT("assets/app-icon/favicon-32.png"), png(faviconSvg("dusk"), 32));

// favicon.ico: 16, 32 and 48 px PNG entries
{
  const sizes = [16, 32, 48];
  const imgs = sizes.map((s) => png(faviconSvg("dusk"), s));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((s, i) => {
    const o = 6 + i * 16;
    head.writeUInt8(s, o); head.writeUInt8(s, o + 1); head.writeUInt8(0, o + 2); head.writeUInt8(0, o + 3);
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(imgs[i].length, o + 8); head.writeUInt32LE(offset, o + 12);
    offset += imgs[i].length;
  });
  write(OUT("assets/app-icon/favicon.ico"), Buffer.concat([head, ...imgs]));
}
write(OUT("assets/app-icon/site.webmanifest"), JSON.stringify({
  name: "Angle Games", short_name: "Angle Games", theme_color: color("dusk"), background_color: color("dusk"), display: "standalone",
  icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }],
}, null, 2) + "\n");

// ---------------------------------------------------------------- banners (social/OG, splash)

// A deterministic drift of petals and twinkles around a protected centre, so a banner never changes between builds.
function drift({ W, H, keepOut, palette, count, minLen, maxLen, edge = 0 }) {
  let seed = 20261210;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  let body = "";
  let placed = 0;
  let guard = 0;
  const spots = [];
  while (placed < count && guard++ < 4000) {
    const x = edge + rnd() * (W - edge * 2);
    const y = edge + rnd() * (H - edge * 2);
    const len = minLen + rnd() * (maxLen - minLen);
    const m = len;
    if (x > keepOut.x - m && x < keepOut.x + keepOut.w + m && y > keepOut.y - m && y < keepOut.y + keepOut.h + m) continue;
    if (spots.some((q) => Math.hypot(q.x - x, q.y - y) < (q.len + len) * 1.3)) continue;
    spots.push({ x, y, len });
    const fill = palette[placed % palette.length];
    body += petal(x, y, len, rnd() * 360, fill, `opacity="${n(0.55 + rnd() * 0.4)}" `);
    placed++;
  }
  return body;
}

function bannerSvg(W, H, cwName, { tagline, lockupWidth, taglineSize, offsetY = 0 } = {}) {
  const cw = resolve(cwName);
  const dark = themes[cwName === "cream" ? "cream" : "dusk"].scheme === "dark";
  const lockH = heightAt("horizontal", lockupWidth);
  const gap = taglineSize * 1.25;
  const blockH = lockH + (tagline ? gap + taglineSize * 0.8 : 0);
  const top = (H - blockH) / 2 + offsetY;
  const petals = dark
    ? [color("sage-300"), color("lilac-300"), color("petal-300"), color("honey-300"), color("sage-200"), color("lilac-200")]
    : [color("sage-300"), color("lilac-300"), color("petal-300"), color("honey-300"), color("sage-400"), color("lilac-200")];
  const clear = heightAt("horizontal", lockupWidth) * (CLEAR / lockups.horizontal.h) * 1.6;
  const keepOut = { x: (W - lockupWidth) / 2 - clear, y: top - clear, w: lockupWidth + clear * 2, h: blockH + clear * 2 };
  let body = `<rect width="${W}" height="${H}" fill="${cw.ground}"/>`;
  // Angle's own 45° line motif, softened: round caps, lilac, low and to the right.
  const lines = motif({ W, H, color: dark ? color("lilac-400") : color("lilac-300"), peak: 0.3, id: "ag", size: H * 1.1, x0: W * 0.62, weight: 0.8, diagonals: 4, horizontals: 5 });
  body += `<g stroke-linecap="round">${lines}</g>`;
  body += drift({ W, H, keepOut, palette: petals, count: 22, minLen: H * 0.04, maxLen: H * 0.1, edge: H * 0.075 });
  const twinkles = [[0.1, 0.2, 0.034], [0.9, 0.18, 0.026], [0.84, 0.82, 0.036], [0.14, 0.78, 0.024], [0.62, 0.12, 0.02]];
  for (const [fx, fy, fr] of twinkles) body += sparkle(W * fx, H * fy, H * fr, dark ? color("honey-400") : color("lilac-500"));
  body += place("horizontal", cw, { cx: W / 2, cy: top + lockH / 2, width: lockupWidth });
  if (tagline) {
    body += text(tagline, W / 2, top + lockH + gap + taglineSize * 0.55, taglineSize, fontPath.nunitoSemibold, dark ? color("lilac-200") : color("lilac-700"), { anchor: "middle", spacing: -0.005 });
  }
  return doc(W, H, body);
}

const TAGLINE = "Cozy worlds, made with care.";
for (const cwName of ["dusk", "cream"]) {
  const svg = bannerSvg(1200, 630, cwName, { tagline: TAGLINE, lockupWidth: 600, taglineSize: 36 });
  write(OUT(`assets/social/og-${cwName}.svg`), svg);
  write(OUT(`assets/social/og-${cwName}.png`), png(svg, 1200));
}
// X / GitHub / LinkedIn sized variants are rendered from the same function when a surface needs one; the repo's
// social preview image is the 1280×640 below.
{
  const svg = bannerSvg(1280, 640, "dusk", { tagline: TAGLINE, lockupWidth: 620, taglineSize: 38 });
  write(OUT("assets/social/github-social-preview.png"), png(svg, 1280));
}

// ---------------------------------------------------------------- tokens (web)

const css = (name, v) => `  --${name}: ${v};`;
{
  const L = ["/* Angle Games brand tokens, generated by packages/brand (npm run build). Don't edit: change src/palette.mjs.",
    "   Angle's own tokens stay in @angleos/brand (--angle-*); these extend them. */", ":root {"];
  for (const [k, v] of Object.entries({ ...hues, ...neutrals })) L.push(css(`angle-games-${k}`, v.hex));
  for (const [k, sc] of Object.entries(scales)) for (const [step, hex] of Object.entries(sc)) L.push(css(`angle-games-${k}-${step}`, hex));
  for (const [k, v] of Object.entries(radius)) L.push(css(`angle-games-radius-${k}`, `${v}px`));
  spacing.forEach((v, i) => L.push(css(`angle-games-space-${i + 1}`, `${v}px`)));
  L.push(css("angle-games-font-display", '"Nunito", "Geist", ui-sans-serif, system-ui, sans-serif'), "}", "");
  write(OUT("tokens/angle-games.css"), L.join("\n"));
}
{
  const angleCode = (scheme) => Object.fromEntries(Object.entries(angleThemes[scheme === "dark" ? "night" : "paper"].colors).filter(([k]) => k.startsWith("code-")));
  const charts = [color("petal-500"), color("lilac-500"), color("sage-500"), color("honey-500"), color("fern")];
  const block = (sel, name) => {
    const { scheme, colors } = themes[name];
    const c = { ...colors };
    const sidebar = {
      sidebar: scheme === "dark" ? "#2A2035" : "#FCF1E3", "sidebar-foreground": c.foreground,
      "sidebar-primary": c.primary, "sidebar-primary-foreground": c["primary-foreground"],
      "sidebar-accent": c.accent, "sidebar-accent-foreground": c["accent-foreground"],
      "sidebar-border": c.border, "sidebar-ring": c.ring,
    };
    const all = { ...c, ...sidebar, ...angleCode(scheme) };
    const L = [`${sel} {`, `  color-scheme: ${scheme};`];
    for (const [k, v] of Object.entries(all)) L.push(css(k, v));
    charts.forEach((v, i) => L.push(css(`chart-${i + 1}`, v)));
    L.push(css("radius", "1rem"), "}", "");
    return L.join("\n");
  };
  const head = `/* Angle Games theme for @angleos/ui, generated by packages/brand (npm run build). Don't edit: change src/palette.mjs.
   Import it after the library's styles and Angle's own theme:
     @import "tailwindcss"; @import "@angleos/ui/styles.css"; @import "@angleos/brand/theme.css";
     @import "@angle-games/brand/fonts.css"; @import "@angle-games/brand/theme.css";
   .angle-games is the light theme (Cream); .angle-games-dusk is the dark one: give it .dark as well, for the dark:
   variants. Both set every semantic token @angleos/ui reads, so nothing falls through to Angle's Paper or Night. */
`;
  write(OUT("tokens/theme.css"), head + block(".angle-games", "cream") + block(".angle-games-dusk", "dusk"));
}
{
  const t = {};
  const tok = (v, desc) => ({ $type: "color", $value: v, ...(desc ? { $description: desc } : {}) });
  t.$description = "Angle Games brand tokens, generated by packages/brand (npm run build). Don't edit: change src/palette.mjs. Extends @angleos/brand (Angle's own tokens: @angleos/brand/tokens.json).";
  t.color = {};
  for (const [k, v] of Object.entries({ ...hues, ...neutrals })) t.color[k] = tok(v.hex, `${v.name}. ${v.role}`);
  t.color.fern = tok(family.fern.hex, `Angle's Castleton Green, reused: ${family.fern.role}`);
  for (const [k, sc] of Object.entries(scales)) t.color[`${k}-scale`] = Object.fromEntries(Object.entries(sc).map(([s, v]) => [s, tok(v)]));
  t.theme = {};
  for (const [name, th] of Object.entries(themes)) t.theme[name] = Object.fromEntries(Object.entries(th.colors).map(([k, v]) => [k, tok(v)]));
  t.radius = Object.fromEntries(Object.entries(radius).map(([k, v]) => [k, { $type: "dimension", $value: `${v}px` }]));
  t.spacing = Object.fromEntries(spacing.map((v, i) => [String(i + 1), { $type: "dimension", $value: `${v}px` }]));
  write(OUT("tokens/angle-games.tokens.json"), JSON.stringify(t, null, 2) + "\n");
}

write(OUT("tokens/fonts.css"), `/* Angle Games' display face: Nunito (SIL OFL 1.1), for the "games" in the logo, titles and story headings.
   Body and UI text stay Geist, from @angleos/brand/fonts.css; import that too. Generated: don't edit. */
@font-face { font-family: "Nunito"; font-weight: 600; font-style: normal; font-display: swap; src: url("../fonts/nunito/Nunito-SemiBold.ttf") format("truetype"); }
@font-face { font-family: "Nunito"; font-weight: 700; font-style: normal; font-display: swap; src: url("../fonts/nunito/Nunito-Bold.ttf") format("truetype"); }
`);

// ---------------------------------------------------------------- godot (committed alongside)

buildGodot(OUT("godot"), "res://brand/");
{
  // What a game project wants from the brand besides the theme: its icon and a boot splash.
  const g = OUT("godot");
  write(path.join(g, "icon.svg"), iconSvg(128, "dusk"));
  write(path.join(g, "boot_splash.png"), png(bannerSvg(1280, 720, "dusk", { tagline: "A cozy game from Angle Games", lockupWidth: 600, taglineSize: 34 }), 1280));
  fs.copyFileSync(OUT("assets/logo/svg/angle-games-horizontal-dusk.svg"), path.join(g, "angle-games-horizontal-dusk.svg"));
  fs.copyFileSync(OUT("assets/logo/svg/angle-games-horizontal-cream.svg"), path.join(g, "angle-games-horizontal-cream.svg"));
}

// ---------------------------------------------------------------- contrast report

{
  const L = ["# Contrast", "", "Generated by `npm run build` from `src/palette.mjs`; the tests fail if any pair drops below its minimum.",
    "WCAG 2 ratios: text needs 4.5:1 (AA), UI edges and the focus ring 3:1.", ""];
  for (const name of Object.keys(themes)) {
    L.push(`## Theme: ${name} (${themes[name].scheme})`, "", "| Text / token | On | Ratio | Needs | |", "| --- | --- | --- | --- | --- |");
    const c = themes[name].colors;
    for (const p of themePairs(name)) L.push(`| \`${p.fg}\` ${c[p.fg]} | \`${p.bg}\` ${c[p.bg]} | ${p.ratio.toFixed(2)}:1 | ${p.min}:1 | ${p.ratio >= p.min ? "pass" : "FAIL"} |`);
    L.push("");
  }
  L.push("## Logo colourways", "", "Each graphic part against its ground (Angle's floor for a logo is 3:1).", "", "| Colourway | Ground | Part | Colour | Ratio | |", "| --- | --- | --- | --- | --- | --- |");
  for (const name of Object.keys(colourways)) {
    for (const p of colourwayPairs(name)) L.push(`| ${name} | ${color(colourways[name].ground)} | ${p.part} | ${color(colourways[name][p.part])} | ${p.ratio.toFixed(2)}:1 | ${p.ratio >= p.min ? "pass" : "FAIL"} |`);
  }
  L.push("");
  write(OUT("CONTRAST.md"), L.join("\n"));
}

// ---------------------------------------------------------------- brand board (preview)

{
  const W = 1600;
  const H = 1624;
  const pad = 64;
  let b = `<rect width="${W}" height="${H}" fill="${color("cream")}"/>`;
  b += text("ANGLE GAMES BRAND", pad, 84, 22, GEIST_SEMI, color("petal-700"), { spacing: 0.14 });
  b += text("A softer branch of Angle", pad, 142, 54, fontPath.nunitoBold, color("ink"));
  b += text("The Angle icon and wordmark, unchanged, plus a twinkle and a lowercase \u201Cgames\u201D in Nunito SemiBold.", pad, 184, 20, GEIST, "#6A5873");

  // lockups on grounds
  const tiles = [["dusk", "horizontal"], ["cream", "horizontal"], ["fern", "horizontal"], ["blush", "horizontal"]];
  tiles.forEach(([cwName, kind], i) => {
    const cw = resolve(cwName);
    const tw = (W - pad * 2 - 24) / 2;
    const x = pad + (i % 2) * (tw + 24);
    const y = 228 + Math.floor(i / 2) * 204;
    b += `<rect x="${x}" y="${y}" width="${tw}" height="180" rx="${radius.xl}" fill="${cw.ground}"${cwName === "cream" ? ` stroke="#EBDCCB" stroke-width="2"` : ""}/>`;
    b += place(kind, cw, { cx: x + tw / 2, cy: y + 78, width: 380 });
    b += text(cwName === "blush" ? "blush (secondary)" : cwName, x + 32, y + 150, 15, GEIST_MED, cwName === "dusk" || cwName === "fern" ? "#CDBFD8" : "#6A5873");
  });

  // stacked, mark, app icon, mono
  let y = 228 + 2 * 204 + 24;
  const small = (cwName, kind, x, w, label, h = 250) => {
    const cw = resolve(cwName);
    const ground = cw.ground ?? (cwName === "mono-ink" ? color("cream") : color("dusk"));
    const scheme = { ...cw };
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius.xl}" fill="${ground}"${ground === color("cream") ? ` stroke="#EBDCCB" stroke-width="2"` : ""}/>`;
    s += place(kind, scheme, { cx: x + w / 2, cy: y + h / 2 - 12, width: kind === "vertical" ? 140 : kind === "mark" ? 124 : 230 });
    s += text(label, x + 26, y + h - 24, 15, GEIST_MED, ground === color("cream") ? "#6A5873" : "#CDBFD8");
    return s;
  };
  const colW = (W - pad * 2 - 24 * 3) / 4;
  b += small("dusk", "vertical", pad, colW, "stacked / dusk");
  b += small("cream", "vertical", pad + (colW + 24), colW, "stacked / cream");
  b += small("mono-ink", "horizontal", pad + (colW + 24) * 2, colW, "mono ink (light photos)");
  b += small("mono-cream", "horizontal", pad + (colW + 24) * 3, colW, "mono cream (dark photos)");
  y += 274;
  // icons
  const iconSize = 150;
  const iconTile = (cwName, x) => `<g transform="translate(${x} ${y}) scale(${iconSize / 1024})">${iconSvg(1024, cwName).replace(/^<svg[^>]*>|<\/svg>\s*$/g, "").replace(/<title>.*?<\/title>/, "")}</g>`;
  b += iconTile("dusk", pad) + iconTile("cream", pad + iconSize + 24);
  b += `<rect x="${pad + iconSize + 24 + 1}" y="${y + 1}" width="${iconSize - 2}" height="${iconSize - 2}" rx="${iconSize * 0.28}" fill="none" stroke="#EBDCCB" stroke-width="2"/>`;
  b += `<g transform="translate(${pad + (iconSize + 24) * 2 + 20} ${y + 20}) scale(${(iconSize - 40) / 32})">${faviconSvg("dusk").replace(/^<svg[^>]*>|<\/svg>\s*$/g, "").replace(/<title>.*?<\/title>/, "")}</g>`;
  b += text("app icon, light and dark; favicon", pad, y + iconSize + 28, 15, GEIST_MED, "#6A5873");
  // type specimen
  const tx = pad + (iconSize + 24) * 3 + 40;
  b += text("Nunito", tx, y + 56, 48, fontPath.nunitoBold, color("ink"));
  b += text("Cozy worlds, made with care.", tx, y + 104, 30, fontPath.nunitoSemibold, color("petal-700"));
  b += text("Geist for everything you read: menus, quests and settings.", tx, y + 144, 20, GEIST, color("ink"));
  b += text("Titles and display: Nunito  \u00B7  UI and body: Geist  \u00B7  ANGLE: Angle's own wordmark", tx, y + 176, 15, GEIST_MED, "#6A5873");
  y += iconSize + 56;
  // palette
  b += text("PALETTE", pad, y, 16, GEIST_SEMI, color("petal-700"), { spacing: 0.14 });
  y += 20;
  const swatches = [...Object.entries(hues), ...Object.entries(neutrals), ["fern", family.fern]];
  const sw = (W - pad * 2 - 16 * (swatches.length - 1)) / swatches.length;
  swatches.forEach(([k, v], i) => {
    const x = pad + i * (sw + 16);
    b += `<rect x="${x}" y="${y}" width="${sw}" height="96" rx="${radius.lg}" fill="${v.hex}"${v.hex === neutrals.cream.hex ? ` stroke="#EBDCCB" stroke-width="2"` : ""}/>`;
    b += text(k, x + 4, y + 124, 17, GEIST_SEMI, color("ink"));
    b += text(v.hex, x + 4, y + 146, 14, GEIST, "#6A5873");
  });
  y += 160;
  for (const [k, sc] of Object.entries(scales)) {
    const steps = Object.entries(sc);
    const w = (W - pad * 2) / steps.length;
    steps.forEach(([step, hex], i) => { b += `<rect x="${pad + i * w}" y="${y}" width="${w}" height="34" fill="${hex}"/>`; });
    b += text(k, pad, y + 54, 13, GEIST_MED, "#6A5873");
    y += 62;
  }
  write(OUT("assets/preview/brand-board.png"), png(doc(W, H, b, "Angle Games brand board"), W));
  write(OUT("assets/preview/brand-board.svg"), doc(W, H, b, "Angle Games brand board"));
}

// ---------------------------------------------------------------- previews of each asset (on their grounds)

for (const kind of lockupNames) {
  for (const cwName of Object.keys(colourways)) {
    const cw = resolve(cwName);
    const ground = cw.ground ?? (cwName === "mono-ink" ? color("cream") : color("dusk"));
    const lw = kind === "horizontal" ? 640 : 280;
    const pad = Math.round((CLEAR * lw) / lockups[kind].w) * 4 + 40;
    const W = lw + pad * 2;
    const H = Math.round(heightAt(kind, lw) + pad * 2);
    const svg = doc(W, H, `<rect width="${W}" height="${H}" fill="${ground}"/>` + place(kind, cw, { cx: W / 2, cy: H / 2, width: lw }));
    write(OUT(`assets/preview/all/${kind}-${cwName}.png`), png(svg, W));
  }
}

console.log("built: assets/, tokens/, godot/, CONTRAST.md");
