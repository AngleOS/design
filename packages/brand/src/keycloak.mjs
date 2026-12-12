// The Angle theme for Keycloak's login pages and account console (AngleOS/infra keycloak/themes/angle; design
// D-20261211-keycloak-theme). Each is a child of Keycloak's own theme (keycloak.v2 login, keycloak.v3 account) that
// adds one stylesheet: PatternFly 5's global variables set from the Paper (light) and Night (dark) colourways of
// lib/theme.js, Geist from the brand's CDN (src/fonts.mjs), and the logo and favicon this build draws. No template is overridden, so a Keycloak
// upgrade keeps every page working. build.mjs writes the files to dist/keycloak/angle/; the email theme is
// @angleos/email's (its dist/keycloak/). infra vendors both with keycloak/scripts/theme-sync.sh.
import { lockups, type } from "../lib/brand.js";
import { radius, themes } from "../lib/theme.js";
import * as C from "./compose.mjs";
import { CDN_FACES, CDN_FONTS_URL, cdnFonts } from "./fonts.mjs";

/**
 * The faces the pages use: Geist's Latin subsets (the realm is English only), from the brand's CDN, where emails and
 * sites take them too (immutable, content-hashed names; CORS open; Keycloak's CSP doesn't limit fonts). Loading them
 * keeps four copies of the fonts out of the package (its size budget, tests/package.test.mjs).
 */
const cdnPaths = cdnFonts().map((f) => f.path);
export const KEYCLOAK_FACES = CDN_FACES.filter((f) => f.family === "Geist" || f.weight === 400).map((f) => ({
  family: f.family,
  weight: f.weight,
  url: CDN_FONTS_URL + cdnPaths.find((p) => p.startsWith(`fonts/geist/${f.file}-latin.`)).slice("fonts/".length),
}));

/** The header logo: the horizontal lockup, `LOGO_HEIGHT` px tall. */
const LOGO_HEIGHT = 28;
const logoWidth = +((lockups.horizontal.w / lockups.horizontal.h) * LOGO_HEIGHT).toFixed(2);

const sans = `"${type.sans.family}", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
const mono = `"${type.mono.family}", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace`;

/** A colour `pct` of the way from `a` to `b`: hover and pressed states, from the theme's own colours. */
const mix = (a, b, pct) => `color-mix(in srgb, ${a}, ${b} ${pct}%)`;

/** PatternFly 5's global variables, from one colourway. The page sits on `page`, its card on `card`, inputs on `field`. */
function globals(c, { page, card, field }) {
  return {
    "--pf-v5-global--FontFamily--text": sans,
    "--pf-v5-global--FontFamily--text--vf": sans,
    "--pf-v5-global--FontFamily--heading": sans,
    "--pf-v5-global--FontFamily--heading--vf": sans,
    "--pf-v5-global--FontFamily--monospace": mono,
    "--pf-v5-global--FontFamily--monospace--vf": mono,
    "--pf-v5-global--BorderRadius--sm": `calc(${radius} - 2px)`,
    "--pf-v5-global--primary-color--100": c.primary,
    "--pf-v5-global--primary-color--200": mix(c.primary, c.foreground, 20),
    "--pf-v5-global--primary-color--dark-100": c.primary,
    "--pf-v5-global--primary-color--light-100": c.primary,
    "--pf-v5-global--link--Color": c.primary,
    "--pf-v5-global--link--Color--hover": mix(c.primary, c.foreground, 20),
    "--pf-v5-global--link--Color--dark": c.primary,
    "--pf-v5-global--link--Color--dark--hover": mix(c.primary, c.foreground, 20),
    "--pf-v5-global--active-color--100": c.ring,
    "--pf-v5-global--BackgroundColor--100": card,
    "--pf-v5-global--BackgroundColor--150": c.muted,
    "--pf-v5-global--BackgroundColor--200": page,
    "--pf-v5-global--BackgroundColor--light-100": card,
    "--pf-v5-global--BackgroundColor--light-200": c.muted,
    "--pf-v5-global--BackgroundColor--light-300": c.muted,
    "--pf-v5-global--Color--100": c.foreground,
    "--pf-v5-global--Color--200": c["muted-foreground"],
    "--pf-v5-global--BorderColor--100": c.border,
    // Form controls draw a hairline (300) and a stronger bottom edge (200): 3:1 against the card (WCAG 1.4.11).
    "--pf-v5-global--BorderColor--200": c["muted-foreground"],
    "--pf-v5-global--BorderColor--300": c.input,
    "--pf-v5-global--danger-color--100": c.destructive,
    "--pf-v5-global--success-color--100": c.success,
    "--pf-v5-global--warning-color--100": c.caution,
    "--angle-page": page,
    "--angle-card": card,
    "--angle-border": c.border,
    "--angle-primary": c.primary,
    "--angle-primary-foreground": c["primary-foreground"],
    "--angle-primary-hover": mix(c.primary, c.foreground, 20),
    "--angle-ring": c.ring,
    "--angle-field": field,
    "--angle-muted": c.muted,
    "--angle-foreground": c.foreground,
    "--angle-muted-foreground": c["muted-foreground"],
    "--angle-sidebar": c.sidebar,
    "--angle-sidebar-foreground": c["sidebar-foreground"],
    "--angle-sidebar-accent": c["sidebar-accent"],
    "--angle-sidebar-border": c["sidebar-border"],
    "--angle-sidebar-primary": c["sidebar-primary"],
    "--angle-masthead": themes.night.colors.background,
    "--angle-masthead-border": themes.night.colors.border,
  };
}

const light = themes.paper.colors;
const dark = themes.night.colors;
const lightVars = globals(light, { page: light.muted, card: light.card, field: light.card });
const darkVars = globals(dark, { page: dark.background, card: dark.card, field: dark.background });
const block = (selector, vars) => `${selector} {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}\n`;

function fontFaces() {
  return KEYCLOAK_FACES.map((f) =>
    `@font-face {\n  font-family: "${f.family}";\n  font-style: normal;\n  font-weight: ${f.weight};\n  font-display: swap;\n` +
    `  src: url("${f.url}") format("woff2");\n}\n`).join("");
}

// Both pages: Keycloak toggles .pf-v5-theme-dark on <html> from prefers-color-scheme. PatternFly's own dark values
// sit in :where(), so :root wins over them and the dark block below wins over :root.
const head = (what) =>
  `/* The Angle theme for Keycloak's ${what}: generated by AngleOS/design packages/brand/src/keycloak.mjs from\n` +
  `   @angleos/brand's tokens. Don't edit: change the source and rebuild. */\n`;

const shared = `
body {
  font-family: var(--pf-v5-global--FontFamily--text);
  -webkit-font-smoothing: antialiased;
}

