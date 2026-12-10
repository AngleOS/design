// The web fonts (src/fonts.mjs, design#127, design#146): the font reader, the fallback metrics and the self-hosted
// lib/fonts.css's copy of them, the token stacks that name them, the CDN's hashed files and fonts.css in dist/fonts/,
// the headers the CDN gives them, the bucket's CORS policy, and the README's list of URLs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CDN_FACES, CDN_FONTS_URL, FALLBACKS, LATIN, SYSTEM_FONTS, avgWidth, cdnFonts, fallbackFaces, fallbackOverrides, ttfMetrics } from "../src/fonts.mjs";
import { CACHE, cdnPlan, distFiles } from "../src/cdn.mjs";
import { stacks } from "../src/tokens.mjs";

const root = new URL("..", import.meta.url).pathname;
const metrics = (file) => ttfMetrics(readFileSync(join(root, file.startsWith("Michroma") ? "fonts/michroma" : "fonts/geist", file)));

test("ttfMetrics reads Geist's em, typo metrics and advance widths", () => {
  const sans = metrics("Geist-Regular.ttf"), mono = metrics("GeistMono-Regular.ttf");
  assert.deepEqual([sans.unitsPerEm, sans.ascent, sans.descent, sans.lineGap], [1000, 1005, 295, 0]);
  assert.ok(sans.advance("m") > sans.advance("i"), "proportional");
  assert.equal(sans.advance(" "), 250);
  for (const ch of "aim W.") assert.equal(mono.advance(ch), 600, ch);
  assert.ok(Math.abs(avgWidth(mono) - 600) < 1e-9);
});

test("the fallbacks take Geist's space: size-adjust from the width ratio, vertical metrics divided by it", () => {
  // Geist Mono is 600/1000 wide and Courier New 1229/2048, so size-adjust is about 1.
  assert.deepEqual(fallbackOverrides(metrics("GeistMono-Regular.ttf"), SYSTEM_FONTS.mono),
    { "size-adjust": "99.98%", "ascent-override": "100.52%", "descent-override": "29.50%", "line-gap-override": "0.00%" });
  const sans = fallbackOverrides(metrics("Geist-Regular.ttf"), SYSTEM_FONTS.sans);
  const adjust = parseFloat(sans["size-adjust"]) / 100;
  assert.ok(adjust > 1.03 && adjust < 1.08, sans["size-adjust"]); // Geist sets a little wider than Arial
  assert.equal(sans["ascent-override"], `${(100.5 / adjust).toFixed(2)}%`);
});

test("Michroma's fallback matches its capitals: a far wider Arial, its tall ascent scaled down to fit", () => {
  const caps = fallbackOverrides(metrics("Michroma-Regular.ttf"), SYSTEM_FONTS.sans, { caps: true });
  assert.deepEqual(caps, { "size-adjust": "142.74%", "ascent-override": "81.00%", "descent-override": "18.61%", "line-gap-override": "0.00%" });
  // Lower case would give nearly the same size (Michroma's capitals and Arial's are in about the same ratio).
  const lower = parseFloat(fallbackOverrides(metrics("Michroma-Regular.ttf"), SYSTEM_FONTS.sans)["size-adjust"]);
  assert.ok(Math.abs(lower - 142.74) < 2, `${lower}`);
});

test("SYSTEM_FONTS widths match Liberation Sans and Mono, or Arial and Courier New, where installed", (t) => {
  const found = [
    ["/usr/share/fonts/truetype/liberation", "LiberationSans-Regular.ttf", "LiberationMono-Regular.ttf"],
    ["/System/Library/Fonts/Supplemental", "Arial.ttf", "Courier New.ttf"],
  ].find(([dir, sans]) => existsSync(join(dir, sans)));
  if (!found) return t.skip("neither Liberation nor Arial installed");
  const [dir, ...files] = found;
  for (const [key, file] of [["sans", files[0]], ["mono", files[1]]]) {
    const m = ttfMetrics(readFileSync(join(dir, file)));
    assert.equal(m.unitsPerEm, SYSTEM_FONTS[key].unitsPerEm);
    assert.equal(avgWidth(m).toFixed(2), SYSTEM_FONTS[key].width.toFixed(2), file);
    assert.equal(avgWidth(m, { caps: true }).toFixed(1), SYSTEM_FONTS[key].capsWidth.toFixed(1), `${file} in capitals`);
  }
});

