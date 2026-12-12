// @angleos/ui is brand-agnostic (D-006): nothing in it names Angle's colours, fonts or marks, and every theme, Angle's
// included, sets the whole theming contract. Then the package itself: what it exports and what it ships.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ICON_PATHS } from "@angleos/brand";
import { Button, cn, prefersReducedMotion, themeColors, themeTokens, useReducedMotion } from "@angleos/ui";
import {
  blogPostingJsonLd,
  ComparisonTable,
  Cta,
  DeviceFrame,
  FaqList,
  faqPageJsonLd,
  FactList,
  FeatureGrid,
  formatPostDate,
  Hero,
  JsonLd,
  organizationJsonLd,
  PostArticle,
  PostIndex,
  PricingGrid,
  Screenshot,
  screenSources,
  Section,
  serializeJsonLd,
  SiteFooter,
  SiteHeader,
  softwareApplicationJsonLd,
  webPageJsonLd,
} from "@angleos/ui/marketing";
import { Callout, createMdxComponents, DocsCard, DocsCardGrid, isStaticFileHref, mdxComponents, StaticAwareLink, Step, Steps } from "@angleos/ui/docs";
import { createOgCard, createOgFramedShot, deviceBorder, drawableTitle, OG_SIZE, SOCIAL_SIZES, svgDataUri, windowBarHeight } from "@angleos/ui/og";
import { angleNames as violations } from "./angle-names.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const SKIP = new Set(["node_modules", "dist", "storybook-static", "tests", "README.md"]);
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    SKIP.has(e.name) ? [] : e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );

test("the scanner finds Angle's colours, fonts, marks and name", () => {
  assert.deepEqual(violations("color: #e3ef26"), ["Pear"]);
  assert.deepEqual(violations(`font-family: "Michroma"`), ["font Michroma"]);
  assert.deepEqual(violations(`<path d="${ICON_PATHS[0]}"/>`), ["a mark's path"]);
  assert.equal(violations(`import "@angleos/brand/theme.css"`).length, 1);
  assert.equal(violations(`import "@angleos/brand/theme.css"`, ".storybook/preview.tsx").length, 0);
});

test("nothing in packages/ui names Angle's colours, fonts or marks", () => {
  const scanned = files(root).map((f) => relative(root, f));
  assert.ok(scanned.includes("src/components/button.tsx") && scanned.includes("themes/neutral.css"));
  for (const f of scanned) assert.deepEqual(violations(readFileSync(join(root, f), "utf8"), f), [], f);
});

/** The custom properties each block of a stylesheet sets: { ":root": Set, ".dark": Set, … } (blocks merged). */
function blocks(css) {
  const out = {};
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = [...body.matchAll(/--([\w-]+)\s*:/g)].map((m) => m[1]);
    for (const s of selector.split(",").map((s) => s.trim())) for (const p of props) (out[s] ??= new Set()).add(p);
  }
  return out;
}
const missing = (set, tokens) => tokens.filter((t) => !set?.has(t));
const darkColors = themeColors.filter((t) => !t.startsWith("chart-"));

for (const [name, path] of [
  ["neutral", join(root, "themes/neutral.css")],
  ["the Storybook demo brand", join(root, ".storybook/demo-theme.css")],
  ["Angle", fileURLToPath(import.meta.resolve("@angleos/brand/theme.css"))],
]) {
  test(`${name}'s theme sets every token, light and dark`, () => {
    const b = blocks(readFileSync(path, "utf8"));
    assert.deepEqual(missing(b[":root"], themeTokens), [], ":root");
    assert.deepEqual(missing(b[".dark"], darkColors), [], ".dark");
    for (const s of Object.keys(b).filter((s) => s.startsWith(".angle-"))) assert.deepEqual(missing(b[s], darkColors), [], s);
  });
}

