// Angle Games, the client brand in dist/angle-games/: its themes hold contrast and pass @angleos/ui's theme checks,
// its logos keep Angle's marks, and the Godot theme and the web theme come from the same tokens.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkThemeContrast, checkThemeTokens } from "@angleos/ui/checks";
import { ICON, WORD, palette as angle, scale } from "../lib/brand.js";
import { hues, neutrals, family, scales, themes, colourways, themePairs, colourwayPairs, color, fonts } from "../lib/angle-games.js";
import { GAMES_WORD, angleGamesLockups } from "../lib/angle-games-marks.js";
import { angleGamesOgFonts, ogLogo, ogMotif, ogPreset, ogTheme } from "@angleos/brand/og";
import { themeTres, tokenCfg, FONT_FILES } from "../lib/angle-games-godot.js";
import { pngSize } from "../src/formats.mjs";
import { godotFiles } from "../src/angle-games/build.mjs";
import { angleGamesDesignMd } from "../src/angle-games/design.mjs";
import { fontPath, GAMES_SIZE, GAMES_TRACKING, lockups as buildLockups } from "../src/angle-games/logo.mjs";
import { loadFont, layout, xHeight } from "../src/angle-games/text.mjs";
import { chartColors, themeRadius, tokens } from "../src/angle-games/tokens.mjs";
import { stacks } from "../src/tokens.mjs";

const root = new URL("..", import.meta.url).pathname;
const dist = join(root, "dist/angle-games");
const read = (p) => readFileSync(join(dist, p), "utf8");
const EXTRA = [".angle-games-cream", ".angle-games-dusk"];

test("every Angle Games theme pair holds WCAG AA (4.5:1 text, 3:1 UI edges)", () => {
  for (const name of Object.keys(themes)) {
    for (const p of themePairs(name)) assert.ok(p.ratio >= p.min, `${name}: ${p.fg} on ${p.bg} is ${p.ratio.toFixed(2)}:1, needs ${p.min}:1`);
  }
});

test("every Angle Games logo colourway keeps its parts at 3:1 or better against the ground", () => {
  for (const name of Object.keys(colourways)) {
    for (const p of colourwayPairs(name)) assert.ok(p.ratio >= p.min, `${name}: ${p.part} is ${p.ratio.toFixed(2)}:1`);
  }
});

test("the Angle Games hue scales are Angle's own scale(), and Fern is Angle's Castleton Green", () => {
  for (const [k, v] of Object.entries(hues)) assert.deepEqual(scales[k], scale(v.hex));
  assert.equal(color("fern"), angle.castleton.hex);
});

test("theme.css passes @angleos/ui's checkThemeTokens and checkThemeContrast, and dist/ is fresh", () => {
  const css = read("tokens/theme.css");
  assert.equal(css, tokens()["theme.css"], "dist/angle-games/tokens/ is stale: run npm run build");
  assert.deepEqual(checkThemeTokens(css, { file: "angle-games/theme.css", extraSelectors: EXTRA }), []);
  assert.deepEqual(checkThemeContrast(css, { file: "angle-games/theme.css", selectors: [":root", ".dark", ...EXTRA] }), []);
});

test("Angle Games' sans stack is Angle's own, and its display stack is Nunito over it", () => {
  assert.equal(fonts.sans, stacks.sans);
  assert.equal(fonts.display, `"Nunito", ${stacks.sans}`);
});

test("the Nunito licence declares no Reserved Font Name, and fonts.css loads files that exist", () => {
  const ofl = readFileSync(join(root, "fonts/nunito/OFL.txt"), "utf8");
  assert.match(ofl, /SIL OPEN FONT LICENSE Version 1\.1/);
  assert.doesNotMatch(ofl.split("PREAMBLE")[0], /with Reserved Font Names?/i);
  const css = read("tokens/fonts.css");
  const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
  assert.equal(urls.length, 2);
  for (const u of urls) assert.ok(existsSync(join(dist, "tokens", u)), u);
});

test("the approved alternate marks keep Angle's icon paths and come in every lockup and colourway", () => {
  const files = readdirSync(join(dist, "logo/alternates")).filter((f) => f.endsWith(".svg"));
  assert.equal(files.length, 3 * 3 * Object.keys(colourways).length);
  for (const f of files) {
    const svg = read(`logo/alternates/${f}`);
    assert.doesNotMatch(svg, /<text|font-family|NaN/, f);
    if (!f.includes("-mark-")) for (const d of WORD.d) assert.ok(svg.includes(d), `${f}: wordmark path changed`);
  }
});

