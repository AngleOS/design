// Renders dist/angle-games/, the Angle Games client brand, from lib/angle-games.js and Angle's own marks: logos,
// app icons, social art, web tokens, the Godot theme and fonts, a contrast report and a brand board. src/build.mjs
// calls it with its own writer, so every file lands in the manifest and CI's stale-dist check covers it.
import { readFileSync } from "node:fs";
import { motif, n } from "../../lib/brand.js";
import {
  hues, neutrals, family, scales, themes, colourways, themePairs, colourwayPairs, color, radius,
} from "../../lib/angle-games.js";
import { themeTres, tokenData, tokenCfg, FONT_FILES } from "../../lib/angle-games-godot.js";
import { fontPath, lockups, place, resolve, heightAt, doc, sparkle, petal, altLockup, CLEAR } from "./logo.mjs";
import { loadFont, layout } from "./text.mjs";
import { tokens } from "./tokens.mjs";
import { angleGamesDesignMd } from "./design.mjs";

const G = "angle-games";
/** A bundled font file by name: Geist-*.ttf from fonts/geist/, Nunito-*.ttf from fonts/nunito/. */
export const fontFile = (f) => new URL(`../../fonts/${f.startsWith("Nunito") ? "nunito" : "geist"}/${f}`, import.meta.url);
const text = (str, x, y, size, file, fill, { anchor = "start", spacing: sp = 0 } = {}) => {
  const font = loadFont(file);
  const w = layout(font, str, 0, 0, size, { spacing: sp }).width;
  const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  return `<path fill="${fill}" d="${layout(font, str, x0, y, size, { spacing: sp }).d}"/>`;
};

export const lockupNames = ["horizontal", "vertical", "mark"];
const baseWidth = { horizontal: 512, vertical: 256, mark: 256 };
const pngWidth = { horizontal: 1600, vertical: 800, mark: 800 };

export function logoSvg(kind, cwName) {
  const W = baseWidth[kind];
  const H = heightAt(kind, W);
  return doc(W, H, place(kind, resolve(cwName), { cx: W / 2, cy: H / 2, width: W }));
}