test("styles.css gives Tailwind a utility for every colour", () => {
  const css = readFileSync(join(root, "styles.css"), "utf8");
  assert.deepEqual(themeColors.filter((t) => !css.includes(`--color-${t}: var(--${t});`)), []);
});

test("Button renders from the built package, styled only through the tokens", () => {
  const html = renderToStaticMarkup(createElement(Button, { variant: "outline", className: "px-6" }, "Go"));
  assert.match(html, /^<button data-slot="button" data-variant="outline" data-size="default" class="[^"]*border-border[^"]*">Go<\/button>$/);
  assert.match(html, /px-6/);
  assert.doesNotMatch(html, /px-2\.5/, "cn lets the caller's class win");
  assert.equal(cn("p-2", false, "p-4"), "p-4");
});

test("useReducedMotion and prefersReducedMotion return false on the server from the built package", () => {
  assert.equal(prefersReducedMotion(), false);
  const Probe = () => createElement("span", null, useReducedMotion() ? "reduced" : "full");
  assert.equal(renderToStaticMarkup(createElement(Probe)), "<span>full</span>");
});

// Hard-coded colours are forbidden in @angleos/ui sources: components read semantic tokens only (design#4).
const tailwindPalette =
  /\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|shadow|decoration|accent|caret|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)\b/;