test("every Angle Games logo SVG carries Angle's icon and wordmark paths verbatim, palette colours only, no text", () => {
  const allowed = new Set([
    ...Object.values(hues).map((c) => c.hex), ...Object.values(neutrals).map((c) => c.hex),
    ...Object.values(scales).flatMap((s) => Object.values(s)), angle.castleton.hex,
  ].map((h) => h.toUpperCase()));
  const files = readdirSync(join(dist, "logo/svg"));
  assert.equal(files.length, 18);
  for (const f of files) {
    const svg = read(`logo/svg/${f}`);
    for (const d of ICON.d) assert.ok(svg.includes(d), `${f}: icon path changed`);
    if (!f.includes("-mark-")) for (const d of WORD.d) assert.ok(svg.includes(d), `${f}: wordmark path changed`);
    for (const m of svg.matchAll(/(?:fill|stroke)="(#[0-9A-Fa-f]{6})"/g)) assert.ok(allowed.has(m[1].toUpperCase()), `${f}: ${m[1]} is not a palette colour`);
    assert.doesNotMatch(svg, /<text|font-family/, `${f}: text must be outlined`);
  }
});

test("every Angle Games SVG's outlined text is valid path data", () => {
  const svgs = (dir) => readdirSync(join(dist, dir), { recursive: true }).filter((f) => f.endsWith(".svg")).map((f) => join(dir, f));
  for (const f of svgs("")) assert.doesNotMatch(read(f), /NaN|undefined/, f);
});

test("the Angle Games app icons, social images and splash have the sizes the platforms ask for", () => {
  const size = (p) => { const { w, h } = pngSize(readFileSync(join(dist, p))); return [w, h]; };
  assert.deepEqual(size("app-icon/icon-1024-dusk.png"), [1024, 1024]);
  assert.deepEqual(size("app-icon/icon-512.png"), [512, 512]);
  assert.deepEqual(size("app-icon/apple-touch-icon.png"), [180, 180]);
  assert.deepEqual(size("social/og-dusk.png"), [1200, 630]);
  assert.deepEqual(size("social/og-cream.png"), [1200, 630]);
  assert.deepEqual(size("social/github-social-preview.png"), [1280, 640]);
  assert.deepEqual(size("social/x-header.png"), [1500, 500]);
  assert.deepEqual(size("social/linkedin-banner.png"), [1584, 396]);
  assert.deepEqual(size("godot/boot_splash.png"), [1280, 720]);
});

test("dist/angle-games/DESIGN.md is current, complete, and exported as @angleos/brand/angle-games/DESIGN.md", () => {
  const committed = read("DESIGN.md");
  assert.equal(committed, angleGamesDesignMd(), "dist/angle-games/DESIGN.md is stale: run npm run build");
  for (const [k, c] of [...Object.entries(hues), ...Object.entries(neutrals), ["fern", family.fern]]) {
    assert.ok(committed.includes(c.hex) && committed.includes(c.name) && committed.includes(c.role), `palette ${k}`);
  }
  for (const [k, s] of Object.entries(scales)) for (const [step, h] of Object.entries(s)) assert.ok(committed.includes(h), `${k}-${step}`);
  for (const k of Object.keys(colourways)) assert.ok(committed.includes(`\`${k}\``), `colourway ${k}`);
  for (const sel of EXTRA) assert.ok(committed.includes(sel), `theme selector ${sel}`);
  for (const f of ["Geist", "Geist Mono", "Nunito"]) assert.ok(committed.includes(f), `font ${f}`);
  assert.ok(committed.includes(themeRadius), `radius ${themeRadius}`);
  assert.ok(committed.includes(`--chart-${chartColors.length}`), "chart series");
  assert.ok(committed.includes("@angleos/brand/angle-games/theme.css"), "themeImport");
  const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(exports["./angle-games/DESIGN.md"], "./dist/angle-games/DESIGN.md");
  const [pack] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json"], { cwd: root, encoding: "utf8" }));
  for (const p of [
    "dist/angle-games/DESIGN.md",
    "dist/angle-games/social/github-social-preview.png",
    "dist/angle-games/social/x-header.png",
    "dist/angle-games/social/linkedin-banner.png",
  ]) {
    assert.ok(pack.files.some((f) => f.path === p), `pack missing ${p}`);
  }
});

test("the brand book (dist/index.html) previews the Angle Games brand board and social headers", () => {
  const html = readFileSync(join(root, "dist/index.html"), "utf8");
  for (const asset of [
    "angle-games/angle-games-brand-board.png",
    "angle-games/social/og-dusk.png",
    "angle-games/social/og-cream.png",
    "angle-games/social/x-header.png",
    "angle-games/social/linkedin-banner.png",
    "angle-games/DESIGN.md",
  ]) {
    assert.ok(html.includes(asset), `brand book missing ${asset}`);
  }
});

