// @angleos/brand/fonts (lib/fonts.js, design#231): the woff2 list matches the files and both stylesheets, the CDN URLs
// are the ones dist/fonts/fonts.css names, and preloadLinks() gives hrefs the matching stylesheet loads, so a preload
// is reused rather than downloaded twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CDN_FONTS_URL, fonts, preloadHtml, preloadLinks } from "@angleos/brand/fonts";
import { cdnFonts } from "../src/fonts.mjs";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
/** [{ family, weight, url, range }] for each @font-face with a url() in `css`. */
const faces = (css) => [...css.matchAll(/@font-face \{([^}]*)\}/g)].map(([, f]) => f).filter((f) => f.includes("url(")).map((f) => ({
  family: /font-family: "([^"]+)"/.exec(f)[1], weight: Number(/font-weight: (\d+)/.exec(f)[1]),
  url: /url\("([^"]+)"\)/.exec(f)[1], range: /unicode-range: ([^;]+);/.exec(f)?.[1] ?? null,
}));

test("fonts lists every woff2 in fonts/, each as lib/fonts.css declares it", () => {
  const shipped = ["geist", "michroma"].flatMap((d) => readdirSync(join(root, "fonts", d)).filter((f) => f.endsWith(".woff2")).map((f) => `${d}/${f}`));
  assert.deepEqual(fonts.map((f) => f.file).sort(), shipped.sort());
  const declared = faces(read("lib/fonts.css"));
  assert.equal(declared.length, fonts.length);
  for (const font of fonts) {
    const face = declared.find((d) => d.url === `../fonts/${font.file}`);
    assert.ok(face, `lib/fonts.css has no @font-face for ${font.file}`);
    assert.deepEqual([face.family, face.weight], [font.family, font.weight], font.file);
    assert.match(font.file, new RegExp(`/${font.name}${font.subset === "latin" ? "-latin" : ""}\\.woff2$`));
    // Michroma's only file is its subset, declared without a range.
    if (font.family !== "Michroma") assert.equal(face.range, font.unicodeRange, font.file);
  }
});

test("each CDN URL is the file src/fonts.mjs publishes, and the one dist/fonts/fonts.css names", () => {
  const onCdn = fonts.filter((f) => f.cdn);
  assert.deepEqual(onCdn.map((f) => f.name), ["Geist-Regular", "Geist-Medium", "Geist-SemiBold", "Geist-Bold", "GeistMono-Regular", "GeistMono-Medium"]);
  assert.ok(onCdn.every((f) => f.subset === "latin"), "only the Latin subsets are on the CDN");
  const published = cdnFonts().filter((f) => f.path.endsWith(".woff2"));
  for (const font of onCdn) {
    const hash = createHash("sha256").update(readFileSync(join(root, "fonts", font.file))).digest("hex").slice(0, 8);
    assert.equal(font.cdn, `${CDN_FONTS_URL}${font.file.replace(/\.woff2$/, `.${hash}.woff2`)}`, `${font.name}: its hash in lib/fonts.js is stale`);
    const path = `fonts/${font.cdn.slice(CDN_FONTS_URL.length)}`;
    assert.ok(published.some((f) => f.path === path), path);
    assert.ok(existsSync(join(root, "dist", path)), `dist/${path}: npm run build`);
  }
  const css = faces(read("dist/fonts/fonts.css"));
  assert.deepEqual(css.map((f) => f.url).sort(), onCdn.map((f) => f.cdn).sort());
  for (const f of css) assert.deepEqual([f.family, f.weight], (({ family, weight }) => [family, weight])(onCdn.find((o) => o.cdn === f.url)));
});