const hexInCode = /(?:["'`[]|:\s*)#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\b/i;
const colourFunction = /\b(?:rgba?|hsla?|oklch|oklab)\(/;

function hardCodedColours(text) {
  const patterns = [tailwindPalette, hexInCode, colourFunction];
  if (!patterns.some((p) => p.test(text))) return [];
  return text
    .split("\n")
    .flatMap((line, i) => (patterns.some((p) => p.test(line)) ? [`${i + 1}: ${line.trim()}`] : []));
}

test("hard-coded colour scanner catches palette classes, hex values and colour functions", () => {
  assert.equal(hardCodedColours('className="bg-zinc-950 text-sm"').length, 1);
  assert.equal(hardCodedColours('className="bg-black/40"').length, 1);
  assert.equal(hardCodedColours('className="bg-muted text-muted-foreground"').length, 0);
  assert.equal(hardCodedColours('className="hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]"').length, 0);
  assert.equal(hardCodedColours('style={{ color: "#07120f" }}').length, 1);
  assert.equal(hardCodedColours('className="bg-[#fff]"').length, 1);
  assert.equal(hardCodedColours("// reference issue (#264)").length, 0);
  assert.equal(hardCodedColours("color: oklch(0.7 0.1 20)").length, 1);
});

test("no source file in packages/ui/src hard-codes colours", () => {
  // Exclude src/checks/ (colour parser & scanner docstrings) and the Colour guideline story's "Don't" prose examples.
  const scanned = files(join(root, "src"))
    .map((f) => relative(root, f))
    .filter(
      (f) =>
        /\.tsx?$/.test(f) &&
        !/\.test\.tsx?$/.test(f) &&
        !f.startsWith("src/checks/") &&
        f !== "src/foundations/colour.stories.tsx",
    );
  assert.ok(scanned.length >= 20, `expected components in src/, found ${scanned.length}`);
  const offenders = scanned.flatMap((f) =>
    hardCodedColours(readFileSync(join(root, f), "utf8")).map((hit) => `${f}:${hit}`),
  );
  assert.deepEqual(offenders, []);
});

test("every module that calls a React client hook says \"use client\"", () => {
  // The package ships one module per file, and the root barrel mixes server-safe exports (sidebarDefaultFromCookie,
  // Button) with hooks: a hook module without the directive lands in Next's react-server graph, which has no useState.
  const hook = /\b(?:React\.)?use(?:State|Effect|LayoutEffect|Ref|Callback|Memo|Reducer|Context|SyncExternalStore|Id|Transition)\s*[<(]/;
  const missing = files(join(root, "src"))
    .map((f) => relative(root, f))
    // src/native is React Native's, which has no react-server graph.
    .filter((f) => /\.tsx?$/.test(f) && !/\.(test|stories)\.tsx?$/.test(f) && f !== "src/test-setup.ts" && !f.startsWith("src/native/"))
    .filter((f) => {
      const source = readFileSync(join(root, f), "utf8");
      return hook.test(source) && !/^"use client";/.test(source);
    });
  assert.deepEqual(missing, []);
});

test("every export resolves, and the tarball ships the build and the CSS, not the sources", () => {
  const { exports } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  // A condition's target is a path, or conditions of its own (`.`'s react-native: its types and its code).
  const targets = (target) => (typeof target === "string" ? [target] : Object.values(target).flatMap(targets));
  for (const [key, target] of Object.entries(exports))
    for (const f of targets(target)) assert.ok(existsSync(join(root, f)), `${key} → ${f}`);
  assert.deepEqual(Object.keys(exports["."]), ["react-native", "types", "default"], "react-native resolves before the web build");
  const [{ files: packed }] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: root, encoding: "utf8" }));
  const paths = packed.map((f) => f.path);
  for (const f of [
    "dist/index.js",
    "dist/index.d.ts",
    "dist/components/button.js",
    "dist/components/visible-viewport.js",
    "dist/components/keyboard-frame.js",
    "dist/lib/keyboard.js",
    "dist/lib/user-error.js",
    "dist/lib/visible-layout.js",
    "dist/checks/index.js",
    "dist/checks/index.d.ts",
    "dist/ai/index.js",
    "dist/ai/index.d.ts",
    "dist/marketing/index.js",
    "dist/marketing/index.d.ts",
    "dist/docs/index.js",
    "dist/docs/index.d.ts",
    "dist/og/index.js",
    "dist/og/index.d.ts",
    "dist/native/index.js",
    "dist/native/index.d.ts",
    "styles.css",
    "themes/neutral.css",
    "transitions/cross-document.css",
    "transitions/page.css",
  ]) {
    assert.ok(paths.includes(f), f);
  }
  assert.deepEqual(paths.filter((p) => /^(src|\.storybook|tests)\/|\.stories\.|\.test\.|test-setup\./.test(p)), []);
});

test("SiteHeader's phone menu works from a static render: a native popover its button names, no client JS", () => {
  const html = renderToStaticMarkup(
    createElement(SiteHeader, {
      brand: createElement("span", null, "Brand"),
      links: [{ label: "Docs", href: "/docs/", current: true }],
      actions: createElement("button", { type: "button", "aria-label": "Theme" }),
      primaryAction: createElement("a", { href: "/start" }, "Start"),
    }),
  );
  const button = html.match(/<button[^>]*data-slot="site-header-menu-button"[^>]*>/)?.[0] ?? "";
  const id = button.match(/aria-controls="([^"]+)"/)?.[1];
  assert.ok(id, button);
  // React writes popoverTarget in camel case; HTML attribute names are case-insensitive.
  assert.match(button, new RegExp(`popovertarget="${id}"`, "i"));
  // Without JS the browser derives the expanded state from popovertarget; a fixed aria-expanded="false" would lie.
  assert.doesNotMatch(button, / aria-expanded=/);
  const menu = html.match(new RegExp(`<nav[^>]*id="${id}"[^>]*>`))?.[0] ?? "";
  assert.match(menu, /popover="auto"/);
  assert.match(menu, /aria-label="Menu"/);
  assert.match(button, /type="button"/);
  assert.match(html, /popovertargetaction="hide"/i);
  assert.match(html.slice(html.indexOf(menu)), /<a href="\/docs\/" aria-current="page"/);
  // The actions and the primary action stay in the bar, never in the menu.
  assert.ok(html.indexOf('aria-label="Theme"') < html.indexOf(menu));
  assert.ok(html.indexOf('href="/start"') < html.indexOf(menu));
});

