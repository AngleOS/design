// Unit tests (jsdom) and the React Native build on react-native-web (`native`), then every story in headless Chromium:
// in the neutral light theme with its play function and every axe rule (`storybook`), and in each other theme, scheme
// and Angle colourway with only axe's colour rules and no play function (`themes`, .storybook/colour-contrast.test.tsx,
// all eleven in one page): behaviour doesn't change with the theme, its colours do. CI runs `themes` as its own job
// (ci.yml, `ui-themes`). On a CI runner (1.5-2.5 CPUs) the jsdom projects took ~5.5 min in the default forks pool, which
// starts jsdom afresh for each of their 200 files; a vm pool keeps the worker and gives each file a fresh context, about
// a third of the time. Top-level maxWorkers defaults to 1 to keep memory bounded in CI and honours VITEST_MAX_WORKERS
// (exported by agentd on shared VMs) for the jsdom projects; the browser projects run in their own sequence groups
// capped at 1 Chromium worker/page at a time, with 60 s test/hook timeouts, 120 s browser connect/iframe timeouts, and
// explicit optimizeDeps.include so cold Vite starts do not race module fetches.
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

const BROWSER_TEST_TIMEOUT_MS = 60_000;
const BROWSER_HOOK_TIMEOUT_MS = 60_000;
const BROWSER_CONNECT_TIMEOUT_MS = 120_000;
const BROWSER_MAX_WORKERS = 1;

function parsePositiveInt(raw: string | undefined): number | undefined {
  const trimmed = raw?.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return undefined;
  const n = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

const envMaxWorkers = parsePositiveInt(process.env.VITEST_MAX_WORKERS);
const jsdomMaxWorkers = envMaxWorkers ?? 1;
const browserMaxWorkers = Math.min(BROWSER_MAX_WORKERS, envMaxWorkers ?? BROWSER_MAX_WORKERS);

// Vitest 5 applies VITEST_MAX_WORKERS as an unconditional override after fileParallelism and per-project
// maxWorkers, so a host cap like VITEST_MAX_WORKERS=2 would otherwise inflate browser projects to 2 concurrent
// Chromium instances/pages. Clamp browser projects in configureVitest so at most `limit` browser worker runs at once.
function capBrowserWorkers(limit: number) {
  return {
    name: "ui-cap-browser-workers",
    configureVitest({ project }: { project: { config: { maxWorkers: number } } }) {
      if (project.config.maxWorkers > limit) {
        project.config.maxWorkers = limit;
      }
    },
  };
}

// Heavy Storybook and UI dependencies pre-bundled upfront so a cold Vite optimizer on a loaded agent VM does not
// trigger mid-run re-optimizations (504 Outdated Optimize Dep / "Failed to fetch dynamically imported module").
const sharedOptimizeDeps = [
  "react",
  "react-dom",
  "react-dom/client",
  "react/jsx-dev-runtime",
  "axe-core",
  "class-variance-authority",
  "clsx",
  "cmdk",
  "lucide-react",
  "opentype.js",
  "radix-ui",
  "shiki/core",
  "shiki/engine/javascript",
  "streamdown",
  "tailwind-merge",
  "@shadcn/react/message-scroller",
  "@storybook-community/storybook-dark-mode",
  "storybook/test",
  "storybook/theming",
  "storybook/viewport",
];

const storybookOptimizeDeps = [
  ...sharedOptimizeDeps,
  "@storybook/addon-docs/blocks",
  "react-email",
  "storybook/internal/channels",
  "storybook/internal/client-logger",
  "storybook/internal/docs-tools",
  "storybook/internal/docs-tools/snippets",
  "storybook/internal/preview-api",
  "storybook/internal/preview-errors",
  "storybook/preview-api",
];

const themesOptimizeDeps = [
  ...sharedOptimizeDeps,
  "@storybook/react-vite",
  "@testing-library/react",
];

const browser = {
  enabled: true,
  headless: true,
  provider: playwright(),
  connectTimeout: BROWSER_CONNECT_TIMEOUT_MS,
};
// The colour pass waits two frames a story and theme (colour-contrast.test.tsx); at Chromium's 60 Hz that was half its
// time. Unthrottled, a frame comes as soon as the last is drawn: the same two frames, sooner.
const unthrottledPlaywright = playwright({
  launchOptions: { args: ["--disable-frame-rate-limit", "--disable-gpu-vsync"] },
});
const browserTestDefaults = {
  maxWorkers: browserMaxWorkers,
  fileParallelism: false,
  testTimeout: BROWSER_TEST_TIMEOUT_MS,
  hookTimeout: BROWSER_HOOK_TIMEOUT_MS,
  env: { VITEST_BROWSER_IFRAME_TIMEOUT: String(BROWSER_CONNECT_TIMEOUT_MS) },
};

const unit = (name: string) => ({
  name,
  environment: "jsdom" as const,
  pool: "vmForks" as const,
  include: ["src/**/*.test.{ts,tsx}"],
  exclude: ["src/native/**"],
  setupFiles: ["./src/test-setup.ts"],
  // A busy CI or agent host takes seconds over a first Radix render or a lazily loaded grammar.
  testTimeout: 15_000,
});

export default defineConfig({
  test: {
    maxWorkers: jsdomMaxWorkers,
    fileParallelism: jsdomMaxWorkers > 1,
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
          pool: "vmForks",
          include: ["src/native/**/*.test.tsx"],
          setupFiles: ["./src/test-setup.ts"],
          server: { deps: { inline: [/react-native-safe-area-context/] } },
          testTimeout: 15_000,
        },
      },
      {
        plugins: [storybookTest({ configDir }), capBrowserWorkers(browserMaxWorkers)],
        optimizeDeps: { include: storybookOptimizeDeps },
        test: {
          ...browserTestDefaults,
          name: "storybook",
          sequence: { groupOrder: 1 },
          browser: {
            ...browser,
            instances: [
              {
                browser: "chromium",
                name: "neutral light",
                provide: { "storybook/test-initial-globals": { theme: "neutral", scheme: "light", colourway: "default" } },
              },
            ],
          },
        },
      },
      {
        plugins: [reactCompiler(), react(), tailwindcss(), capBrowserWorkers(browserMaxWorkers)],
        optimizeDeps: { include: themesOptimizeDeps },
        test: {
          ...browserTestDefaults,
          name: "themes",
          include: [".storybook/colour-contrast.test.tsx"],
          sequence: { groupOrder: 2 },
          browser: { ...browser, provider: unthrottledPlaywright, instances: [{ browser: "chromium" }] },
        },
      },
    ],
  },
});
