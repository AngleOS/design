// Page transitions (design#142) are off until a page asks for them. In an app, styles.css animates only the view
// transitions PageTransition names .page-forward or .page-back; on a content site, nothing crosses documents unless it
// imports transitions/cross-document.css. Built here as an app's build does, then flattened. The animations themselves
// run in the PageTransition story's play (src/components/page-transition.stories.tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compile } from "@tailwindcss/node";
import { rules, selectors } from "./css-rules.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const pageClass = /::view-transition-(group|image-pair|old|new)\(\.page-(forward|back)\)$/;

// styles.css imports transitions/page.css; an app that sets its own theme imports that alone.
const build = async (entry) => {
  const compiler = await compile(`@import "tailwindcss";\n@import "${entry}";\n`, { base: root, onDependency: () => {} });
  const css = compiler.build([]);
  return { css, rules: rules(css) };
};
const entries = { "styles.css": build("./styles.css"), "transitions/page.css": build("./transitions/page.css") };

for (const [entry, built] of Object.entries(entries)) {
  test(`${entry} animates only the page classes PageTransition sets, and never crosses documents`, async () => {
    const { css, rules: all } = await built;
    assert.doesNotMatch(css, /@view-transition/);
    const transition = all.filter(({ selector }) => selector.includes("view-transition"));
    assert.ok(transition.length >= 4, "the page-transition rules are in the build");
    for (const { selector } of transition)
      for (const part of selectors(selector)) assert.match(part, pageClass, part);
  });

  test(`${entry}: forward and back move opposite ways, mirrored in RTL, and only fade under reduced motion`, async () => {
    const { rules: all } = await built;
    const shift = (pseudo, motion) =>
      all
        .filter(({ at }) => at.some((a) => a.includes("prefers-reduced-motion: reduce")) === (motion === "reduce"))
        .flatMap(({ selector, declarations }) => (selectors(selector).includes(pseudo) ? declarations : []))
        .find(([p]) => p === "--page-transition-shift")?.[1];
    const toStart = "calc(-2rem*var(--page-transition-dir,1))";
    const toEnd = "calc(2rem*var(--page-transition-dir,1))";
    const squash = (v) => v?.replace(/\s/g, "");
    assert.equal(squash(shift("::view-transition-old(.page-forward)")), toStart);
    assert.equal(squash(shift("::view-transition-new(.page-forward)")), toEnd);
    assert.equal(squash(shift("::view-transition-old(.page-back)")), toEnd);
    assert.equal(squash(shift("::view-transition-new(.page-back)")), toStart);
    for (const pseudo of ["old", "new"])
      for (const type of ["forward", "back"])
        assert.equal(shift(`::view-transition-${pseudo}(.page-${type})`, "reduce"), "0px", `${pseudo} ${type}`);
    const rtl = all.find(({ selector }) => selector === ':root[dir="rtl" i]');
    assert.deepEqual(rtl?.declarations, [["--page-transition-dir", "-1"]]);
  });

}

test("cross-document.css opts in only without reduced motion, and animates only its own navigation type", () => {
  const css = readFileSync(`${root}transitions/cross-document.css`, "utf8");
  const optIn = [...css.matchAll(/@view-transition\s*\{([^}]*)\}/g)];
  assert.equal(optIn.length, 1);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*@view-transition \{/);
  assert.match(optIn[0][1], /navigation:\s*auto/);
  assert.match(optIn[0][1], /types:\s*page-navigation/);
  for (const { selector } of rules(css).filter(({ selector }) => selector.includes("::view-transition")))
    for (const part of selectors(selector)) assert.ok(part.startsWith(":root:active-view-transition-type(page-navigation)::"), part);
  const header = rules(css).find(({ selector }) => selector === '[data-page-transition="header"]');
  assert.deepEqual(header?.declarations, [["view-transition-name", "page-header"]]);
});
