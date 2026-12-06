// The stories as tests (npm test): each story renders in headless Chromium under every theme, light and dark, its
// play function runs, and the a11y addon checks it (contrast included, so a theme's colours are tested too).
import path from "node:path";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

const themes = ["neutral", "angle", "demo"];
const schemes = ["light", "dark"];

export default defineConfig({
  test: {
    projects: themes.flatMap((theme) =>
      schemes.map((scheme) => ({
        extends: true,
        plugins: [storybookTest({ configDir: path.join(import.meta.dirname, ".storybook") })],
        // preview.tsx starts in this theme and scheme.
        define: { __STORYBOOK_GLOBALS__: JSON.stringify({ theme, scheme }) },
        test: {
          name: `${theme} ${scheme}`,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
          },
        },
      })),
    ),
  },
});
