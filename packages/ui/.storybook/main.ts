import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import type { StorybookConfig } from "@storybook/react-vite";
import { palette, type } from "@angleos/brand";
import { fonts as brandFonts, preloadHtml } from "@angleos/brand/fonts";
import { brandStatic, lockupStatic, managerCss, title } from "./chrome.js";
import { emailKit, templateNames, templateStoriesDir, writeTemplateStories } from "./email/kit.js";
import { lockupParts, writeLockups } from "./lockup.js";
import { reactCompiler } from "../scripts/react-compiler.mjs";

// "Angle Design" (chrome.ts): the brand's favicon and fonts and the sidebar's lockup (lockup.ts, written here into a
// git-ignored cache) served beside Storybook, the fonts loaded into the manager, and its <title> and theme-color.
const brandDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const printDir = fileURLToPath(new URL("../../print/", import.meta.url));
const lockupDir = fileURLToPath(new URL("../node_modules/.cache/angle-design/", import.meta.url));
writeLockups(lockupDir, title);
const lockup = lockupParts("dark");
const lockupSize = { width: Math.round(lockup.width * 2), height: Math.round(lockup.height * 2) };
const fontFaces = readFileSync(join(brandDir, "lib/fonts.css"), "utf8").replaceAll('url("../fonts/', 'url("./angle/fonts/');
const criticalSansFaces = brandFonts
  .filter((f) => f.family === type.sans.family && f.subset === "latin" && (f.weight === 400 || f.weight === 600))
  .map((f) => f.name);
const fontPreloads = preloadHtml({ critical: criticalSansFaces, base: "./angle/fonts/" });
// @storybook/addon-vitest drives headless story tests (when `VITEST` is set) and dev UI; it cannot run in the static
// build, so drop it there.
const isStaticBuild = process.argv.includes("build") && !process.env.VITEST;

function defaultBuildJson() {
  return {
    name: "angle-default-build-json",
    generateBundle(this: { emitFile: (file: { type: "asset"; fileName: string; source: string }) => void }) {
      this.emitFile({ type: "asset", fileName: "build.json", source: "{}\n" });
    },
  };
}

function withPrintAlias(vite: Record<string, any>) {
  const prevAlias = vite.resolve?.alias;
  const alias = Array.isArray(prevAlias)
    ? [...prevAlias, { find: "@angleos/print", replacement: join(printDir, "src/index.mjs") }]
    : { ...prevAlias, "@angleos/print": join(printDir, "src/index.mjs") };
  return { ...vite, resolve: { ...vite.resolve, alias } };
}

function productionBuildConfig(vite: Record<string, any>, isProd: boolean) {
  if (!isProd) return vite;
  const prevOutput =
    vite.build?.rolldownOptions?.output && !Array.isArray(vite.build.rolldownOptions.output)
      ? vite.build.rolldownOptions.output
      : {};
  const prevSplitting =
    prevOutput.codeSplitting && typeof prevOutput.codeSplitting === "object" ? prevOutput.codeSplitting : {};
  return {
    ...vite,
    build: {
      ...vite.build,
      sourcemap: true,
      rolldownOptions: {
        ...vite.build?.rolldownOptions,
        output: {
          ...prevOutput,
          codeSplitting: {
            ...prevSplitting,
            groups: [
              ...(prevSplitting.groups ?? []),
              { name: "vendor-react", test: /node_modules\/(?:react|react-dom|scheduler)\// },
              { name: "vendor-radix", test: /node_modules\/(?:radix-ui|@radix-ui)\// },
            ],
          },
        },
      },
    },
  };
}

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  // Email/Templates/*: a stories file for each of @angleos/email's templates, written before Storybook indexes them
  // (email/kit.ts), so a template added to `templates` shows up with no story to write.
  stories: async () => {
    writeTemplateStories(templateStoriesDir, await templateNames());
    return ["./Welcome.mdx", "./*.stories.tsx", "./email/**/*.stories.tsx", "./print/**/*.stories.tsx", "../src/**/*.stories.tsx"];
  },
  // The sidebar: Welcome, then Foundations, Components, the blocks (Marketing, Docs), the email kit and Print & Merch.
  storySorts: [{ order: ["Welcome", "Foundations", "Components", "Marketing", "Docs", "Email", ["Components", "Templates"], "Print & Merch", "*"] }],
  addons: [
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
    "@storybook-community/storybook-dark-mode",
    ...(isStaticBuild ? [] : ["@storybook/addon-vitest"]),
  ],
  // The cross-document example (Foundations/Page transitions) is a static multi-page site, served beside Storybook with
  // the ui stylesheets its pages link.
  staticDirs: [
    ...brandStatic.map(({ from, to }) => ({ from: join(brandDir, from), to })),
    { from: lockupDir, to: lockupStatic },
    { from: "../examples/cross-document", to: "/examples/cross-document" },
    { from: "../themes", to: "/ui/themes" },
    { from: "../transitions", to: "/ui/transitions" },
  ],
  managerHead: (head) => `${head ?? ""}
<title>${title}</title>
<meta name="theme-color" content="${palette.night.hex}">
${fontPreloads}
<script>window.__ANGLE_LOCKUP_SIZE__=${JSON.stringify(lockupSize)};</script>
<style>${fontFaces}${managerCss}</style>`,
  // The toolbar's measure and outline tools (on by default; stated so they stay on), and none of Storybook's own
  // onboarding checklist or what's-new toasts.
  features: {
    measure: true,
    outline: true,
    sidebarOnboardingChecklist: false,
    menuOnboardingChecklist: false,
  },
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  // The client modules through the React Compiler, as `npm run build` ships them (scripts/react-compiler.mjs), so the
  // stories and their play tests run the compiled components. emailKit() serves the templates as @angleos/email
  // renders them (email/kit.ts). Static builds publish source maps (valid-source-maps), split heavy vendor chunks, and
  // include an empty build.json placeholder (deploy.yml overwrites it with the real SHA/timestamp on release).
  viteFinal: (vite, { configType }) => ({ ...withPrintAlias(productionBuildConfig(vite, configType === "PRODUCTION")), plugins: [reactCompiler(), ...(vite.plugins ?? []), tailwindcss(), ...(configType === "PRODUCTION" ? [defaultBuildJson()] : []), emailKit()] }),
};
export default config;