test("marketing blocks render cleanly from the built subpath with semantic tokens", () => {
  const html = renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(SiteHeader, {
        brand: createElement("span", null, "Brand"),
        links: [{ label: "Docs", href: "/docs/", current: true }],
      }),
      createElement(Hero, {
        title: "Build faster",
        description: "Composable marketing blocks.",
        motif: createElement("svg", { viewBox: "0 0 10 10" }),
        actions: createElement(Button, null, "Start"),
      }),
      createElement(
        Section,
        { id: "features", title: "Features" },
        createElement(FeatureGrid, {
          items: [{ title: "Fast", description: "Zero runtime overhead." }],
        }),
      ),
      createElement(FactList, { items: [{ term: "ID", value: "X7Q2", mono: true, note: "Registry" }] }),
      createElement(FaqList, {
        items: [{ question: "Does it SSR?", answer: "Yes.", more: { label: "More", href: "/more" } }],
      }),
      createElement(PostIndex, {
        title: "Blog",
        feeds: { rss: "/blog/rss.xml", atom: "/blog/atom.xml" },
        posts: [{ slug: "hello", title: "Hello", summary: "First post.", date: "2026-12-07", href: "/blog/hello/" }],
      }),
      createElement(PostArticle, {
        title: "Hello",
        date: "2026-12-07",
        back: { label: "Blog", href: "/blog/" },
        draft: true,
      }, createElement("p", null, "Body")),
      createElement(Screenshot, { ...screenSources("/screens", "home"), alt: "Home screen", caption: "Home" }),
      createElement(Screenshot, {
        ...screenSources("/screens", "hero", { widths: [640, 960, 1440] }),
        alt: "Hero screen",
        priority: true,
      }),
      createElement(DeviceFrame, { kind: "browser", title: "https://example.com" }, createElement("div", null, "App")),
      createElement(PricingGrid, {
        plans: [{ id: "pro", name: "Pro", price: "$20", period: "/ month", highlight: true, features: ["Sync"] }],
      }),
      createElement(ComparisonTable, {
        caption: "Plan comparison",
        columns: [{ id: "pro", label: "Pro" }],
        rows: [{ label: "Sync", cells: [true] }],
      }),
      createElement(Cta, { title: "Ready?", actions: createElement(Button, null, "Go") }),
      createElement(SiteFooter, { columns: [{ title: "Company", links: [{ label: "About", href: "/about" }] }] }),
      createElement(JsonLd, { data: organizationJsonLd({ name: "Example", url: "https://example.com/" }) }),
    ),
  );
  assert.match(html, /data-slot="site-header"/);
  assert.match(html, /data-slot="hero-motif"/);
  assert.match(html, /data-slot="faq-list"/);
  assert.match(html, /<dl data-slot="fact-list"[^>]*><div data-slot="fact"[^>]*><dt[^>]*>ID<\/dt><dd class="[^"]*font-mono[^"]*">X7Q2<\/dd><dd[^>]*>Registry<\/dd>/);
  assert.match(html, /December 7, 2026/);
  assert.match(html, /\/screens\/home\.desktop\.avif/);
  assert.match(html, /\/screens\/hero\.desktop\.640\.avif 640w, \/screens\/hero\.desktop\.960\.avif 960w, \/screens\/hero\.desktop\.1440\.avif 1440w/);
  assert.match(html, /sizes="\(max-width: 639px\) 15rem, 100vw"/);
  assert.match(html, /loading="eager"[^>]*fetchpriority="high"|fetchpriority="high"[^>]*loading="eager"/i);
  assert.match(html, /data-slot="device-frame"/);
  assert.match(html, /data-slot="pricing-grid"/);
  assert.match(html, /data-slot="comparison-table"/);
  assert.match(html, /type="application\/ld\+json"/);
  assert.equal(formatPostDate("2026-12-07"), "December 7, 2026");
  assert.equal(formatPostDate("not-a-date"), "not-a-date");
  assert.ok(!serializeJsonLd({ x: "</script><img src=x>" }).includes("</script>"));
  assert.equal(webPageJsonLd({ name: "Docs", description: "Help", url: "https://example.com/docs" })["@type"], "WebPage");
  assert.equal(faqPageJsonLd([{ question: "Q", answer: "A" }]).mainEntity.length, 1);
  assert.equal(
    softwareApplicationJsonLd({
      name: "App",
      url: "https://example.com",
      description: "Desc",
      offers: [{ name: "Pro", price: "$20", unitCode: "MON" }],
    }).offers?.[0]?.price,
    "20",
  );
  assert.equal(
    blogPostingJsonLd({
      headline: "Post",
      description: "Sum",
      datePublished: "2026-12-07",
      url: "https://example.com/post",
    })["@type"],
    "BlogPosting",
  );
});