export function iconSvg(size, cwName, { rounded = true } = {}) {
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

export function faviconSvg(cwName = "dusk") {
  const cw = resolve(cwName);
  const markW = 32 * 0.7;
  const s = markW / lockups.mark.w;
  return doc(32, 32,
    `<rect width="32" height="32" rx="9" fill="${cw.ground}"/><g transform="translate(${n((32 - markW) / 2)} ${n((32 - lockups.mark.h * s) / 2)}) scale(${n(s)})">${lockups.mark.draw(cw)}</g>`);
}

// A deterministic drift of petals around a protected centre, so a banner never changes between builds.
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

export function bannerSvg(W, H, cwName, { tagline, lockupWidth, taglineSize, offsetY = 0 } = {}) {
  const cw = resolve(cwName);
  const dark = cwName !== "cream";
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

export const TAGLINE = "Cozy worlds, made with care.";

/** The Godot files for a game's res://<resPath>: both themes, the tokens, the fonts the themes name and their licence. */
export function godotFiles(resPath = "res://brand/") {
  const files = {};
  for (const name of Object.keys(themes)) files[`angle_games_${name}.tres`] = themeTres(name, resPath);
  files["angle_games_tokens.cfg"] = tokenCfg() + "\n";
  files["angle_games_tokens.json"] = JSON.stringify(tokenData(), null, 2) + "\n";
  // Godot only loads fonts from inside the project, so the fonts the theme names travel with it.
  for (const file of new Set(Object.values(FONT_FILES))) files[`fonts/${file}`] = readFileSync(fontFile(file));
  files["fonts/OFL-Geist.txt"] = readFileSync(new URL("../../fonts/geist/OFL.txt", import.meta.url));
  files["fonts/OFL-Nunito.txt"] = readFileSync(new URL("../../fonts/nunito/OFL.txt", import.meta.url));
  return files;
}

/** A divider: a thin rule that fades out at both ends, with a twinkle between two small petals. */
function divider(dark) {
  const W = 1200, H = 48, cy = H / 2;
  const line = dark ? color("lilac-400") : color("lilac-300");
  const petalC = dark ? color("petal-300") : color("petal-500");
  const spark = dark ? color("honey-400") : color("lilac-600");
  return doc(W, H,
    `<defs><linearGradient id="dl" x1="0" x2="1"><stop offset="0" stop-color="${line}" stop-opacity="0"/><stop offset="1" stop-color="${line}" stop-opacity="0.9"/></linearGradient>` +
    `<linearGradient id="dr" x1="0" x2="1"><stop offset="0" stop-color="${line}" stop-opacity="0.9"/><stop offset="1" stop-color="${line}" stop-opacity="0"/></linearGradient></defs>` +
    `<rect x="120" y="${cy - 1}" width="${W / 2 - 190 - 120}" height="2" rx="1" fill="url(#dl)"/>` +
    `<rect x="${W / 2 + 70}" y="${cy - 1}" width="${W / 2 - 190 - 120}" height="2" rx="1" fill="url(#dr)"/>` +
    petal(W / 2 - 44, cy, 22, -35, petalC) + sparkle(W / 2, cy, 13, spark) + petal(W / 2 + 44, cy, 22, 35, petalC),
    "divider");
}

/** A status badge: a rounded pill with a small dot, its label outlined in Nunito SemiBold. */
function badge(label, fill, ink, dot) {
  const size = 22, padX = 22, H = 44;
  const w = layout(loadFont(fontPath.nunitoSemibold), label, 0, 0, size).width;
  const W = Math.ceil(padX * 2 + 14 + 10 + w);
  return doc(W, H, `<rect width="${W}" height="${H}" rx="${H / 2}" fill="${fill}"/><circle cx="${padX + 7}" cy="${H / 2}" r="6" fill="${dot}"/>` +
    text(label, padX + 24, H / 2 + size * 0.35, size, fontPath.nunitoSemibold, ink), label);
}

function contrastReport() {
  const L = ["# Angle Games contrast", "", "Generated by `npm run build` from `lib/angle-games.js`; tests/angle-games.test.mjs fails if any pair drops",
    "below its minimum. WCAG 2 ratios: text needs 4.5:1 (AA), UI edges and the focus ring 3:1.", ""];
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
  return L.join("\n");
}

function board() {
  const W = 1600;
  const H = 1624;
  const pad = 64;
  const [GEIST, GEIST_MED, GEIST_SEMI] = [fontPath.regular, fontPath.medium, fontPath.semibold];
  let b = `<rect width="${W}" height="${H}" fill="${color("cream")}"/>`;
  b += text("ANGLE GAMES BRAND", pad, 84, 22, GEIST_SEMI, color("petal-700"), { spacing: 0.14 });
  b += text("A softer branch of Angle", pad, 142, 54, fontPath.nunitoBold, color("ink"));
  b += text("The Angle icon and wordmark, unchanged, plus a twinkle and a lowercase “games” in Nunito SemiBold.", pad, 184, 20, GEIST, "#6A5873");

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

  let y = 228 + 2 * 204 + 24;
  const small = (cwName, kind, x, w, label, h = 250) => {
    const cw = resolve(cwName);
    const ground = cw.ground ?? (cwName === "mono-ink" ? color("cream") : color("dusk"));
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius.xl}" fill="${ground}"${ground === color("cream") ? ` stroke="#EBDCCB" stroke-width="2"` : ""}/>`;
    s += place(kind, cw, { cx: x + w / 2, cy: y + h / 2 - 12, width: kind === "vertical" ? 140 : kind === "mark" ? 124 : 230 });
    s += text(label, x + 26, y + h - 24, 15, GEIST_MED, ground === color("cream") ? "#6A5873" : "#CDBFD8");
    return s;
  };
  const colW = (W - pad * 2 - 24 * 3) / 4;
  b += small("dusk", "vertical", pad, colW, "stacked / dusk");
  b += small("cream", "vertical", pad + (colW + 24), colW, "stacked / cream");
  b += small("mono-ink", "horizontal", pad + (colW + 24) * 2, colW, "mono ink (light photos)");
  b += small("mono-cream", "horizontal", pad + (colW + 24) * 3, colW, "mono cream (dark photos)");
  y += 274;
  const iconSize = 150;
  const inner = (svg) => svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, "").replace(/<title>.*?<\/title>/, "");
  const iconTile = (cwName, x) => `<g transform="translate(${x} ${y}) scale(${iconSize / 1024})">${inner(iconSvg(1024, cwName))}</g>`;
  b += iconTile("dusk", pad) + iconTile("cream", pad + iconSize + 24);
  b += `<rect x="${pad + iconSize + 24 + 1}" y="${y + 1}" width="${iconSize - 2}" height="${iconSize - 2}" rx="${iconSize * 0.28}" fill="none" stroke="#EBDCCB" stroke-width="2"/>`;
  b += `<g transform="translate(${pad + (iconSize + 24) * 2 + 20} ${y + 20}) scale(${(iconSize - 40) / 32})">${inner(faviconSvg("dusk"))}</g>`;
  b += text("app icon, light and dark; favicon", pad, y + iconSize + 28, 15, GEIST_MED, "#6A5873");
  const tx = pad + (iconSize + 24) * 3 + 40;
  b += text("Nunito", tx, y + 56, 48, fontPath.nunitoBold, color("ink"));
  b += text(TAGLINE, tx, y + 104, 30, fontPath.nunitoSemibold, color("petal-700"));
  b += text("Geist for everything you read: menus, quests and settings.", tx, y + 144, 20, GEIST, color("ink"));
  b += text("Titles and display: Nunito  ·  UI and body: Geist  ·  ANGLE: Angle's own wordmark", tx, y + 176, 15, GEIST_MED, "#6A5873");
  y += iconSize + 56;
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
    steps.forEach(([, hex], i) => { b += `<rect x="${pad + i * w}" y="${y}" width="${w}" height="34" fill="${hex}"/>`; });
    b += text(k, pad, y + 54, 13, GEIST_MED, "#6A5873");
    y += 62;
  }
  return doc(W, H, b, "Angle Games brand board");
}