test("preloadLinks gives each critical face's Latin subset, with crossOrigin, from the source asked for", () => {
  const link = (href) => ({ rel: "preload", as: "font", type: "font/woff2", href, crossOrigin: "anonymous" });
  const critical = ["Geist-Regular", "Geist-SemiBold"];
  assert.deepEqual(preloadLinks({ critical }), [link("/fonts/geist/Geist-Regular-latin.woff2"), link("/fonts/geist/Geist-SemiBold-latin.woff2")]);
  assert.deepEqual(preloadLinks({ critical: ["Michroma-Regular"], base: "/static/brand" }), [link("/static/brand/michroma/Michroma-Regular-latin.woff2")]);
  assert.deepEqual(preloadLinks({ critical, source: "cdn" }).map((l) => l.href),
    [`${CDN_FONTS_URL}geist/Geist-Regular-latin.14954b4a.woff2`, `${CDN_FONTS_URL}geist/Geist-SemiBold-latin.d990d3d5.woff2`]);
  // A bundler's URLs, as Vite's ?url imports give them.
  const urls = { "Geist-Regular": "/_astro/Geist-Regular-latin.B1x2.woff2", "Geist-SemiBold": "/_astro/Geist-SemiBold-latin.C3y4.woff2" };
  assert.deepEqual(preloadLinks({ critical, urls }).map((l) => l.href), Object.values(urls));
  assert.equal(preloadLinks({ critical: ["Geist-Regular", "Geist-Regular"] }).length, 1);
});

test("preloadLinks refuses what would preload nothing useful", () => {
  assert.throws(() => preloadLinks(), /name the critical faces/);
  assert.throws(() => preloadLinks({ critical: [] }), /name the critical faces/);
  assert.throws(() => preloadLinks({ critical: ["Geist-Light"] }), /no face "Geist-Light"; the faces are Michroma-Regular, Geist-Regular/);
  assert.throws(() => preloadLinks({ critical: ["Michroma-Regular"], source: "cdn" }), /Michroma-Regular isn't on the CDN/);
  assert.throws(() => preloadLinks({ critical: ["Geist-Regular"], source: "google" }), /source is "local" or "cdn"/);
  assert.throws(() => preloadLinks({ critical: ["Geist-Regular"], source: "cdn", urls: {} }), /urls are for local files/);
  assert.throws(() => preloadLinks({ critical: ["Geist-Regular", "Geist-Bold"], urls: { "Geist-Regular": "/a.woff2" } }), /urls has no URL for Geist-Bold/);
});

test("the links render as HTML and as React elements with crossorigin", () => {
  const options = { critical: ["Geist-Regular"], urls: { "Geist-Regular": '/a"b&c.woff2' } };
  assert.equal(preloadHtml(options), '<link rel="preload" href="/a&quot;b&amp;c.woff2" as="font" type="font/woff2" crossorigin="anonymous">');
  const [l] = preloadLinks({ critical: ["Geist-Regular"], source: "cdn" });
  assert.equal(renderToStaticMarkup(createElement("link", { key: l.href, ...l })),
    `<link rel="preload" as="font" type="font/woff2" href="${l.href}" crossorigin="anonymous"/>`);
});

test("angle-brand fonts <dir> writes a fonts.css whose URLs are the files beside it, and the ones preloadLinks names", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "angle-brand-")), "fonts");
  execFileSync("node", [join(root, "lib/cli.js"), "fonts", dir]);
  const css = readFileSync(join(dir, "fonts.css"), "utf8");
  const urls = faces(css).map((f) => f.url);
  assert.equal(urls.length, fonts.length);
  // Served at /fonts/, the stylesheet's relative URLs resolve to /fonts/<file>: what base "/fonts/" preloads.
  const resolved = urls.map((u) => new URL(u, "https://example.com/fonts/fonts.css").pathname);
  for (const u of urls) assert.ok(existsSync(join(dir, u)), u);
  for (const l of preloadLinks({ critical: fonts.filter((f) => f.subset === "latin").map((f) => f.name) })) assert.ok(resolved.includes(l.href), l.href);
});

test("the plain-HTML fixture preloads what preloadHtml gives, before its stylesheet", () => {
  const html = read("tests/fixtures/font-preload/index.html");
  const lines = html.split("\n").map((l) => l.trim());
  const preloads = lines.filter((l) => l.startsWith('<link rel="preload"'));
  assert.equal(preloads.join("\n"), preloadHtml({ critical: ["Geist-Regular", "Geist-SemiBold"] }));
  assert.ok(lines.indexOf(preloads.at(-1)) < lines.indexOf('<link rel="stylesheet" href="/fonts/fonts.css">'));
});

test("the README's snippets call the helper as it is", () => {
  const readme = read("README.md");
  for (const s of ["@angleos/brand/fonts", "preloadLinks(", "preloadHtml(", "set:html", "angle-brand fonts public/fonts"]) assert.ok(readme.includes(s), s);
  assert.ok(readme.includes(preloadHtml({ critical: ["Geist-Regular", "Geist-SemiBold"] })), "the README's plain-HTML snippet is stale");
});
