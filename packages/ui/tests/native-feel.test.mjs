// Native feel (design#137): styles.css has two layers. The default one is safe on any page, a content site's included:
// it only stops a control's double-tap zoom. The app-shell one (no overscroll, no selection or link callout on chrome)
// applies only under <html data-app-shell>. Built here as an app's build does, then flattened, every rule that sets
// selection, scrolling or overscroll must sit under the opt-in. The computed styles, both ways, are the Native feel
// story's play (src/foundations/native-feel.stories.tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { compile } from "@tailwindcss/node";
import { transform } from "lightningcss";

const root = fileURLToPath(new URL("..", import.meta.url));
const OPT_IN = ':root[data-app-shell]:not([data-app-shell="false"])';

/** A selector list's selectors: its commas outside parentheses. */
function selectors(list) {
  const parts = [""];
  let depth = 0;
  for (const c of list) {
    depth += c === "(" ? 1 : c === ")" ? -1 : 0;
    if (c === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts.map((p) => p.trim());
}

/** Every style rule as { selector, at (its @-rule wrappers), declarations: [[property, value]] }, nesting flattened. */
function rules(css) {
  // Safari 15 has no CSS nesting, so Lightning CSS writes each nested rule out in full.
  const flat = transform({ filename: "styles.css", code: Buffer.from(css), targets: { safari: 15 << 16 } }).code.toString();
  const found = [];
  const walk = (text, at) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) break;
      const prelude = text.slice(i, open).replace(/\/\*[\s\S]*?\*\//g, "").trim().split(";").at(-1).trim();
      let depth = 1;
      let close = open + 1;
      for (; depth > 0; close++) depth += text[close] === "{" ? 1 : text[close] === "}" ? -1 : 0;
      const body = text.slice(open + 1, close - 1);
      if (prelude.startsWith("@")) walk(body, [...at, prelude]);
      else {
        const declarations = body
          .split(";")
          .map((d) => d.trim())
          .filter(Boolean)
          .map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).replace("!important", "").trim()]);
        found.push({ selector: prelude, at, declarations });
      }
      i = close;
    }
  };
  walk(flat, []);
  return found;
}

// What a plain page's base styles never touch: selection, the long-press callout, scrolling and overscroll, and any
// touch-action beyond manipulation (which keeps panning and pinch zoom).
const guarded = (property, value) =>
  /^(-webkit-)?user-select$|^-webkit-touch-callout$|^overscroll-behavior|^overflow|^scroll-snap|^-webkit-overflow-scrolling$/.test(
    property,
  ) ||
  (property === "touch-action" && value !== "manipulation") ||
  // The reduced-motion clamp turns smooth scrolling off for those who asked for less motion; that's all it may do.
  (property === "scroll-behavior" && value !== "auto");

// Rules ui itself scopes to a state it sets: the sidebar's resize drag selects nothing while it lasts, and a Sidebar
// with swipe="anywhere" gives the main column's sideways pans to the page while it's a phone's sheet.
const SWIPE_ANYWHERE = '[data-sidebar-swipe="anywhere"]';
const scopedByUi = ["html[data-sidebar-resizing]", SWIPE_ANYWHERE];

const built = (async () => {
  const compiler = await compile(`@import "tailwindcss";\n@import "./styles.css";\n`, { base: root, onDependency: () => {} });
  // No candidates: the preflight, the theme and styles.css's base layer, what a page gets before it uses a component.
  return rules(compiler.build([]));
})();

test("the default layer changes no selection, scrolling or overscroll on a plain page", async () => {
  const offenders = (await built)
    .filter(({ selector }) => !selectors(selector).every((s) => s.startsWith(OPT_IN) || scopedByUi.some((u) => s.startsWith(u))))
    .flatMap(({ selector, declarations }) =>
      declarations.filter(([p, v]) => guarded(p, v)).map(([p, v]) => `${selector} { ${p}: ${v} }`),
    );
  assert.deepEqual(offenders, []);
});

test("the default layer gives controls touch-action: manipulation, at zero specificity, and nothing else", async () => {
  const manipulation = (await built).filter(
    ({ selector, declarations }) =>
      !selector.startsWith(SWIPE_ANYWHERE) && declarations.some(([p]) => p === "touch-action"),
  );
  assert.equal(manipulation.length, 1, manipulation.map((r) => r.selector).join("\n"));
  const [rule] = manipulation;
  assert.deepEqual(rule.declarations, [["touch-action", "manipulation"]]);
  assert.match(rule.selector, /^:where\(/);
  for (const control of ["a", "button", '[role="button"]', "input", "select", "textarea", "summary", "label", '[role="tab"]'])
    assert.ok(rule.selector.includes(control), control);
});

test("Tailwind's preflight already clears iOS's tap highlight, so styles.css doesn't", async () => {
  const html = (await built).find(({ selector }) => selector.startsWith("html,"));
  assert.ok(html.declarations.some(([p, v]) => p === "-webkit-tap-highlight-color" && v === "transparent"));
});

test("every app-shell rule is under <html data-app-shell>, and data-app-shell=false turns it off", async () => {
  const shell = (await built).filter(({ selector }) => selector.includes("[data-app-shell]"));
  for (const { selector } of shell)
    for (const part of selectors(selector)) assert.ok(part.startsWith(OPT_IN), part);
  const set = (selector, property) =>
    shell.find((r) => r.selector === selector)?.declarations.find(([p]) => p === property)?.[1];

  assert.equal(set(OPT_IN, "overscroll-behavior"), "none");
  assert.equal(set(`${OPT_IN} body`, "overscroll-behavior"), "none");

  const chrome = shell.find((r) => r.selector.includes("nav") && r.selector.includes("[data-chrome]"));
  assert.ok(chrome, "a chrome rule");
  for (const part of ["nav", '[role="tablist"]', '[role="toolbar"]', "button", '[data-slot="sidebar-header"]'])
    assert.ok(chrome.selector.includes(part), part);
  assert.ok(chrome.selector.includes(':not([data-chrome="false"])'));
  assert.deepEqual(chrome.declarations, [
    ["-webkit-user-select", "none"],
    ["user-select", "none"],
    ["-webkit-touch-callout", "none"],
  ]);

  // A field in chrome stays selectable, with the theme's caret. A link in content keeps its callout: no rule names a.
  const fields = shell.find((r) => r.selector.includes("textarea"));
  assert.deepEqual(fields.declarations, [
    ["-webkit-user-select", "text"],
    ["user-select", "text"],
    ["-webkit-touch-callout", "default"],
    ["caret-color", "var(--primary)"],
  ]);
  assert.ok(shell.every(({ selector }) => !/[\s(,]a[\s),]/.test(selector)), "no app-shell rule names a link");
});

test("swipe=anywhere gives the main column and the lists marked in it pan-y and pinch zoom, nothing else", async () => {
  const swipe = (await built).filter(({ selector }) => selector.includes("data-sidebar-swipe"));
  assert.equal(swipe.length, 1, swipe.map((r) => r.selector).join("\n"));
  const [rule] = swipe;
  for (const part of selectors(rule.selector)) assert.ok(part.startsWith(`${SWIPE_ANYWHERE} `), part);
  assert.ok(rule.selector.includes('[data-slot="sidebar-inset"]'));
  assert.ok(rule.selector.includes('[data-sidebar-swipe-area]:not([data-sidebar-swipe-area="false"])'));
  assert.deepEqual(rule.declarations, [["touch-action", "pan-y pinch-zoom"]]);
});