/** Writes every Angle Games file through the main build's `out` (dist/<path>, recorded in the manifest). */
export async function buildAngleGames({ out, png, ico }) {
  const o = (p, data, note = "") => out(`${G}/${p}`, data, G, note);

  for (const kind of lockupNames) {
    for (const cwName of Object.keys(colourways)) {
      const svg = logoSvg(kind, cwName);
      const note = colourways[cwName].note;
      o(`logo/svg/angle-games-${kind}-${cwName}.svg`, svg, note);
      o(`logo/png/angle-games-${kind}-${cwName}.png`, await png(svg, pngWidth[kind]), note);
    }
  }

  // The approved alternate marks (owner, 2026-12-10, for Angle Games only): 1 outline, 2 outline with the right
  // triangle filled, 3 two-tone. Every other file uses the primary mark, Angle's icon unchanged plus the twinkle.
  const ALT = { 1: "outline", 2: "outline-accent", 3: "two-tone" };
  for (const [v, slug] of Object.entries(ALT)) {
    for (const cwName of Object.keys(colourways)) {
      for (const kind of lockupNames) {
        const W = baseWidth[kind];
        const svg = doc(W, heightAt(kind, W), `<g transform="translate(0 0) scale(${n(W / lockups[kind].w)})">${altLockup(Number(v), kind, resolve(cwName))}</g>`);
        const base = `logo/alternates/angle-games-${kind}-alt${v}-${slug}-${cwName}`;
        o(`${base}.svg`, svg, `approved alternate mark ${v}`);
        o(`${base}.png`, await png(svg, pngWidth[kind]), `approved alternate mark ${v}`);
      }
    }
  }

  for (const cwName of ["dusk", "cream"]) {
    o(`app-icon/angle-games-icon-${cwName}.svg`, iconSvg(1024, cwName));
    o(`app-icon/icon-1024-${cwName}.png`, await png(iconSvg(1024, cwName), 1024), "store listings");
  }
  o("app-icon/icon-512.png", await png(iconSvg(1024, "dusk"), 512), "PWA manifest");
  o("app-icon/icon-192.png", await png(iconSvg(1024, "dusk"), 192), "PWA manifest");
  o("app-icon/apple-touch-icon.png", await png(iconSvg(1024, "dusk", { rounded: false }), 180), "iOS rounds it");
  o("app-icon/favicon.svg", faviconSvg("dusk"));
  o("app-icon/favicon-32.png", await png(faviconSvg("dusk"), 32));
  const fav = [];
  for (const s of [16, 32, 48]) fav.push(await png(faviconSvg("dusk"), s));
  o("app-icon/favicon.ico", ico(fav), "16, 32 and 48 px");
  o("app-icon/site.webmanifest", JSON.stringify({
    name: "Angle Games", short_name: "Angle Games", theme_color: color("dusk"), background_color: color("dusk"), display: "standalone",
    icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }],
  }, null, 2) + "\n", "a starting manifest");

  for (const cwName of ["dusk", "cream"]) {
    const svg = bannerSvg(1200, 630, cwName, { tagline: TAGLINE, lockupWidth: 600, taglineSize: 36 });
    o(`social/og-${cwName}.svg`, svg, "Open Graph, 1200×630");
    o(`social/og-${cwName}.png`, await png(svg, 1200), "Open Graph, 1200×630");
  }
  o("social/github-social-preview.png",
    await png(bannerSvg(1280, 640, "dusk", { tagline: TAGLINE, lockupWidth: 620, taglineSize: 38 }), 1280), "a repo's social preview");
  const xHeader = bannerSvg(1500, 500, "dusk", { tagline: TAGLINE, lockupWidth: 640, taglineSize: 36, offsetY: -8 });
  o("social/x-header.svg", xHeader, "X / Twitter header, 1500×500");
  o("social/x-header.png", await png(xHeader, 1500), "X / Twitter header, 1500×500");
  const liBanner = bannerSvg(1584, 396, "dusk", { tagline: TAGLINE, lockupWidth: 560, taglineSize: 30 });
  o("social/linkedin-banner.svg", liBanner, "LinkedIn banner, 1584×396");
  o("social/linkedin-banner.png", await png(liBanner, 1584), "LinkedIn banner, 1584×396");

  for (const [file, body] of Object.entries(tokens())) o(`tokens/${file}`, body);

  for (const [file, body] of Object.entries(godotFiles())) o(`godot/${file}`, body, "for a game's res://brand/");
  o("godot/icon.svg", iconSvg(128, "dusk"), "a game's project icon");
  o("godot/boot_splash.png",
    await png(bannerSvg(1280, 720, "dusk", { tagline: "A cozy game from Angle Games", lockupWidth: 600, taglineSize: 34 }), 1280), "boot splash");

  // A repo README's art (angle-games' .github/assets/): hero banners, section dividers and status badges.
  for (const cwName of ["dusk", "cream"]) {
    const svg = bannerSvg(1600, 560, cwName, { tagline: TAGLINE, lockupWidth: 720, taglineSize: 44 });
    o(`readme/hero-${cwName}.svg`, svg, "README hero, 1600×560");
    o(`readme/hero-${cwName}.png`, await png(svg, 1600), "README hero, 1600×560");
  }
  o("readme/divider-cream.svg", divider(false), "README section divider");
  o("readme/divider-dusk.svg", divider(true), "README section divider");
  for (const [slug, label, light, dark] of [
    ["in-development", "In development", [color("sage-100"), color("sage-700")], ["#2F3B36", color("sage-300")]],
    ["first-game", "First game", [color("petal-100"), color("petal-600")], ["#3D2A3A", color("petal-300")]],
  ]) {
    o(`readme/badge-${slug}-cream.svg`, badge(label, light[0], color("ink"), light[1]), "README status badge");
    o(`readme/badge-${slug}-dusk.svg`, badge(label, dark[0], "#F8EEE6", dark[1]), "README status badge");
  }

  o("DESIGN.md", angleGamesDesignMd(), "the design system for coding agents: read it before writing UI");
  o("CONTRAST.md", contrastReport());
  const b = board();
  o("angle-games-brand-board.svg", b, "one-glance overview");
  o("angle-games-brand-board.png", await png(b, 1600), "one-glance overview");
}
