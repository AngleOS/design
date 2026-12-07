// The stories as tests (npm test): each story renders in headless Chromium under every theme, light and dark, its
// play function runs, and the a11y addon checks it (contrast included, so a theme's colours are tested too).
// One project with six browser instances shares a single Vite server and module graph, and maxWorkers: 1 runs one
// Chromium at a time to keep memory bounded in CI (the `ui` job runs on the full `ci` runner pool, not `ci-light`).
import path from "node:path";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

const themes = ["neutral", "angle", "demo"];
const schemes = ["light", "dark"];

export default defineConfig({
  plugins: [storybookTest({ configDir: path.join(import.meta.dirname, ".storybook") })],
  test: {
    maxWorkers: 1,
    fileParallelism: false,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: themes.flatMap((theme) =>
        schemes.map((scheme) => ({
          browser: "chromium" as const,
          name: `${theme} ${scheme}`,
          provide: { "storybook/test-initial-globals": { theme, scheme } },
        })),
      ),
    },
  },
});
