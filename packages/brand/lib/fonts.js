// @angleos/brand/fonts: the brand's web font files as data, and the <link rel="preload"> tags that start the first
// screen's fonts from the page's HTML (design#231). Without them a browser finds a font only once the stylesheet that
// names it has downloaded and parsed, so the font is the last link of the page's longest request chain.
//
// A preload helps only when its href is the exact URL the page's @font-face rule loads, or the browser downloads the
// font twice. So each source pairs with one stylesheet:
//   source: "cdn"    @angleos/brand/cdn-fonts.css, or a <link> to https://cdn.anglehq.net/brand/fonts/fonts.css
//   source: "local"  the fonts.css that `angle-brand fonts <dir>` writes beside the files (base is where <dir> is served)
//   urls: {…}        @angleos/brand/fonts.css through a bundler, which renames the files: pass the URLs it gives them
//                    (Vite and Astro: `import url from "@angleos/brand/fonts/geist/Geist-Regular-latin.woff2?url"`)
// Preload the faces the first screen shows, two or three at most (body text and the heading weight): each preload
// competes with the page's CSS and images for the first round trips. src/fonts.mjs publishes the CDN files.

export const CDN_FONTS_URL = "https://cdn.anglehq.net/brand/fonts/";

/** Bundled TTF font file URLs (usable via `fetch(url)` in browsers/Vite and `fileURLToPath(url)` in Node). */
export const ttfFonts = Object.freeze({
  display: new URL("../fonts/michroma/Michroma-Regular.ttf", import.meta.url),
  sansRegular: new URL("../fonts/geist/Geist-Regular.ttf", import.meta.url),
  sansMedium: new URL("../fonts/geist/Geist-Medium.ttf", import.meta.url),
  sansSemiBold: new URL("../fonts/geist/Geist-SemiBold.ttf", import.meta.url),
  sansBold: new URL("../fonts/geist/Geist-Bold.ttf", import.meta.url),
  monoRegular: new URL("../fonts/geist/GeistMono-Regular.ttf", import.meta.url),
  monoMedium: new URL("../fonts/geist/GeistMono-Medium.ttf", import.meta.url),
  angleGamesDisplay: new URL("../fonts/nunito/Nunito-Bold.ttf", import.meta.url),
  angleGamesDisplaySemiBold: new URL("../fonts/nunito/Nunito-SemiBold.ttf", import.meta.url),
});

/** Google Fonts' "latin" range: what each `-latin` subset covers (lib/fonts.css documents how they're made). */
const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0300-0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2190-2199, U+2212, U+2215, U+FEFF, U+FFFD";

// [name, family, weight, the Latin subset's CDN hash or null]. The hash is the first 8 hex digits of the subset's
// sha256, as src/fonts.mjs names it on the CDN; tests/font-preload.test.mjs fails when a font changes and this doesn't.
const FACES = [
  ["Michroma-Regular", "Michroma", 400, null],
  ["Geist-Regular", "Geist", 400, "14954b4a"],
  ["Geist-Medium", "Geist", 500, "fc3a9f23"],
  ["Geist-SemiBold", "Geist", 600, "d990d3d5"],
  ["Geist-Bold", "Geist", 700, "55324046"],
  ["GeistMono-Regular", "Geist Mono", 400, "956ef7ec"],
  ["GeistMono-Medium", "Geist Mono", 500, "46f2eaa5"],
];

/**
 * Every woff2 the package ships, as lib/fonts.css declares them: each face's Latin subset and, for Geist and Geist
 * Mono, the whole font for text outside it (Michroma ships only the subset). `file` is under the package's fonts/
 * (`@angleos/brand/fonts/<file>`, and `<dir>/<file>` after `angle-brand fonts <dir>`); `cdn` is its URL on
 * cdn.anglehq.net, or null for a file only the package has.
 */
export const fonts = FACES.flatMap(([name, family, weight, hash]) => {
  const dir = family === "Michroma" ? "michroma" : "geist";
  const face = { name, family, weight, style: "normal" };
  return [
    { ...face, subset: "latin", unicodeRange: LATIN, file: `${dir}/${name}-latin.woff2`, cdn: hash && `${CDN_FONTS_URL}${dir}/${name}-latin.${hash}.woff2` },
    ...(family === "Michroma" ? [] : [{ ...face, subset: "all", unicodeRange: null, file: `${dir}/${name}.woff2`, cdn: null }]),
  ];
});

/**
 * The preload links for the `critical` faces' Latin subsets (the files an English page loads), as React props:
 * `{ rel, as, type, href, crossOrigin }`. crossOrigin is there even for a same-origin file: fonts are always fetched
 * in CORS mode, and a preload without it isn't reused, so the font downloads twice.
 * @param {{ critical: string[], source?: "local" | "cdn", base?: string, urls?: Record<string, string> }} options
 */
export function preloadLinks({ critical, source = "local", base = "/fonts/", urls } = {}) {
  if (!Array.isArray(critical) || !critical.length) throw new Error("preloadLinks: name the critical faces, e.g. critical: [\"Geist-Regular\", \"Geist-SemiBold\"]");
  if (source !== "local" && source !== "cdn") throw new Error(`preloadLinks: source is "local" or "cdn", not ${JSON.stringify(source)}`);
  if (urls && source === "cdn") throw new Error("preloadLinks: urls are for local files; the CDN's URLs are fixed");
  return [...new Set(critical)].map((name) => {
    const font = fonts.find((f) => f.name === name && f.subset === "latin");
    if (!font) throw new Error(`preloadLinks: no face ${JSON.stringify(name)}; the faces are ${FACES.map(([n]) => n).join(", ")}`);
    let href;
    if (source === "cdn") {
      href = font.cdn;
      if (!href) throw new Error(`preloadLinks: ${name} isn't on the CDN; serve it yourself (source: "local")`);
    } else if (urls) {
      href = urls[name];
      if (!href) throw new Error(`preloadLinks: urls has no URL for ${name}`);
    } else href = `${base.endsWith("/") ? base : `${base}/`}${font.file}`;
    return { rel: "preload", as: "font", type: "font/woff2", href, crossOrigin: "anonymous" };
  });
}

const attr = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * preloadLinks() as HTML, one <link> a line: for a static page, or Astro's `<Fragment set:html={…} />` in the head.
 * @param {Parameters<typeof preloadLinks>[0]} options
 */
export function preloadHtml(options) {
  return preloadLinks(options)
    .map((l) => `<link rel="${l.rel}" href="${attr(l.href)}" as="${l.as}" type="${l.type}" crossorigin="${l.crossOrigin}">`)
    .join("\n");
}
