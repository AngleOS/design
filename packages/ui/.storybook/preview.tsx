// Every story under any theme and in light or dark, from the toolbar: Angle's (from @angleos/brand, including its
// colourways: paper, night, jet, castleton, pear, silver), the library's neutral default, and Saltmarsh, a fictional
// client brand. A theme is one stylesheet of tokens (README.md, "Theming"), swapped in whole.
import type { Decorator, Preview } from "@storybook/react-vite";
import "@angleos/brand/fonts.css";
import angle from "@angleos/brand/theme.css?inline";
import neutral from "../themes/neutral.css?inline";
import demo from "./demo-theme.css?inline";
import { StoryThemeProvider, type StoryScheme, type StoryThemeName } from "./brand-slots.js";
import "./storybook.css";

const themes: Record<string, string> = { neutral, angle, demo };
const colourways = ["night", "jet", "castleton", "pear", "silver", "paper"] as const;
const darkColourways = new Set<string>(["night", "jet", "castleton"]);

const withTheme: Decorator = (Story, { globals }) => {
  const themeName: StoryThemeName = globals.theme in themes ? globals.theme : "neutral";
  const colourway = typeof globals.colourway === "string" ? globals.colourway : "default";
  const isAngleColourway = themeName === "angle" && colourway !== "default";
  const effectiveScheme: StoryScheme = isAngleColourway
    ? darkColourways.has(colourway)
      ? "dark"
      : "light"
    : globals.scheme === "dark"
      ? "dark"
      : "light";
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
        ],
        dynamicTitle: true,
      },
    },
    scheme: {
      description: "Light or dark",
      toolbar: {
        title: "Scheme",
        icon: "mirror",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
    colourway: {
      description: "Angle colourway (when Theme is Angle)",
      toolbar: {
        title: "Colourway",
        icon: "contrast",
        items: [
          { value: "default", title: "Scheme default (Paper / Night)" },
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
  initialGlobals: { theme: "neutral", scheme: "light", colourway: "default" },
  parameters: {
    layout: "centered",
    // An accessibility violation fails the story's test, in Storybook and in CI (every axe rule, in neutral light). The
    // other themes are checked for colour contrast alone, by colour-contrast.test.tsx.
    a11y: { test: "error" },
  },
};
export default preview;