test("pure-JS Angle Games marks match fontkit's live outline and lockup geometry", () => {
  const font = loadFont(fontPath.nunitoSemibold);
  const size = (WORD.h * GAMES_SIZE) / (xHeight(font) / font.unitsPerEm);
  const probe = layout(font, "games", 0, 0, size, { spacing: GAMES_TRACKING });
  const live = layout(font, "games", -probe.bbox.x1, 0, size, { spacing: GAMES_TRACKING });
  assert.equal(GAMES_WORD.d, live.d);
  for (const kind of ["horizontal", "vertical", "mark"]) {
    assert.ok(Math.abs(angleGamesLockups[kind].w - buildLockups[kind].w) < 1e-6, `${kind} width`);
    assert.ok(Math.abs(angleGamesLockups[kind].h - buildLockups[kind].h) < 1e-6, `${kind} height`);
  }
});

test("@angleos/brand/og provides Angle Games presets for cream and dusk with contrast and real font files", () => {
  for (const cw of ["cream", "dusk"]) {
    const preset = ogPreset({ colourway: cw });
    assert.deepEqual(preset, ogPreset({ brand: "angle-games", colourway: cw }));
    assert.equal(preset.theme.background, themes[cw].colors.background);
    assert.equal(preset.theme.foreground, themes[cw].colors.foreground);
    assert.equal(preset.theme.fontFamily, "Nunito");
    assert.equal(preset.theme.bodyFontFamily, "Geist");
    assert.equal(preset.logo.alt, "Angle Games");
    assert.match(preset.logo.src, /^data:image\/svg\+xml,%3Csvg/);
    assert.match(preset.backgroundArt.src, /^data:image\/svg\+xml,%3Csvg/);
    assert.ok(preset.logo.width > preset.logo.height);
    assert.equal(preset.backgroundArt.position, "bottom-right");
    const svg = decodeURIComponent(preset.logo.src.replace("data:image/svg+xml,", ""));
    for (const d of ICON.d) assert.ok(svg.includes(d), `${cw}: icon path`);
    for (const d of WORD.d) assert.ok(svg.includes(d), `${cw}: wordmark path`);
  }
  assert.deepEqual(ogPreset({ brand: "angle-games" }), ogPreset({ colourway: "dusk" }));
  assert.equal(ogTheme("cream").background, themes.cream.colors.background);
  assert.equal(ogLogo({ colourway: "dusk", lockup: "vertical", height: 60 }).height, 60);
  assert.equal(ogMotif({ colourway: "cream", size: 400 }).width, 400);
  const cssMix = "color-mix(in srgb, #C7758D 60%, white)";
  assert.ok(decodeURIComponent(ogMotif({ colourway: "dusk", color: cssMix }).src).includes(`fill="${cssMix}"`));
  assert.ok(decodeURIComponent(ogMotif({ colourway: "dusk", color: "pear" }).src).includes(`fill="${angle.pear.hex}"`));
  for (const font of Object.values(angleGamesOgFonts)) assert.ok(existsSync(font.url), font.name);
  assert.throws(() => ogTheme("toString"), /no UI colourway "toString"/);
  assert.throws(() => ogPreset({ colourway: "toString" }), /no UI colourway "toString"/);
  assert.throws(() => ogLogo({ colourway: "dusk", lockup: "toString" }), /no Angle Games lockup "toString"/);
  assert.throws(() => ogPreset({ brand: "angle", colourway: "dusk" }), /no UI colourway "dusk"/);
  assert.throws(() => ogPreset({ brand: "angle-games", colourway: "night" }), /no Angle Games UI colourway "night"/);
});

