// Every story under any theme and in light or dark, from the toolbar: Angle's (from @angleos/brand, as an Angle app
// imports it), the library's neutral default, and Saltmarsh, a fictional client brand. A theme is one stylesheet of
// tokens (README.md, "Theming"), swapped in whole.
import type { Decorator, Preview } from "@storybook/react-vite";
import "@angleos/brand/fonts.css";
import angle from "@angleos/brand/theme.css?inline";
import neutral from "../themes/neutral.css?inline";
import demo from "./demo-theme.css?inline";
import "./storybook.css";

const themes: Record<string, string> = { neutral, angle, demo };
// Set by vitest.config.ts, which runs the stories under every theme and scheme.
declare const __STORYBOOK_GLOBALS__: { theme: string; scheme: string } | undefined;

const withTheme: Decorator = (Story, { globals }) => {
  const style =
    document.getElementById("theme") ?? document.head.appendChild(Object.assign(document.createElement("style"), { id: "theme" }));
  style.textContent = themes[globals.theme] ?? neutral;
  document.documentElement.classList.toggle("dark", globals.scheme === "dark");
  return <Story />;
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
  },
  initialGlobals: typeof __STORYBOOK_GLOBALS__ === "undefined" ? { theme: "neutral", scheme: "light" } : __STORYBOOK_GLOBALS__,
  parameters: {
    layout: "centered",
    // An accessibility violation fails the story's test, in Storybook and in CI.
    a11y: { test: "error" },
  },
};
export default preview;
