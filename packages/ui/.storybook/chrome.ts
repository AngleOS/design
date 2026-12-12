// "Angle Design": Storybook's own chrome (sidebar, toolbar, addon panels, docs pages) in Angle's colours and type, for
// the dark-mode addon (@storybook-community/storybook-dark-mode). Dark (Night) is the default; light is Paper. Every
// colour and font comes from @angleos/brand's palette and type, so the chrome follows the brand when it changes. The
// sidebar's logo is the "Angle Design" lockup (lockup.ts).
// Loaded by main.ts, manager.tsx and preview.tsx, and checked by tests/storybook-chrome.test.mjs.
import { palette, scale, type } from "@angleos/brand";
import { create } from "storybook/theming";

// The brand assets Storybook serves (main.ts, staticDirs): `from` inside @angleos/brand, `to` in the built site.
export const brandStatic = [
  { from: "dist/app-icon", to: "/" },
  { from: "fonts", to: "/angle/fonts" },
] as const;
// Where the sidebar's "Angle Design" lockup is served: angle-design-{dark,light}.svg, which main.ts writes (lockup.ts).
export const lockupStatic = "/angle/design";

export const title = "Angle Design";
const brand = { brandTitle: title, brandUrl: "/brand/", brandTarget: "_self" };
const fontBase = `"${type.sans.family}", "${type.sans.family} Fallback", ui-sans-serif, system-ui, sans-serif`;
const fontCode = `"${type.mono.family}", "${type.mono.family} Fallback", ui-monospace, monospace`;
const { night, jet, silver, white, pear, castleton } = palette;
const silverScale = scale(silver.hex);
const castletonScale = scale(castleton.hex);

// Night ground, Jet raised surfaces, Pear accent (selection, focus, links), white and Silver text.
export const dark = create({
  base: "dark",
  ...brand,
  brandImage: `.${lockupStatic}/angle-design-dark.svg`,
  colorPrimary: pear.hex,
  colorSecondary: pear.hex,
  appBg: night.hex,
  appContentBg: night.hex,
  appPreviewBg: night.hex,
  appHoverBg: jet.hex,
  appBorderColor: jet.hex,
  appBorderRadius: 6,
  fontBase,
  fontCode,
  textColor: white.hex,
  textInverseColor: night.hex,
  textMutedColor: silver.hex,
  barBg: night.hex,
  barTextColor: silver.hex,
  barHoverColor: pear.hex,
  barSelectedColor: pear.hex,
  buttonBg: jet.hex,
  buttonBorder: jet.hex,
  booleanBg: night.hex,
  booleanSelectedBg: jet.hex,
  inputBg: night.hex,
  inputBorder: silverScale[700],
  inputTextColor: white.hex,
  inputBorderRadius: 6,
});

// Paper: white ground, Castleton accent, Night text.
export const light = create({
  base: "light",
  ...brand,
  brandImage: `.${lockupStatic}/angle-design-light.svg`,
  colorPrimary: castleton.hex,
  colorSecondary: castleton.hex,
  appBg: white.hex,
  appContentBg: white.hex,
  appPreviewBg: white.hex,
  appHoverBg: castletonScale[50],
  appBorderColor: silver.hex,
  appBorderRadius: 6,
  fontBase,
  fontCode,
  textColor: night.hex,
  textInverseColor: white.hex,
  textMutedColor: jet.hex,
  barBg: white.hex,
  barTextColor: jet.hex,
  barHoverColor: castleton.hex,
  barSelectedColor: castleton.hex,
  buttonBg: white.hex,
  buttonBorder: silver.hex,
  booleanBg: castletonScale[50],
  booleanSelectedBg: white.hex,
  inputBg: white.hex,
  inputBorder: silverScale[700],
  inputTextColor: night.hex,
  inputBorderRadius: 6,
});

// The addon's parameters (preview.tsx). The 🌙 toggle sets the manager's <html> class and tells the preview, whose
// decorator sets the canvas's own .dark (an Angle colourway still forces its scheme there).
export const darkMode = {
  current: "dark" as const,
  dark,
  light,
  classTarget: "html",
  darkClass: "dark",
  lightClass: "light",
  stylePreview: false,
};

// Manager CSS the theme variables can't reach. Storybook caps brandImage at 150 px wide, which would shrink the lockup
// to 12 px tall: it takes the header's width instead, the logo about as tall as it is alone. And Storybook draws the
// selected sidebar row in white on a darkened accent, unreadable on Pear: in dark it is Night on Pear.
export const managerCss = `
.sidebar-header img[alt="${title}"] { max-width: 100% !important; }
.sidebar-header img[alt="${title}"] { height: auto; }
html.dark .sidebar-item[data-selected="true"]::before { background: ${pear.hex} !important; }
html.dark .sidebar-item[data-selected="true"], html.dark .sidebar-item[data-selected="true"] * { color: ${night.hex} !important; }
`;
