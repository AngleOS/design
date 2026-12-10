// The layout layer (design#75): the spacing scale, the stacks, Grid, Text and Heading, rendered from the built package.
// Every class they can set has to be a literal Tailwind finds in dist/, as an app's build would, and builds to CSS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compile } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import {
  breakpoints,
  Grid,
  Heading,
  HeadingLevelProvider,
  HStack,
  pageMaxWidths,
  pageWidths,
  Spacer,
  space,
  Stack,
  Text,
  VStack,
  Wrap,
} from "@angleos/ui";

const root = fileURLToPath(new URL("..", import.meta.url));
const steps = Object.keys(space);

/** Every value of a prop, once on its own and once at each breakpoint. */
const everyWay = (values) => values.flatMap((v) => [v, ...breakpoints.map((b) => ({ [b]: v }))]);

const renders = [
  h(VStack),
  h(HStack),
  h(Wrap),
  h(Spacer),
  ...["gap", "padding", "paddingX", "paddingY"].flatMap((prop) => everyWay(steps).map((v) => h(Stack, { [prop]: v }))),
  ...everyWay(["row", "column"]).map((direction) => h(Stack, { direction })),
  ...["start", "center", "end", "stretch", "baseline"].map((align) => h(Stack, { align })),
  ...["start", "center", "end", "between", "around", "evenly"].map((justify) => h(Stack, { justify })),
  h(Stack, { grow: true }),
  ...everyWay([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).map((columns) => h(Grid, { columns })),
  ...["start", "center", "end", "stretch"].flatMap((v) => [h(Grid, { align: v }), h(Grid, { justify: v })]),
  ...["title", "headline", "body", "callout", "footnote", "caption"].flatMap((variant) =>
    ["default", "muted", "danger", "success"].map((tone) => h(Text, { variant, tone, truncate: true })),
  ),
  ...[1, 2, 3, 4, 5, 6].map((level) => h(Heading, { level })),
];
const classes = [
  ...new Set(renders.flatMap((r) => [...renderToStaticMarkup(r).matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(" ")))),
].filter(Boolean);

test("every class the layout components set is a literal Tailwind finds in dist/ and builds", async () => {
  // As an app's build does: Tailwind, then @angleos/ui/styles.css, whose @source points Tailwind at dist/.
  const compiler = await compile(`@import "tailwindcss";\n@import "./styles.css";\n`, { base: root, onDependency: () => {} });
  const candidates = new Set(new Scanner({ sources: compiler.sources }).scan());
  const css = compiler.build([...candidates]);
  const selector = (c) => `.${c.replace(/[^\w-]/g, "\\$&")}`;

  assert.ok(classes.includes("md:gap-(--space-3xl)") && classes.includes("xl:grid-cols-12"), "renders every breakpoint");
  assert.ok(!candidates.has("gap-(--space-4xl)"), "the scanner sees only what's written in dist/");
  assert.deepEqual(classes.filter((c) => !candidates.has(c)), [], "not a literal in dist/");
  assert.deepEqual(classes.filter((c) => !css.includes(selector(c))), [], "no CSS built for it");
});

test("each Page width's class is as wide as the React Native Page's, pageMaxWidths", async () => {
  // The web Page sets Tailwind's max-w-* (src/components/page.tsx), the React Native one these points (design#78).
  const compiler = await compile(`@import "tailwindcss";\n`, { base: root, onDependency: () => {} });
  const css = compiler.build(Object.values(pageWidths));
  assert.deepEqual(Object.keys(pageWidths), Object.keys(pageMaxWidths));
  for (const [width, cls] of Object.entries(pageWidths)) {
    const variable = css.match(new RegExp(`\\.${cls}\\s*\\{\\s*max-width:\\s*var\\((--[\\w-]+)\\)`))?.[1];
    const rem = variable && css.match(new RegExp(`${variable}:\\s*([\\d.]+)rem`))?.[1];
    assert.equal(Number(rem) * 16, pageMaxWidths[width], `${width}: ${cls}`);
  }
});

test("styles.css sets the scale src/lib/space.ts names, and every theme leaves it alone", () => {
  const css = readFileSync(join(root, "styles.css"), "utf8");
  const set = Object.fromEntries([...css.matchAll(/--space-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(set, space);
  for (const theme of [
    join(root, "themes/neutral.css"),
    join(root, ".storybook/demo-theme.css"),
    fileURLToPath(import.meta.resolve("@angleos/brand/theme.css")),
  ])
    assert.deepEqual(readFileSync(theme, "utf8").match(/--space-[\w-]+\s*:/g) ?? [], [], theme);
});

test("the stacks render the scale's classes, and a caller's class still wins", () => {
  assert.equal(
    renderToStaticMarkup(h(VStack, { as: "section", gap: { base: "sm", md: "lg" }, padding: "md" }, "x")),
    '<section data-slot="stack" class="flex flex-col gap-(--space-sm) md:gap-(--space-lg) p-(--space-md)">x</section>',
  );
  assert.match(renderToStaticMarkup(h(HStack)), /class="flex flex-row items-center"/);
  assert.match(renderToStaticMarkup(h(Stack, { direction: { base: "column", md: "row" } })), /class="flex flex-col md:flex-row"/);
  assert.match(renderToStaticMarkup(h(Wrap, { gap: "xs" })), /class="flex flex-row gap-\(--space-xs\) items-center flex-wrap"/);
  assert.equal(renderToStaticMarkup(h(Spacer)), '<div data-slot="spacer" aria-hidden="true" class="grow"></div>');
  assert.match(renderToStaticMarkup(h(Grid, { as: "ul", columns: { base: 1, md: 3 } })), /^<ul data-slot="grid" class="grid grid-cols-1 md:grid-cols-3"/);
  const overridden = renderToStaticMarkup(h(VStack, { gap: "md", className: "gap-4" }));
  assert.match(overridden, /gap-4/);
  assert.doesNotMatch(overridden, /--space-md/, "cn lets the caller's class win");
});

test("Text sets the variant's size and the tone's colour; default keeps the colour around it", () => {
  assert.equal(renderToStaticMarkup(h(Text, null, "Hi")), '<p data-slot="text" class="text-sm">Hi</p>');
  assert.equal(
    renderToStaticMarkup(h(Text, { as: "span", variant: "footnote", tone: "muted", truncate: true }, "Hi")),
    '<span data-slot="text" class="text-xs text-muted-foreground truncate">Hi</span>',
  );
  assert.match(renderToStaticMarkup(h(Text, { tone: "danger" })), /text-destructive/);
  assert.match(renderToStaticMarkup(h(Text, { tone: "success" })), /text-success/);
});

test("Heading takes its level from where it sits: h2 alone, a provider's level, one below its parent's", () => {
  const tag = (el) => renderToStaticMarkup(el).match(/^<(h\d)/)?.[1];
  assert.equal(tag(h(Heading, null, "x")), "h2");
  assert.equal(tag(h(HeadingLevelProvider, { level: 1 }, h(Heading))), "h1");
  assert.equal(tag(h(HeadingLevelProvider, null, h(Heading))), "h2", "a section outside a page");
  const nested = (depth) =>
    depth ? h(HeadingLevelProvider, null, nested(depth - 1)) : h(Heading, null, "x");
  assert.equal(tag(h(HeadingLevelProvider, { level: 1 }, nested(2))), "h3", "a page's section's section");
  assert.equal(tag(nested(9)), "h6", "never deeper than h6");
  assert.equal(tag(h(HeadingLevelProvider, { level: 1 }, h(Heading, { level: 4 }))), "h4", "level wins");
  assert.match(renderToStaticMarkup(h(HeadingLevelProvider, { level: 1 }, h(Heading))), /text-2xl/, "an h1 is a title");
  assert.match(renderToStaticMarkup(h(Heading)), /text-lg/, "the rest are headlines");
  assert.match(renderToStaticMarkup(h(Heading, { variant: "caption" })), /text-xs/, "variant sets the size alone");
});

test("the layout layer is server components, but for Heading's one client leaf", () => {
  const source = (f) => readFileSync(join(root, "src", f), "utf8");
  for (const f of ["components/stack.tsx", "components/grid.tsx", "components/text.tsx", "lib/space.ts", "lib/layout-classes.ts"])
    assert.doesNotMatch(source(f), /^"use client"/m, f);
  assert.match(source("components/heading.tsx"), /^"use client";/);
});
