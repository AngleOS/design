// @angleos/ui/email renders the web components' own recipes (src/recipes) as email. This is the guardrail that keeps
// the two from drifting: every variant of every recipe goes through the email path, and the walk fails on a class
// that neither resolves to a literal inline style nor is on filter.ts's list, and on a value that isn't the token's.
// A new variant with a utility the inliner can't handle fails here first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { render } from "react-email";
import {
  Button,
  classify,
  createEmailStyles,
  emailClasses,
  emailColors,
  EmailDocument,
  emailTypeScale,
  Heading,
  Logo,
  radiusPx,
  radiusScale,
  recipeClasses,
  Text,
} from "@angleos/ui/email";

// A theme with a different colour for every token, so a class resolving to the wrong token can't pass by chance.
const palette = (seed) =>
  Object.fromEntries(
    emailColors.map((name, i) => [name, `#${[seed + i * 7, 0x30 + i * 9, 0xf0 - i * 11].map((c) => (c % 256).toString(16).padStart(2, "0")).join("").toUpperCase()}`]),
  );
const tokens = {
  light: palette(0x10),
  dark: palette(0x90),
  fontSans: '"Test Sans", Arial, sans-serif',
  fontMono: '"Test Mono", "Courier New", monospace',
  radius: "0.5rem",
};
const styles = await createEmailStyles(tokens);
const lists = [...recipeClasses(), ...Object.values(emailClasses)];
const classes = [...new Set(lists.flatMap((l) => l.split(/\s+/)).filter(Boolean))];

/** A colour at an alpha over the background, as a client shows it. */
function mix(hex, alpha, background) {
  const rgb = (x) => [0, 2, 4].map((i) => Number.parseInt(x.slice(1 + i, 3 + i), 16));
  const [c, b] = [rgb(hex), rgb(background)];
  return `#${c.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

test("every class of every recipe variant resolves to a literal inline style, or filter.ts leaves it out", () => {
  assert.ok(lists.length > 30, `expected the recipes' variants, found ${lists.length} class lists`);
  const unresolved = new Set();
  for (const list of lists) for (const u of styles.resolve(list).unresolved) unresolved.add(`${u.cls}: ${u.why}`);
  assert.deepEqual([...unresolved], []);
});

test("a class the inliner can't handle fails the walk; one filter.ts lists is left out, with its reason", () => {
  const r = styles.resolve("bg-primary supports-[display:grid]:p-2 text-chart-1 shadow-[var(--x)] backdrop-blur-sm hover:bg-muted");
  assert.deepEqual(
    r.unresolved.map((u) => u.cls),
    ["supports-[display:grid]:p-2", "text-chart-1", "shadow-[var(--x)]", "backdrop-blur-sm"],
  );
  assert.equal(r.dropped.length, 1);
  assert.match(r.dropped[0].reason, /hover/);
  assert.equal(r.style.backgroundColor, tokens.light.primary);
});

