// Unit tests (jsdom) and the React Native build on react-native-web (`native`), then every story in headless Chromium:
// in the neutral light theme with its play function and every axe rule (`storybook`), and in each other theme, scheme
// and Angle colourway with only axe's colour rules and no play function (`themes`, .storybook/colour-contrast.test.tsx):
// behaviour doesn't change with the theme, its colours do. maxWorkers: 1 keeps memory bounded in CI.
// @storybook/addon-vitest sizes the page to 1200×900 for each story (a story's `viewport` global can change it), so a
// play plays the desktop layout. Nothing compares screenshots: a story whose layout can break (the sidebar's collapsed
// rail) measures it in its play. A failed play fails `vitest run`.
// Every project but `unit (uncompiled)` runs the client modules through the React Compiler, as `npm run build` ships
// them (scripts/react-compiler.mjs); `unit (uncompiled)` runs the unit tests on the source as written, so a test that
// passes only one way shows which (react.dev/reference/react-compiler/compiling-libraries, "Testing Strategy").
import path from "node:path";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { reactCompiler } from "./scripts/react-compiler.mjs";

const configDir = path.join(import.meta.dirname, ".storybook");
const browser = { enabled: true, headless: true, provider: playwright() };
const instance = (theme: string, scheme: string, colourway = "default") => ({
  browser: "chromium" as const,
  name: colourway === "default" ? `${theme} ${scheme}` : `${theme} ${colourway}`,
  provide: { "storybook/test-initial-globals": { theme, scheme, colourway } },
});

const unit = (name: string) => ({
  name,
  environment: "jsdom" as const,
  include: ["src/**/*.test.{ts,tsx}"],
  exclude: ["src/native/**"],
  setupFiles: ["./src/test-setup.ts"],
  // A busy CI or agent host takes seconds over a first Radix render or a lazily loaded grammar.
  testTimeout: 15_000,
});

export default defineConfig({
  test: {
    maxWorkers: 1,
    fileParallelism: false,
    projects: [
      {
        plugins: [reactCompiler(), react()],
        test: unit("unit"),
      },
      {
        plugins: [react()],
        test: unit("unit (uncompiled)"),
      },
      {
        // The React Native build (src/native) on react-native-web, which renders View and Text to the DOM with their
        // styles inline, so a test reads the style a component gave them. `.web.js` first, as Metro's web build does.
        plugins: [react()],
        resolve: {
          alias: { "react-native": "react-native-web" },
          mainFields: ["module", "main"],
          extensions: [".web.js", ".web.ts", ".web.tsx", ".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json"],
        },
        test: {
          name: "native",
          environment: "jsdom",
          include: ["src/native/**/*.test.tsx"],
          setupFiles: ["./src/test-setup.ts"],
          server: { deps: { inline: [/react-native-safe-area-context/] } },
          testTimeout: 15_000,
        },
      },
      {
        plugins: [storybookTest({ configDir })],
        test: { name: "storybook", browser: { ...browser, instances: [instance("neutral", "light")] } },
      },
      {
        plugins: [reactCompiler(), react(), tailwindcss()],
        test: {
          name: "themes",
          include: [".storybook/colour-contrast.test.tsx"],
          browser: {
            ...browser,
            instances: [
              instance("neutral", "dark"),
              instance("angle", "light"),
              instance("angle", "dark"),
              instance("demo", "light"),
              instance("demo", "dark"),
              instance("angle-games", "light"),
              instance("angle-games", "dark"),
              instance("angle", "dark", "jet"),
              instance("angle", "dark", "castleton"),
              instance("angle", "light", "pear"),
              instance("angle", "light", "silver"),
            ],
          },
        },
      },
    ],
  },
});