test("docs & MDX blocks render cleanly from @angleos/ui/docs", () => {
  const custom = createMdxComponents({ Custom: () => createElement("span", null, "ok") });
  assert.ok(custom.h2 && custom.p && custom.pre && custom.Custom && mdxComponents.table);
  assert.equal(isStaticFileHref("/openapi.json"), true);
  assert.equal(isStaticFileHref("/docs/quickstart/"), false);
  const RouterLink = ({ href, children, ...rest }) => createElement("a", { href, "data-router": "1", ...rest }, children);
  const html = renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(Callout, { variant: "tip", title: "Tip" }, "Use semantic tokens."),
      createElement(Steps, null, createElement(Step, { title: "Install" }, "npm install")),
      createElement(DocsCardGrid, null, createElement(DocsCard, { title: "API", href: "/api", external: true })),
      createElement(StaticAwareLink, { href: "/openapi.json", linkComponent: RouterLink }, "Spec"),
      createElement(StaticAwareLink, { href: "/quickstart", linkComponent: RouterLink }, "Start"),
    ),
  );
  assert.match(html, /data-slot="callout"/);
  assert.match(html, /data-slot="steps"/);
  assert.match(html, /data-slot="docs-card"/);
  assert.doesNotMatch(html, /href="\/openapi\.json"[^>]*data-router="1"/);
  assert.match(html, /href="\/quickstart"[^>]*data-router="1"/);
});

test("OG image helpers sanitize titles, encode SVGs, and build Satori-compatible trees", () => {
  assert.equal(OG_SIZE.width, 1200);
  assert.equal(SOCIAL_SIZES["1600x900"].height, 900);
  assert.equal(drawableTitle("Lisbon — 日本語", "FALLBACK"), "LISBON");
  assert.equal(drawableTitle("日本語", "FALLBACK"), "FALLBACK");
  assert.equal(drawableTitle("a".repeat(80), "FALLBACK").length, 60);
  assert.match(svgDataUri("<svg/>"), /^data:image\/svg\+xml;base64,/);

  const frame = {
    size: { width: 1200, height: 750 },
    kind: "macos",
    capture: { width: 800, height: 500 },
    padding: 40,
    logoHeight: 32,
    headlineSize: 44,
  };
  assert.equal(windowBarHeight(frame), 23);
  assert.equal(windowBarHeight({ ...frame, kind: "iphone" }), 0);
  assert.equal(deviceBorder(frame), 2);
  assert.ok(deviceBorder({ ...frame, kind: "iphone" }) > 2);

  const theme = { background: "#111111", foreground: "#ffffff", fontFamily: "sans-serif" };
  const cardHtml = renderToStaticMarkup(createOgCard({ theme, title: "Hello world" }));
  assert.match(cardHtml, /Hello world/);
  const shotHtml = renderToStaticMarkup(
    createOgFramedShot({ theme, headline: "Ready", captureSrc: "data:image/png;base64,AA==", frame }),
  );
  assert.match(shotHtml, /Ready/);
  assert.match(shotHtml, /data:image\/png;base64,AA==/);
});