:root .pf-v5-c-button {
  --pf-v5-c-button--BorderRadius: var(--pf-v5-global--BorderRadius--sm);
  --pf-v5-c-button--FontWeight: 500;
  --pf-v5-c-button--m-primary--BackgroundColor: var(--angle-primary);
  --pf-v5-c-button--m-primary--Color: var(--angle-primary-foreground);
  --pf-v5-c-button--m-primary--hover--BackgroundColor: var(--angle-primary-hover);
  --pf-v5-c-button--m-primary--hover--Color: var(--angle-primary-foreground);
  --pf-v5-c-button--m-primary--focus--BackgroundColor: var(--angle-primary-hover);
  --pf-v5-c-button--m-primary--focus--Color: var(--angle-primary-foreground);
  --pf-v5-c-button--m-primary--active--BackgroundColor: var(--angle-primary-hover);
  --pf-v5-c-button--m-primary--active--Color: var(--angle-primary-foreground);
  --pf-v5-c-button--m-secondary--Color: var(--angle-foreground);
  --pf-v5-c-button--m-secondary--hover--Color: var(--angle-foreground);
  --pf-v5-c-button--m-secondary--focus--Color: var(--angle-foreground);
  --pf-v5-c-button--m-secondary--active--Color: var(--angle-foreground);
  --pf-v5-c-button--m-secondary--after--BorderColor: var(--pf-v5-global--BorderColor--300);
  --pf-v5-c-button--m-secondary--hover--after--BorderColor: var(--pf-v5-global--BorderColor--200);
  --pf-v5-c-button--m-secondary--focus--after--BorderColor: var(--angle-ring);
  --pf-v5-c-button--m-secondary--active--after--BorderColor: var(--angle-ring);
  --pf-v5-c-button--m-tertiary--Color: var(--angle-foreground);
  --pf-v5-c-button--m-tertiary--hover--Color: var(--angle-foreground);
  --pf-v5-c-button--m-tertiary--focus--Color: var(--angle-foreground);
  --pf-v5-c-button--m-tertiary--active--Color: var(--angle-foreground);
  --pf-v5-c-button--m-tertiary--after--BorderColor: var(--pf-v5-global--BorderColor--300);
  --pf-v5-c-button--m-tertiary--hover--after--BorderColor: var(--pf-v5-global--BorderColor--200);
  --pf-v5-c-button--m-tertiary--focus--after--BorderColor: var(--angle-ring);
  --pf-v5-c-button--m-tertiary--active--after--BorderColor: var(--angle-ring);
  --pf-v5-c-button--m-link--Color: var(--angle-primary);
  --pf-v5-c-button--m-link--hover--Color: var(--angle-primary-hover);
}