test("colours, type, radius, spacing and fonts are the theme's values, light and dark", () => {
  const colour = new RegExp(`^(bg|text|border|decoration)-(${emailColors.join("|")})(?:/(\\d+))?$`);
  const property = { bg: "backgroundColor", text: "color", border: "borderColor", decoration: "textDecorationColor" };
  const checked = { colour: 0, type: 0, radius: 0, spacing: 0, font: 0 };
  for (const cls of classes) {
    const c = classify(cls);
    if (c.kind !== "keep") continue;
    const u = c.utility;
    const r = styles.resolve(u);
    let m;
    if ((m = colour.exec(u))) {
      const [, kind, name, alpha] = m;
      const expect = (scheme) =>
        alpha ? mix(tokens[scheme][name], Number(alpha) / 100, tokens[scheme].background) : tokens[scheme][name];
      assert.equal(r.style[property[kind]], expect("light"), `${cls} in light mode`);
      const dark = r.className && styles.darkRules().get(r.className)?.[property[kind]];
      assert.equal(dark, expect("dark"), `${cls} in dark mode`);
      checked.colour++;
    } else if ((m = /^text-(xs|sm|base|lg|xl|2xl|3xl)$/.exec(u))) {
      const [size, lineHeight] = emailTypeScale[m[1]];
      assert.deepEqual([r.style.fontSize, r.style.lineHeight], [size, lineHeight], cls);
      checked.type++;
    } else if ((m = /^rounded-(sm|md|lg|xl|2xl|3xl|4xl)$/.exec(u))) {
      assert.equal(r.style.borderRadius, `${radiusPx(tokens.radius) * radiusScale[m[1]]}px`, cls);
      checked.radius++;
    } else if ((m = /^(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|h|w|size)-(\d+(?:\.\d+)?)$/.exec(u))) {
      for (const v of Object.values(r.style)) assert.equal(v, `${Number(m[2]) * 4}px`, cls);
      checked.spacing++;
    } else if ((m = /^font-(sans|mono)$/.exec(u))) {
      const stack = (f) => f.replace(/,\s*/g, ",");
      assert.equal(stack(r.style.fontFamily), stack(m[1] === "sans" ? tokens.fontSans : tokens.fontMono), cls);
      checked.font++;
    }
    // Whatever the class, a colour in its style is one of the theme's, or one mixed from it (a /alpha class).
    for (const [k, v] of Object.entries(r.style)) {
      for (const hex of v.match(/#[0-9A-F]{6}\b/gi) ?? []) {
        assert.ok(Object.values(tokens.light).includes(hex.toUpperCase()) || /\/\d+$/.test(u), `${cls}: ${k} ${v}`);
      }
    }
  }
  for (const [kind, n] of Object.entries(checked)) assert.ok(n > 0, `no ${kind} class was checked`);
});

test("email's radius scale and control heights are styles.css's", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  for (const [step, factor] of Object.entries(radiusScale)) {
    const m = new RegExp(`--radius-${step}: (?:calc\\(var\\(--radius\\) \\* ([\\d.]+)\\)|var\\(--radius\\));`).exec(css);
    assert.ok(m, `styles.css sets --radius-${step}`);
    assert.equal(Number(m[1] ?? 1), factor, `--radius-${step}`);
  }
  // On a touch screen, as an email is read as often as not.
  const touch = /@media \(pointer: coarse\) \{\s*:root \{\s*--control: ([\d.]+)rem;\s*--control-lg: ([\d.]+)rem;/.exec(css);
  assert.ok(touch);
  assert.equal(styles.resolve("h-(--control)").style.height, `${Number(touch[1]) * 16}px`);
  assert.equal(styles.resolve("h-(--control-lg)").style.height, `${Number(touch[2]) * 16}px`);
});

test("an email document: lang and dir, layout tables marked presentation, dark mode for every client that has it", async () => {
  const html = await render(
    h(
      EmailDocument,
      { tokens, title: "Subject", preview: "Preheader", lang: "fr", dir: "rtl" },
      h(Logo, { src: "https://example.com/l.png", darkSrc: "https://example.com/d.png", width: 200, height: 40, alt: "Example" }),
      h(Heading, null, "Titre"),
      h(Text, { tone: "muted" }, "Corps"),
      h(Button, { href: "https://example.com/go" }, "Continuer"),
    ),
  );
  assert.match(html, /<html[^>]* lang="fr"/);
  assert.match(html, /<html[^>]* dir="rtl"/);
  for (const [table] of html.matchAll(/<table\b[^>]*>/g)) assert.match(table, /role="presentation"/);
  assert.match(html, /<meta name="color-scheme" content="light dark"/);
  assert.match(html, /@media \(prefers-color-scheme: ?dark\)/);
  assert.match(html, /\[data-ogsc\]/);
  assert.match(html, new RegExp(tokens.dark.foreground));
  assert.match(html, /src="https:\/\/example.com\/d.png"/);
  // Body text at 16 px, and the button's tap target at least 44 px tall: VML for classic Outlook, padding elsewhere.
  assert.match(html, /<p[^>]*style="[^"]*font-size:16px[^"]*"[^>]*>Corps/);
  const vml = /<v:roundrect[^>]*style="height:(\d+)px/.exec(html);
  assert.ok(vml && Number(vml[1]) >= 44, "VML button height");
  const link = /<a href="https:\/\/example.com\/go"[^>]*style="([^"]*)"/.exec(html)[1];
  const px = (p) => Number(new RegExp(`(?:^|;)${p}:([\\d.]+)px`).exec(link)?.[1] ?? 0);
  assert.ok(px("padding-top") + px("padding-bottom") + px("line-height") + 2 * px("border-width") >= 44, link);
});
