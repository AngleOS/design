// Unit tests (jsdom) and stories as browser tests (headless Chromium under every theme, light and dark, plus Angle's
// colourways — play functions and axe a11y checks including contrast). maxWorkers: 1 keeps memory bounded in CI.
import path from "node:path";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

const baseThemes = ["neutral", "angle", "demo"] as const;
const schemes = ["light", "dark"] as const;
const extraColourways = [
  { name: "angle jet", colourway: "jet", scheme: "dark" },
  { name: "angle castleton", colourway: "castleton", scheme: "dark" },
  { name: "angle pear", colourway: "pear", scheme: "light" },
  { name: "angle silver", colourway: "silver", scheme: "light" },
] as const;

export default defineConfig({
  test: {
    maxWorkers: 1,
    fileParallelism: false,
    projects: [
      {
        plugins: [react()],
        test: {
          name: "unit",
          environment: "jsdom",
          include: ["src/**/*.test.{ts,tsx}"],
          setupFiles: ["./src/test-setup.ts"],
          // A busy CI or agent host takes seconds over a first Radix render or a lazily loaded grammar.
          testTimeout: 15_000,
        },
      },
      {
        plugins: [storybookTest({ configDir: path.join(import.meta.dirname, ".storybook") })],
        test: {
          name: "storybook",
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [
              ...baseThemes.flatMap((theme) =>
                schemes.map((scheme) => ({
                  browser: "chromium" as const,
                  name: `${theme} ${scheme}`,
                  provide: { "storybook/test-initial-globals": { theme, scheme, colourway: "default" } },
                })),
              ),
              ...extraColourways.map(({ name, colourway, scheme }) => ({
                browser: "chromium" as const,
                name,
                provide: { "storybook/test-initial-globals": { theme: "angle", scheme, colourway } },
              })),
            ],
          },
        },
      },
    ],
  },
});