:root .pf-v5-c-button.pf-m-primary .pf-v5-c-button__icon,
:root .pf-v5-c-button.pf-m-primary {
  color: var(--angle-primary-foreground);
}

/* The show-password toggle and other control buttons sit beside an input: draw them as one. */
:root .pf-v5-c-button.pf-m-control {
  --pf-v5-c-button--m-control--BackgroundColor: var(--angle-field);
  --pf-v5-c-button--m-control--hover--BackgroundColor: var(--angle-field);
  --pf-v5-c-button--m-control--focus--BackgroundColor: var(--angle-field);
  --pf-v5-c-button--m-control--active--BackgroundColor: var(--angle-field);
  --pf-v5-c-button--m-control--Color: var(--angle-muted-foreground);
  --pf-v5-c-button--m-control--hover--Color: var(--angle-foreground);
  --pf-v5-c-button--m-control--after--BorderColor: var(--pf-v5-global--BorderColor--300) var(--pf-v5-global--BorderColor--300) var(--pf-v5-global--BorderColor--200);
}

:root .pf-v5-c-form-control {
  --pf-v5-c-form-control--BackgroundColor: var(--angle-field);
  --pf-v5-c-form-control--BorderRadius: var(--pf-v5-global--BorderRadius--sm);
  --pf-v5-c-form-control--before--BorderRadius: var(--pf-v5-global--BorderRadius--sm);
  --pf-v5-c-form-control--after--BorderRadius: var(--pf-v5-global--BorderRadius--sm);
}

:focus-visible {
  outline-color: var(--angle-ring);
}

a {
  text-underline-offset: 0.2em;
}
`;

/** The login pages' stylesheet: css/angle.css after keycloak.v2's css/styles.css. */
export function loginCss() {
  return head("login pages") + fontFaces() + "\n" + block(":root", {
    ...lightVars,
    "--keycloak-logo-url": "none",
    "--keycloak-logo-height": "0",
    "--keycloak-logo-width": "0",
    "--keycloak-bg-logo-url": "none",
    "--keycloak-card-top-color": "transparent",
    "--angle-logo": 'url("../img/angle-logo-light.svg")',
  }) + "\n" + block(":root.pf-v5-theme-dark", { ...darkVars, "--angle-logo": 'url("../img/angle-logo-dark.svg")' }) + shared + `
.login-pf body {
  background: var(--angle-page);
  color: var(--pf-v5-global--Color--100);
}

/* The logo in place of the realm's name: the text stays for screen readers. */
#kc-header-wrapper {
  font-size: 0;
  line-height: 0;
  letter-spacing: 0;
  color: transparent !important;
  padding: 0;
}
#kc-header-wrapper::before {
  content: "";
  display: block;
  width: ${logoWidth}px;
  height: ${LOGO_HEIGHT}px;
  margin: 0 auto;
  background: var(--angle-logo) center / contain no-repeat;
}
/* Realms whose default displayNameHtml is <div class="kc-logo-text"> (such as master) draw keycloak.v2's
   300x63 logo box: hide it so only the Angle lockup in ::before renders. */
#kc-header-wrapper .kc-logo-text {
  display: none;
}

#kc-social-providers .pf-v5-c-button.pf-m-tertiary {
  --pf-v5-c-button--m-tertiary--after--BorderColor: var(--pf-v5-global--BorderColor--300);
  --pf-v5-c-button--m-tertiary--hover--after--BorderColor: var(--pf-v5-global--BorderColor--200);
  --pf-v5-c-button--m-tertiary--focus--after--BorderColor: var(--angle-ring);
  --pf-v5-c-button--m-tertiary--active--after--BorderColor: var(--angle-ring);
}

.pf-v5-c-login__main {
  background: var(--angle-card);
  border: 1px solid var(--angle-border);
  border-radius: ${radius};
  box-shadow: none;
  overflow: hidden;
}
.pf-v5-c-login__main-header {
  border-top: 0;
}
#kc-page-title {
  font-weight: 600;
  letter-spacing: -0.01em;
}

@media (max-width: 767.98px) {
  .pf-v5-c-login__main {
    border-radius: 0;
    border-inline: 0;
  }
}
`;
}

/** The account console's stylesheet: the masthead on Night in both modes, the rest from the colourway. */
export function accountCss() {
  return head("account console") + fontFaces() + "\n" + block(":root", lightVars) + "\n" +
    block(":root.pf-v5-theme-dark", darkVars) + shared + `
