import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import type { StorybookConfig } from "@storybook/react-vite";
import { palette } from "@angleos/brand";
import { brandStatic, lockupStatic, managerCss, title } from "./chrome.js";
import { emailKit, templateNames, templateStoriesDir, writeTemplateStories } from "./email/kit.js";
import { writeLockups } from "./lockup.js";
import { reactCompiler } from "../scripts/react-compiler.mjs";

// "Angle Design" (chrome.ts): the brand's favicon and fonts and the sidebar's lockup (lockup.ts, written here into a
// git-ignored cache) served beside Storybook, the fonts loaded into the manager, and its <title> and theme-color.
const brandDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
const lockupDir = fileURLToPath(new URL("../node_modules/.cache/angle-design/", import.meta.url));
writeLockups(lockupDir, title);
const fontFaces = readFileSync(join(brandDir, "lib/fonts.css"), "utf8").replaceAll('url("../fonts/', 'url("./angle/fonts/');

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  // Email/Templates/*: a stories file for each of @angleos/email's templates, written before Storybook indexes them
  // (email/kit.ts), so a template added to `templates` shows up with no story to write.
  stories: async () => {
    writeTemplateStories(templateStoriesDir, await templateNames());
    return ["./Welcome.mdx", "./*.stories.tsx", "./email/**/*.stories.tsx", "../src/**/*.stories.tsx"];
  },
  // The sidebar: Welcome, then Foundations, Components, the blocks (Marketing, Docs) and the email kit.
  storySorts: [{ order: ["Welcome", "Foundations", "Components", "Marketing", "Docs", "Email", ["Components", "Templates"], "*"] }],
  addons: [
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
    "@storybook/addon-vitest",
    "@storybook-community/storybook-dark-mode",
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
<style>${fontFaces}${managerCss}</style>`,
  // The toolbar's measure and outline tools (on by default; stated so they stay on), and none of Storybook's own
  // onboarding checklist or what's-new toasts in the chrome.
  features: { measure: true, outline: true, sidebarOnboardingChecklist: false, menuOnboardingChecklist: false },
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  // The client modules through the React Compiler, as `npm run build` ships them (scripts/react-compiler.mjs), so the
  // stories and their play tests run the compiled components. emailKit() serves the templates as @angleos/email
  // renders them (email/kit.ts).
  viteFinal: (vite) => ({ ...vite, plugins: [reactCompiler(), ...(vite.plugins ?? []), tailwindcss(), emailKit()] }),
};
export default config;
