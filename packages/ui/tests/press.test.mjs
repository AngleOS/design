// The press treatment and the motion tokens in the CSS Tailwind builds from styles.css (design#139): a press is touch
// only, so a mouse or trackpad never scales a thing, and data-press="off" turns it off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { compile } from "@tailwindcss/node";
import { pressControl, pressRow } from "../dist/lib/press.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const PRESSED = ':active:not(:where([data-press="off"], [data-press="off"] *))';

// Every declaration in the CSS with the selector and at-rules it sits in, innermost last.
function declarations(css) {
  const out = [];
  const stack = [];
  let text = "";
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (ch === "{") {
      stack.push(text.trim());
      text = "";
    } else if (ch === "}") {
      if (text.trim()) out.push({ context: [...stack], declaration: text.trim() });
      stack.pop();
      text = "";
    } else if (ch === ";") {
      out.push({ context: [...stack], declaration: text.trim() });
      text = "";
    } else text += ch;
  }
  return out;
}

async function build(classes) {
  const compiler = await compile(`@import "tailwindcss";\n@import "./styles.css";\n`, { base: root, onDependency: () => {} });
  return compiler.build(classes);
}

test("a press lands only on a touch screen, and only outside data-press=off", async () => {
  const classes = [
    ...pressControl.split(" "),
    ...pressRow.split(" "),
    "press:bg-muted",
    "hover:bg-muted",
    "has-[>:is(a,button):active]:press:bg-muted/50",
    "[&>[data-slot=bubble-content]:is(button,a)]:hover:bg-primary/80",
    "[&>[data-slot=bubble-content]:is(button,a)]:press:bg-primary/80",
  ];
  const css = await build(classes);
  const pressed = declarations(css).filter(({ context }) => context.some((c) => c.includes("press\\:")));
  assert.ok(pressed.length >= 7, "the press classes build");
  for (const { context, declaration } of pressed) {
    assert.ok(context.includes("@media (pointer: coarse)"), `${declaration} is under pointer: coarse`);
    const selector = context.findLast((c) => !c.startsWith("@"));
    assert.ok(selector?.endsWith(PRESSED), `${selector} is pressed and not off`);
  }
  const bubbleHover = declarations(css).filter(({ context }) =>
    context.some((c) => c.includes("bubble-content") && c.includes("\\:hover\\:")),
  );
  assert.ok(bubbleHover.length > 0, "the bubble hover class builds");
  for (const { context, declaration } of bubbleHover) {
    assert.ok(context.includes("@media (hover: hover)"), `${declaration} is gated to hover devices`);
  }
  // A mouse's press never scales anything: the one scale on :active in the build is the touch press's. (A toast's
  // stacking scale isn't a press.)
  const scales = declarations(css).filter(
    ({ context, declaration }) => /^scale\s*:/.test(declaration) && context.at(-1).includes(":active"),
  );
  assert.deepEqual(
    scales.map(({ context }) => context.at(-1)),
    [`.press\\:scale-\\(--press-scale\\)${PRESSED}`],
  );
  // A press lands at once and lets go over --duration-fast.
  assert.ok(pressed.some(({ declaration }) => declaration === "transition-duration: 0ms"));
  assert.ok(declarations(css).some(({ declaration }) => declaration === "transition-duration: var(--duration-fast)"));
});

test("styles.css sets the motion and press tokens, and the spring settles without overshoot", async () => {
  const css = await build(["ease-spring", "duration-(--duration-base)"]);
  const rootVars = declarations(css).filter(({ context }) => context.at(-1) === ":root");
  const token = (name) => rootVars.find(({ declaration }) => declaration.startsWith(`${name}:`))?.declaration.split(":")[1].trim();
  assert.equal(token("--duration-fast"), "150ms");
  assert.equal(token("--duration-base"), "200ms");
  assert.equal(token("--duration-slow"), "250ms");
  assert.equal(token("--press-scale"), "0.97");
  assert.equal(token("--press-delay"), "60ms");

  const spring = declarations(css).find(({ declaration }) => declaration.startsWith("--ease-spring:"));
  assert.ok(spring, "--ease-spring is emitted where ease-spring is used");
  const stops = spring.declaration.match(/linear\(([^)]*)\)/)[1].split(",").map(Number);
  assert.equal(stops[0], 0);
  assert.equal(stops.at(-1), 1);
  assert.ok(stops.every((v, i) => i === 0 || v >= stops[i - 1]), "never turns back");
  assert.ok(stops.every((v) => v <= 1), "never overshoots");
  // Tailwind's own --ease-out is left as it is, so a site's ease-out doesn't change.
  const built = await build(["ease-out"]);
  assert.ok(built.includes("--ease-out: cubic-bezier(0, 0, 0.2, 1)"));

  // SheetContent references --ease-spring through an arbitrary property so it doesn't clash with keyboard-follow;
  // confirm Tailwind still emits --ease-spring when referenced that way.
  const sheetCss = await build(["animation-duration-(--duration-base)", "[--tw-ease:var(--ease-spring)]"]);
  assert.ok(
    declarations(sheetCss).some(({ declaration }) => declaration.startsWith("--ease-spring:")),
    "--ease-spring is emitted when referenced via [--tw-ease:var(--ease-spring)]",
  );

  // SidebarMenuButton and SidebarMenuSubButton truncate their label span even when Haptic is appended as :last-child.
  const sidebarCss = await build(["[&>span:has(+[data-haptic]:last-child)]:truncate"]);
  assert.ok(
    declarations(sidebarCss).some(
      ({ context, declaration }) =>
        /:has\(\s*\+\s*\[data-haptic\]:last-child\)/.test(context.at(-1) ?? "") &&
        declaration === "text-overflow: ellipsis",
    ),
    "sidebar label truncation selector compiles for a trailing [data-haptic] sibling",
  );
});