test("lib/fonts.css declares every fallback face, as fallbackFaces() generates it from the fonts' metrics", () => {
  const css = readFileSync(join(root, "lib/fonts.css"), "utf8");
  const declared = css.split("\n").filter((l) => /^@font-face \{ font-family: "[^"]+ Fallback";/.test(l)).join("\n");
  assert.equal(declared, fallbackFaces(), "lib/fonts.css's Fallback faces are stale: paste in fallbackFaces()'s output (src/fonts.mjs)");
  assert.deepEqual(FALLBACKS.map((f) => f.family), ["Geist", "Geist Mono", "Michroma"]);
  // Every Latin subset there covers LATIN, the range Michroma Fallback is limited to.
  const ranges = [...css.matchAll(/unicode-range: ([^;]+);/g)].map(([, r]) => r);
  assert.ok(ranges.length >= 7);
  for (const r of ranges) assert.equal(r, LATIN);
});

test("the token stacks put each brand font's Fallback face right after it", () => {
  assert.match(stacks.display, /^"Michroma", "Michroma Fallback", "Geist", /);
  assert.match(stacks.sans, /^"Geist", "Geist Fallback", /);
  assert.match(stacks.mono, /^"Geist Mono", "Geist Mono Fallback", /);
  for (const file of ["theme.css", "angle.css", "tailwind.css", "angle.scss"]) {
    const css = readFileSync(join(root, "dist/tokens", file), "utf8");
    for (const stack of Object.values(stacks)) assert.ok(css.includes(stack), `dist/tokens/${file} is stale: npm run build`);
  }
});

test("dist/fonts/ holds each Latin subset under a hash of its bytes, the licence, and fonts.css", () => {
  const built = cdnFonts();
  for (const face of CDN_FACES) {
    const src = readFileSync(join(root, `fonts/geist/${face.file}-latin.woff2`));
    const path = `fonts/geist/${face.file}-latin.${createHash("sha256").update(src).digest("hex").slice(0, 8)}.woff2`;
    assert.ok(built.some((f) => f.path === path), path);
    assert.deepEqual(readFileSync(join(root, "dist", path)), src, `dist/${path} is stale: npm run build`);
  }
  assert.deepEqual(distFiles(join(root, "dist")).filter((f) => f.startsWith("fonts/")), built.map((f) => f.path).sort());
  assert.deepEqual(readFileSync(join(root, "dist/fonts/geist/OFL.txt")), readFileSync(join(root, "fonts/geist/OFL.txt")));
});

test("fonts.css points every face at its CDN URL, swaps, and declares the metric-matched fallbacks", () => {
  const css = readFileSync(join(root, "dist/fonts/fonts.css"), "utf8");
  assert.equal(css, cdnFonts().find((f) => f.path === "fonts/fonts.css").data);
  const faces = [...css.matchAll(/@font-face \{([^}]*)\}/g)].map(([, f]) => f);
  const web = faces.filter((f) => f.includes("url("));
  assert.equal(web.length, CDN_FACES.length);
  for (const face of CDN_FACES) {
    const rule = web.find((f) => f.includes(`font-family: "${face.family}";`) && f.includes(`font-weight: ${face.weight};`));
    assert.ok(rule, `${face.family} ${face.weight}`);
    const url = /url\("([^"]+)"\)/.exec(rule)[1];
    assert.ok(url.startsWith(CDN_FONTS_URL) && existsSync(join(root, "dist/fonts", url.slice(CDN_FONTS_URL.length))), url);
    assert.match(url, new RegExp(`/${face.file}-latin\\.[0-9a-f]{8}\\.woff2$`));
    assert.match(rule, /font-display: swap;/);
  }
  for (const [family, local] of [["Geist Fallback", "Arial"], ["Geist Mono Fallback", "Courier New"]]) {
    const rule = faces.find((f) => f.includes(`font-family: "${family}";`));
    assert.ok(rule, family);
    assert.match(rule, new RegExp(`src: local\\("${local}"\\)`));
    for (const p of ["size-adjust", "ascent-override", "descent-override", "line-gap-override"]) assert.match(rule, new RegExp(`${p}: \\d+\\.\\d\\d%;`));
  }
  assert.match(css, /font-family: "Geist", "Geist Fallback", Arial, sans-serif;/);
  assert.match(css, /fonts\/geist\/OFL\.txt/);
});

test("the CDN serves the fonts as font/woff2, immutable, and fonts.css and the licence for a day", () => {
  const plan = cdnPlan(distFiles(join(root, "dist")));
  const group = (path) => plan.find((g) => g.files.includes(path));
  const woff2 = cdnFonts().filter((f) => f.path.endsWith(".woff2")).map((f) => f.path);
  assert.equal(woff2.length, 6);
  for (const f of woff2) assert.deepEqual([group(f).contentType, group(f).cacheControl], ["font/woff2", CACHE.immutable], f);
  assert.deepEqual([group("fonts/fonts.css").contentType, group("fonts/fonts.css").cacheControl], ["text/css; charset=utf-8", CACHE.day]);
  assert.deepEqual([group("fonts/geist/OFL.txt").contentType, group("fonts/geist/OFL.txt").cacheControl], ["text/plain; charset=utf-8", CACHE.day]);
});

test("the bucket's CORS policy lets any origin GET and HEAD, as cross-origin @font-face needs", () => {
  const { rules } = JSON.parse(readFileSync(join(root, "src/cdn-cors.json"), "utf8"));
  assert.ok(rules.some((r) => r.allowed.origins.includes("*") && ["GET", "HEAD"].every((m) => r.allowed.methods.includes(m))));
});

test("the README lists every published font URL", () => {
  const readme = readFileSync(join(root, "README.md"), "utf8");
  for (const f of cdnFonts()) assert.ok(readme.includes(`https://cdn.anglehq.net/brand/${f.path}`), f.path);
});
