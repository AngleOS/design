// Themes: Angle's passes WCAG AA as it is; a client's theme with a colour that doesn't is fixed, with a warning.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast } from "@angleos/brand";
import { angleTheme, createTheme, minContrast, safeDark, safeLight } from "@angleos/email";

const logo = { src: "https://acme.example/logo.png", width: 120, height: 32, alt: "Acme" };
const pairs = [
  ["foreground", "background"], ["muted-foreground", "background"], ["muted-foreground", "muted"],
  ["card-foreground", "card"], ["primary-foreground", "primary"], ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"], ["destructive", "background"],
];

test("Angle's theme needs no fixing, light or dark", () => {
  assert.deepEqual(angleTheme.warnings, []);
  for (const scheme of ["light", "dark"]) {
    for (const [text, surface] of pairs) {
      const c = angleTheme.tokens[scheme];
      assert.ok(contrast(c[text], c[surface]) >= minContrast, `${scheme} ${text} on ${surface}`);
    }
  }
  assert.match(angleTheme.tokens.fontSans, /^"Geist"/);
  assert.match(angleTheme.tokens.fontFaceCss ?? "", /@font-face/);
});

test("the safe defaults pass AA", () => {
  const theme = createTheme({ name: "Plain", light: {}, logo });
  assert.deepEqual(theme.warnings, []);
  assert.deepEqual(theme.tokens.light, safeLight);
  assert.deepEqual(theme.tokens.dark, safeDark);
});

test("a text colour under 4.5:1 on its surface becomes black or white, with a warning", () => {
  const theme = createTheme({ name: "Acme", light: { primary: "#FFE14D", "primary-foreground": "#FFFFFF", "muted-foreground": "#BBBBBB" }, logo });
  assert.equal(theme.tokens.light["primary-foreground"], "#000000");
  assert.equal(theme.tokens.light["muted-foreground"], "#000000");
  // The fill stays the brand's: only text colours change.
  assert.equal(theme.tokens.light.primary, "#FFE14D");
  assert.match(theme.warnings.join("\n"), /light primary-foreground #FFFFFF on primary #FFE14D is 1\.\d\d:1, under 4\.5:1; using #000000/);
  for (const [text, surface] of pairs) {
    const c = theme.tokens.light;
    assert.ok(contrast(c[text], c[surface]) >= minContrast, `${text} on ${surface}`);
  }
});

test("a colour that isn't #RRGGBB takes the safe default", () => {
  const theme = createTheme({ name: "Acme", light: { primary: "blue" }, dark: { background: "#000" }, logo });
  assert.equal(theme.tokens.light.primary, safeLight.primary);
  assert.equal(theme.tokens.dark.background, safeDark.background);
  assert.equal(theme.warnings.length, 2);
});