:root .pf-v5-c-page {
  --pf-v5-c-page__sidebar--BackgroundColor: var(--angle-sidebar);
}
:root .pf-v5-c-page__sidebar {
  border-inline-end: 1px solid var(--angle-sidebar-border);
}
:root .pf-v5-c-masthead {
  --pf-v5-c-masthead--BackgroundColor: var(--angle-masthead);
  border-bottom: 1px solid var(--angle-masthead-border);
}
:root .pf-v5-c-masthead .pf-v5-c-toolbar {
  --pf-v5-c-toolbar--BackgroundColor: transparent;
}
:root .pf-v5-c-masthead__brand img {
  height: ${LOGO_HEIGHT}px;
  width: auto;
}
@media (max-width: 575.98px) {
  :root .pf-v5-c-masthead__brand img {
    height: ${Math.round(LOGO_HEIGHT * 0.75)}px;
  }
}
/* The sidebar's navigation, on the colourway's sidebar: PatternFly's default nav is drawn for a dark one. */
:root .pf-v5-c-nav {
  --pf-v5-c-nav__link--Color: var(--angle-sidebar-foreground);
  --pf-v5-c-nav__link--hover--Color: var(--angle-sidebar-foreground);
  --pf-v5-c-nav__link--focus--Color: var(--angle-sidebar-foreground);
  --pf-v5-c-nav__link--active--Color: var(--angle-sidebar-foreground);
  --pf-v5-c-nav__link--m-current--Color: var(--angle-sidebar-foreground);
  --pf-v5-c-nav__link--hover--BackgroundColor: var(--angle-sidebar-accent);
  --pf-v5-c-nav__link--focus--BackgroundColor: var(--angle-sidebar-accent);
  --pf-v5-c-nav__link--active--BackgroundColor: var(--angle-sidebar-accent);
  --pf-v5-c-nav__link--m-current--BackgroundColor: var(--angle-sidebar-accent);
  --pf-v5-c-nav__item--m-current--not--m-expanded__link--BackgroundColor: var(--angle-sidebar-accent);
  --pf-v5-c-nav__link--before--BorderColor: var(--angle-sidebar-border);
  --pf-v5-c-nav__item--before--BorderColor: var(--angle-sidebar-border);
  --pf-v5-c-nav__link--after--BorderColor: var(--angle-sidebar-primary);
  --pf-v5-c-nav__link--hover--after--BorderColor: var(--angle-sidebar-border);
  --pf-v5-c-nav__link--focus--after--BorderColor: var(--angle-sidebar-primary);
  --pf-v5-c-nav__link--active--after--BorderColor: var(--angle-sidebar-primary);
  --pf-v5-c-nav__link--m-current--after--BorderColor: var(--angle-sidebar-primary);
  --pf-v5-c-nav__section-title--Color: var(--angle-muted-foreground);
  --pf-v5-c-nav__section-title--BorderBottomColor: var(--angle-sidebar-border);
}
:root .pf-v5-c-card {
  --pf-v5-c-card--BackgroundColor: var(--angle-card);
  border: 1px solid var(--angle-border);
  border-radius: ${radius};
  box-shadow: none;
}
`;
}

/** The theme.properties of each part, after its Keycloak parent. */
function properties(part) {
  const lines = part === "login"
    ? ["parent=keycloak.v2", "import=common/keycloak", "styles=css/styles.css css/angle.css", "darkMode=true", "kcDarkModeClass=pf-v5-theme-dark"]
    : ["parent=keycloak.v3", "darkMode=true", "kcDarkModeClass=pf-v5-theme-dark", "styles=css/angle.css",
      "favIcon=/img/favicon.svg", "favIconType=image/svg+xml", "logo=/img/angle-logo-dark.svg", "title=Angle account",
      "description=Your Angle account: profile, sign-in and devices."];
  return `# Generated by AngleOS/design packages/brand/src/keycloak.mjs (@angleos/brand). Don't edit.\n${lines.join("\n")}\n`;
}

/**
 * Every file of the login and account themes, as `{ path, data, note }` under keycloak/angle/. `favicon` is the
 * build's app-icon/favicon.svg and .ico.
 */
export function keycloakTheme({ faviconSvg, faviconIco }) {
  const files = [];
  const add = (path, data, note) => files.push({ path: `keycloak/angle/${path}`, data, note });
  const logos = { light: C.logo("horizontal", "paper"), dark: C.logo("horizontal", "night") };
  for (const part of ["login", "account"]) {
    add(`${part}/theme.properties`, properties(part), `Keycloak ${part} theme: keycloak.${part === "login" ? "v2" : "v3"}'s child`);
    add(`${part}/resources/css/angle.css`, part === "login" ? loginCss() : accountCss(), "PatternFly 5 variables from the Paper and Night colourways");
    for (const [mode, svg] of Object.entries(logos)) add(`${part}/resources/img/angle-logo-${mode}.svg`, svg, `the header logo, ${mode} mode`);
  }
  add("login/resources/img/favicon.ico", faviconIco, "the favicon keycloak.v2's template links");
  add("account/resources/img/favicon.svg", faviconSvg, "the account console's favicon");
  return files;
}