for (const name of Object.keys(themes)) {
  test(`the ${name} Godot theme is well-formed and matches dist/`, () => {
    const tres = themeTres(name);
    assert.equal(tres, read(`godot/angle_games_${name}.tres`), "dist/angle-games/godot/ is stale: run npm run build");
    const ext = [...tres.matchAll(/\[ext_resource [^\]]*id="([^"]+)"/g)].map((m) => m[1]);
    const subs = [...tres.matchAll(/\[sub_resource [^\]]*id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(Number(tres.match(/load_steps=(\d+)/)[1]), ext.length + subs.length + 1);
    for (const m of tres.matchAll(/ExtResource\("([^"]+)"\)/g)) assert.ok(ext.includes(m[1]), `missing ext ${m[1]}`);
    for (const m of tres.matchAll(/SubResource\("([^"]+)"\)/g)) assert.ok(subs.includes(m[1]), `missing sub ${m[1]}`);
    for (const file of Object.values(FONT_FILES)) assert.ok(existsSync(join(dist, "godot/fonts", file)), `godot/fonts/${file} missing`);
  });
}

test("the Godot fonts are Geist and Nunito, with their licences, and every godot/ file is fresh", () => {
  for (const f of readdirSync(join(dist, "godot/fonts"))) assert.match(f, /^((Geist|Nunito)-.*\.ttf|OFL-(Geist|Nunito)\.txt)$/);
  for (const f of ["OFL-Geist.txt", "OFL-Nunito.txt", "Nunito-SemiBold.ttf", "Nunito-Bold.ttf"]) assert.ok(existsSync(join(dist, "godot/fonts", f)), f);
  for (const [file, body] of Object.entries(godotFiles())) assert.ok(Buffer.from(body).equals(readFileSync(join(dist, "godot", file))), `godot/${file} is stale`);
});

// The drift guard: the web theme (theme.css) and both Godot outputs carry the same colour for every semantic token.
const godotColor = (hex) => [1, 3, 5].map((i) => +(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4));
const parseColor = (s) => s.match(/Color\(([^)]+)\)/)[1].split(",").slice(0, 3).map(Number);
const cssBlock = (css, sel) => {
  const blocks = [...css.matchAll(/^([^\s{][^{]*) \{\n([^}]*)\}/gm)].filter((m) => m[1] === sel);
  return Object.fromEntries(blocks.flatMap((m) => [...m[2].matchAll(/--([\w-]+): (#[0-9A-Fa-f]{6});/g)].map((v) => [v[1], v[2]])));
};
const cfgSection = (cfg, section) => {
  const body = cfg.split(`[${section}]`)[1].split(/\n\[/)[0];
  return Object.fromEntries([...body.matchAll(/^([\w-]+)=(Color\([^)]+\))$/gm)].map((m) => [m[1], parseColor(m[2])]));
};

for (const [name, sel] of [["cream", ":root"], ["dusk", ".dark"]]) {
  test(`the ${name} theme is the same in theme.css, the Godot .tres and the Godot .cfg`, () => {
    const web = cssBlock(read("tokens/theme.css"), sel);
    const tres = read(`godot/angle_games_${name}.tres`);
    const cfg = cfgSection(read("godot/angle_games_tokens.cfg"), `theme_${name}`);
    assert.equal(read("godot/angle_games_tokens.cfg"), tokenCfg() + "\n");
    const keys = Object.keys(themes[name].colors);
    assert.ok(keys.length >= 20);
    for (const k of keys) {
      assert.ok(web[k], `theme.css ${sel} lacks --${k}`);
      const want = godotColor(web[k]);
      const line = tres.match(new RegExp(`^AngleGames/colors/${k.replaceAll("-", "_")} = (Color\\([^)]+\\))$`, "m"));
      assert.ok(line, `.tres lacks AngleGames/colors/${k}`);
      assert.deepEqual(parseColor(line[1]), want, `${name} ${k}: .tres differs from theme.css`);
      assert.deepEqual(cfg[k.replaceAll("-", "_")], want, `${name} ${k}: .cfg differs from theme.css`);
    }
  });
}

test("angle-brand angle-games-godot writes the theme with the game's resource path, and angle-games-web copies the web icons", () => {
  const dir = mkdtempSync(join(tmpdir(), "angle-games-"));
  execFileSync("node", [join(root, "lib/cli.js"), "angle-games-godot", join(dir, "godot"), "--res", "res://ui/brand/"]);
  assert.equal(readFileSync(join(dir, "godot/angle_games_dusk.tres"), "utf8"), themeTres("dusk", "res://ui/brand/"));
  assert.match(readFileSync(join(dir, "godot/angle_games_dusk.tres"), "utf8"), /path="res:\/\/ui\/brand\/fonts\/Geist-Regular\.ttf"/);
  for (const f of ["fonts/Geist-Regular.ttf", "fonts/Nunito-Bold.ttf", "fonts/OFL-Geist.txt", "fonts/OFL-Nunito.txt", "icon.svg", "boot_splash.png", "angle_games_tokens.cfg"]) assert.ok(existsSync(join(dir, "godot", f)), f);
  assert.throws(() => execFileSync("node", [join(root, "lib/cli.js"), "angle-games-godot", dir, "--res", "brand/"], { stdio: "pipe" }));
  execFileSync("node", [join(root, "lib/cli.js"), "angle-games-web", join(dir, "web")]);
  for (const f of ["favicon.ico", "favicon.svg", "apple-touch-icon.png", "site.webmanifest"]) assert.ok(existsSync(join(dir, "web", f)), f);
});
