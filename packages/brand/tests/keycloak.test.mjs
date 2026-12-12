// The Keycloak login and account themes (src/keycloak.mjs, dist/keycloak/angle/): children of Keycloak's own themes,
// every colour from lib/theme.js, every file the CSS points at present, and text that passes WCAG AA in both modes.
// CI's stale-dist check fails when dist/ differs from a fresh build, so a hand edit there can't ship.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { contrast, themes } from "@angleos/brand";
import { KEYCLOAK_FACES, accountCss, loginCss } from "../src/keycloak.mjs";
import { CDN_FONTS_URL, cdnFonts } from "../src/fonts.mjs";

const dist = new URL("../dist/keycloak/angle/", import.meta.url).pathname;
const css = { login: loginCss(), account: accountCss() };
const props = (part) => Object.fromEntries(readFileSync(join(dist, part, "theme.properties"), "utf8").split("\n")
  .filter((l) => l && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
/** The declarations of the first rule whose selector is exactly `selector`. */
function vars(text, selector) {
  const at = text.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, selector);
  const body = text.slice(text.indexOf("{", at) + 1, text.indexOf("}", at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
}

test("dist holds what the source builds", () => {
  assert.equal(readFileSync(join(dist, "login/resources/css/angle.css"), "utf8"), css.login);
  assert.equal(readFileSync(join(dist, "account/resources/css/angle.css"), "utf8"), css.account);
});

test("each part is a child of Keycloak's current theme, with its dark mode on", () => {
  const login = props("login");
  assert.equal(login.parent, "keycloak.v2");
  assert.equal(login.styles, "css/styles.css css/angle.css");
  const account = props("account");
  assert.equal(account.parent, "keycloak.v3");
  assert.equal(account.styles, "css/angle.css");
  for (const p of [login, account]) {
    assert.equal(p.darkMode, "true");
    assert.equal(p.kcDarkModeClass, "pf-v5-theme-dark");
  }
  assert.ok(existsSync(join(dist, "account/resources", account.favIcon)), account.favIcon);
  assert.ok(existsSync(join(dist, "account/resources", account.logo)), account.logo);
  assert.ok(existsSync(join(dist, "login/resources/img/favicon.ico")), "keycloak.v2 links img/favicon.ico");
});

test("every colour comes from the Paper and Night colourways: none is copied by hand", () => {
  const allowed = new Set([...Object.values(themes.paper.colors), ...Object.values(themes.night.colors)].map((h) => h.toUpperCase()));
  for (const [part, text] of Object.entries(css)) {
    const hexes = text.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    assert.ok(hexes.length > 10, part);
    for (const h of hexes) assert.ok(allowed.has(h.toUpperCase()), `${part}: ${h}`);
    assert.doesNotMatch(text, /rgba?\(|hsla?\(|oklch\(/, `${part}: colours are the tokens' hex`);
  }
});

test("every url() in the CSS is a file in the theme or a font the CDN publishes", () => {
  const published = new Set(cdnFonts().map((f) => CDN_FONTS_URL + f.path.slice("fonts/".length)));
  for (const [part, text] of Object.entries(css)) {
    for (const [, url] of text.matchAll(/url\("([^"]+)"\)/g)) {
      if (url.startsWith("https:")) assert.ok(published.has(url), `${part}: ${url} isn't on the CDN`);
      else assert.ok(existsSync(join(dist, part, "resources/css", url)), `${part}: ${url}`);
    }
    for (const f of KEYCLOAK_FACES) assert.ok(text.includes(`url("${f.url}")`), `${part}: ${f.family} ${f.weight}`);
    assert.deepEqual(KEYCLOAK_FACES.map((f) => `${f.family} ${f.weight}`),
      ["Geist 400", "Geist 500", "Geist 600", "Geist 700", "Geist Mono 400"]);
  }
});

test("WCAG AA in light and dark: text 4.5:1 on the card and page, input edges and the focus ring 3:1", () => {
  for (const [part, text] of Object.entries(css)) {
    for (const [mode, v] of [["light", vars(text, ":root")], ["dark", vars(text, ":root.pf-v5-theme-dark")]]) {
      const at = `${part} ${mode}`;
      for (const ground of [v["--angle-card"], v["--angle-page"]]) {
        assert.ok(contrast(v["--pf-v5-global--Color--100"], ground) >= 4.5, `${at}: text on ${ground}`);
        assert.ok(contrast(v["--pf-v5-global--Color--200"], ground) >= 4.5, `${at}: secondary text on ${ground}`);
        assert.ok(contrast(v["--pf-v5-global--link--Color"], ground) >= 4.5, `${at}: links on ${ground}`);
        assert.ok(contrast(v["--pf-v5-global--danger-color--100"], ground) >= 4.5, `${at}: errors on ${ground}`);
      }
      assert.ok(contrast(v["--angle-primary-foreground"], v["--angle-primary"]) >= 4.5, `${at}: primary button`);
      assert.ok(contrast(v["--pf-v5-global--BorderColor--200"], v["--angle-field"]) >= 3, `${at}: input edge`);
      assert.ok(contrast(v["--angle-ring"], v["--angle-card"]) >= 3, `${at}: focus ring`);
      assert.ok(contrast(v["--angle-sidebar-foreground"], v["--angle-sidebar"]) >= 4.5, `${at}: navigation`);
    }
  }
});

test("both modes set the same variables, so dark never falls back to a light value", () => {
  for (const [part, text] of Object.entries(css)) {
    const light = Object.keys(vars(text, ":root")).filter((k) => !k.startsWith("--keycloak-"));
    assert.deepEqual(Object.keys(vars(text, ":root.pf-v5-theme-dark")).sort(), light.sort(), part);
  }
});

test("login theme suppresses Keycloak's default master realm logo and styles IdP buttons with brand tokens", () => {
  const light = vars(css.login, ":root");
  assert.equal(light["--keycloak-logo-url"], "none");
  assert.equal(light["--keycloak-logo-height"], "0");
  assert.equal(light["--keycloak-logo-width"], "0");
  assert.match(css.login, /#kc-header-wrapper \.kc-logo-text\s*\{\s*display:\s*none;\s*\}/);
  assert.match(css.login, /--pf-v5-c-button--m-tertiary--Color:\s*var\(--angle-foreground\);/);
  assert.match(css.login, /#kc-social-providers \.pf-v5-c-button\.pf-m-tertiary\s*\{[^}]*--pf-v5-c-button--m-tertiary--after--BorderColor:\s*var\(--pf-v5-global--BorderColor--300\);/);
});
