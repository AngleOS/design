// The package other projects import: its exports resolve, the SVG and React output is right, the CLI copies, and the
// published files leave out the heavy sources (photography, guidelines, wallpapers).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { logoSvg, logoDataUri, fills, motifSvg, motifDataUri, palette, contrast, themes, ICON_PATHS } from "@angleos/brand";
import { Logo, Mark, Motif } from "@angleos/brand/react";
import { ogFonts, ogLogo, ogMotif, ogPreset, ogTheme } from "@angleos/brand/og";

const root = new URL("..", import.meta.url).pathname;

test("every export in package.json resolves to a file", () => {
  const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  for (const [key, target] of Object.entries(exports)) {
    const files = typeof target === "string" ? [target] : Object.values(target);
    for (const f of files) {
      const path = join(root, f.replace("*", key.endsWith("/*") ? (key.startsWith("./fonts") ? "geist/Geist-Regular.woff2" : key.startsWith("./angle-games") ? "godot/angle_games_cream.tres" : "logo/svg/angle-icon.svg") : ""));
      assert.ok(existsSync(path), `${key} → ${f}`);
    }
  }
});

test("logoSvg colours a lockup by colourway, palette name or CSS colour", () => {
  assert.match(logoSvg({ colourway: "night" }), /fill="#E3EF26".*fill="#FFFFFF"/s);
  assert.match(logoSvg({ mark: "castleton", word: "#123456" }), /fill="#145237".*fill="#123456"/s);
  assert.match(logoSvg({ lockup: "icon", width: 64 }), /width="64" height="23\.\d+"/);
  assert.equal((logoSvg({ lockup: "icon", colourway: "pear" }).match(/<path/g) ?? []).length, ICON_PATHS.length);
  assert.throws(() => logoSvg({ colourway: "neon" }), /no colourway "neon"/);
});

test("with no colours the logo follows the theme's CSS variables, through style", () => {
  const svg = logoSvg();
  assert.match(svg, /style="fill:var\(--angle-mark, #E3EF26\)"/);
  assert.match(svg, /style="fill:var\(--angle-word, currentColor\)"/);
});

test("ground: true draws the colourway's ground with clear space", () => {
  const svg = logoSvg({ colourway: "castleton", ground: true });
  assert.match(svg, new RegExp(`<rect [^>]*fill="${palette.castleton.hex}"`));
  assert.equal(fills({ colourway: "mono-white" }).ground, undefined);
});

test("logoDataUri and motifDataUri are SVG data URIs", () => {
  assert.match(logoDataUri({ colourway: "paper" }), /^data:image\/svg\+xml,%3Csvg/);
  assert.match(motifDataUri({ width: 400, height: 400 }), /^data:image\/svg\+xml,%3Csvg/);
});

test("@angleos/brand/og presets cover every UI colourway with legible contrast and real font files", () => {
  for (const name of Object.keys(themes)) {
    const preset = ogPreset({ colourway: name });
    assert.ok(contrast(preset.theme.foreground, preset.theme.background) >= 4.5, `${name} contrast`);
    assert.match(preset.logo.src, /^data:image\/svg\+xml,/);
    assert.match(preset.backgroundArt.src, /^data:image\/svg\+xml,/);
    assert.ok(preset.logo.width > preset.logo.height);
  }
  assert.equal(ogTheme("night").background, palette.night.hex);
  assert.equal(ogLogo({ height: 80 }).height, 80);
  assert.equal(ogMotif({ size: 500 }).width, 500);
  for (const font of Object.values(ogFonts)) assert.ok(existsSync(font.url), font.name);
  assert.throws(() => ogTheme("neon"), /no UI colourway "neon"/);
});

test("titles are escaped", () => {
  assert.match(logoSvg({ title: `<x> & "y"` }), /aria-label="&lt;x&gt; &amp; &quot;y&quot;"/);
});

test("React: Logo renders an accessible SVG, Mark is decorative, props pass through", () => {
  const logo = renderToStaticMarkup(createElement(Logo, { colourway: "night", className: "h-6" }));
  const open = logo.match(/^<svg[^>]*>/)[0];
  for (const a of ['class="h-6"', 'role="img"', 'aria-label="Angle"']) assert.ok(open.includes(a), a);
  assert.match(logo, /<title>Angle<\/title>/);
  const mark = renderToStaticMarkup(createElement(Mark, {}));
  assert.match(mark, /aria-hidden="true"/);
  assert.doesNotMatch(mark, /<title>/);
});

test("the motif's gradient ids are stable and differ between settings", () => {
  const a = motifSvg({ width: 800, height: 400 });
  assert.equal(a, motifSvg({ width: 800, height: 400 }));
  const id = (s) => s.match(/id="([^"]+)"/)[1];
  assert.notEqual(id(a), id(motifSvg({ width: 800, height: 400, color: "castleton" })));
  assert.match(renderToStaticMarkup(createElement(Motif, { className: "x" })), /preserveAspectRatio="xMaxYMax slice"/);
});

test("the CLI copies a set of files", () => {
  const dir = mkdtempSync(join(tmpdir(), "angle-brand-"));
  execFileSync("node", [join(root, "lib/cli.js"), "web", dir]);
  for (const f of ["favicon.ico", "favicon.svg", "apple-touch-icon.png", "site.webmanifest"]) assert.ok(existsSync(join(dir, f)), f);
  execFileSync("node", [join(root, "lib/cli.js"), "fonts", join(dir, "fonts")]);
  assert.ok(existsSync(join(dir, "fonts/michroma/OFL.txt")) && existsSync(join(dir, "fonts/geist/OFL.txt")));
});

test("fonts.css pairs each Geist face with a Latin subset that comes after it, so an English page loads only subsets", () => {
  const faces = [...readFileSync(join(root, "lib/fonts.css"), "utf8").matchAll(/@font-face \{([^}]*)\}/g)].map(([, f]) => f);
  const full = faces.filter((f) => /geist\/Geist[\w-]*(?<!-latin)\.woff2/.test(f));
  assert.ok(full.length >= 6);
  for (const face of full) {
    const file = face.match(/geist\/(Geist[\w-]+)\.woff2/)[1];
    const at = faces.indexOf(face);
    const subset = faces.findIndex((f) => f.includes(`geist/${file}-latin.woff2`));
    assert.ok(subset > at, `${file}: no Latin subset declared after the full face`);
    assert.match(faces[subset], /unicode-range: U\+0000-00FF,/, file);
    assert.doesNotMatch(face, /unicode-range/, `${file}: the full face is the fallback for every other character`);
    assert.ok(existsSync(join(root, `fonts/geist/${file}-latin.woff2`)), file);
  }
});

test("the package leaves out photography, guidelines and wallpapers, and stays small", () => {
  const [pack] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json"], { cwd: root, encoding: "utf8" }));
  const paths = pack.files.map((f) => f.path);
  for (const heavy of ["dist/photography/", "guidelines/", "dist/wallpaper/", "dist/app-icon/options/", "photography/", "src/"]) {
    assert.ok(!paths.some((p) => p.startsWith(heavy)), heavy);
  }
  assert.ok(paths.includes("lib/index.js") && paths.includes("dist/tokens/angle.css"));
  // Angle + Angle Games + optional manifest subpath/schema stays just over 6 MB (~6.05 MB); photography/wallpapers are >90 MB.
  assert.ok(pack.unpackedSize < 6.2e6, `${(pack.unpackedSize / 1e6).toFixed(2)} MB`);
});
