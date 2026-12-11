// Every story under any theme, from the toolbar: Angle's (from @angleos/brand, including its colourways: paper, night,
// jet, castleton, pear, silver), the library's neutral default, Saltmarsh, a fictional client brand, and Angle Games, a
// real client brand (@angleos/brand/angle-games: Cream light, Dusk dark; Nunito for headings, from its fonts.css). A
// theme is one stylesheet of tokens (README.md, "Theming"), swapped in whole. Light or dark follows the dark-mode addon's 🌙 (the
// "Angle Design" chrome, chrome.ts); the tests set it with the hidden `scheme` global (vitest.config.ts).
import type { Decorator, Preview } from "@storybook/react-vite";
import { useDarkMode } from "@storybook-community/storybook-dark-mode";
import { MINIMAL_VIEWPORTS } from "storybook/viewport";
import "@angleos/brand/fonts.css";
import "@angleos/brand/angle-games/fonts.css";
import angle from "@angleos/brand/theme.css?inline";
import angleGames from "@angleos/brand/angle-games/theme.css?inline";
import neutral from "../themes/neutral.css?inline";
import demo from "./demo-theme.css?inline";
import { StoryThemeProvider, type StoryScheme, type StoryThemeName } from "./brand-slots.js";
import { darkMode } from "./chrome.js";
import "./storybook.css";

const themes: Record<string, string> = { neutral, angle, demo, "angle-games": angleGames };
const colourways = ["night", "jet", "castleton", "pear", "silver", "paper"] as const;
const darkColourways = new Set<string>(["night", "jet", "castleton"]);

const withTheme: Decorator = (Story, { globals }) => {
  const isDark = useDarkMode();
  const scheme = globals.scheme === "dark" || globals.scheme === "light" ? globals.scheme : isDark ? "dark" : "light";
  const themeName: StoryThemeName = globals.theme in themes ? globals.theme : "neutral";
  const colourway = typeof globals.colourway === "string" ? globals.colourway : "default";
  const isAngleColourway = themeName === "angle" && colourway !== "default";
  const effectiveScheme: StoryScheme = isAngleColourway
    ? darkColourways.has(colourway)
      ? "dark"
      : "light"
    : scheme;
  const style =
    document.getElementById("theme") ??
    document.head.appendChild(Object.assign(document.createElement("style"), { id: "theme" }));
  style.textContent = themes[themeName] ?? neutral;

  const root = document.documentElement;
  for (const cw of colourways) root.classList.remove(`angle-${cw}`);
  if (isAngleColourway) {
    root.classList.add(`angle-${colourway}`);
  }
  root.classList.toggle("dark", effectiveScheme === "dark");
  return (
    <StoryThemeProvider theme={themeName} scheme={effectiveScheme} colourway={colourway}>
      <Story />
    </StoryThemeProvider>
  );
};

const preview: Preview = {
  // Every component is `stable` unless its stories' meta says `tags: ["!stable", "experimental"]` (or "deprecated");
  // the sidebar badges the other two (manager.tsx).
  tags: ["stable"],
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: "The theme",
      toolbar: {
        title: "Theme",
        icon: "paintbrush",
        items: [
          { value: "neutral", title: "Neutral (the default)" },
          { value: "angle", title: "Angle" },
          { value: "demo", title: "Saltmarsh (a fictional client)" },
          { value: "angle-games", title: "Angle Games (client)" },
        ],
        dynamicTitle: true,
      },
    },
    // No toolbar: the 🌙 sets the scheme. A test run pins it here (vitest.config.ts).
    scheme: { description: "Light or dark (tests only; otherwise the 🌙)" },
    colourway: {
      description: "Angle colourway (when Theme is Angle)",
      toolbar: {
        title: "Colourway",
        icon: "contrast",
        items: [
          { value: "default", title: "Follow 🌙 (Paper / Night)" },
          { value: "night", title: "Night (dark)" },
          { value: "jet", title: "Jet (dark)" },
          { value: "castleton", title: "Castleton (dark)" },
          { value: "pear", title: "Pear (light)" },
          { value: "silver", title: "Silver (light)" },
          { value: "paper", title: "Paper (light)" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "neutral", colourway: "default" },
  parameters: {
    layout: "centered",
    darkMode,
    // The canvas ground is the theme's (body in styles.css); the toolbar's grid is the 8 px spacing grid.
    backgrounds: { grid: { cellSize: 8, cellAmount: 4, opacity: 0.5 } },
    // An accessibility violation fails the story's test, in Storybook and in CI (every axe rule, in neutral light). The
    // other themes are checked for colour contrast alone, by colour-contrast.test.tsx.
    a11y: { test: "error" },
    // The widths a mobile-first block is drawn at: a phone, a tablet (md) and a laptop. A story picks one with
    // `globals: { viewport: { value: "phone" } }`, which sizes the test's page too.
    viewport: {
      options: {
        ...MINIMAL_VIEWPORTS,
        phone: { name: "Phone (360)", styles: { width: "360px", height: "780px" }, type: "mobile" },
        tablet: { name: "Tablet (768)", styles: { width: "768px", height: "1024px" }, type: "tablet" },
        laptop: { name: "Laptop (1280)", styles: { width: "1280px", height: "800px" }, type: "desktop" },
      },
    },
  },
};
export default preview;
