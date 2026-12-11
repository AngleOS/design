// The email kit as sent, for Storybook (Email/*): @angleos/email's every template, code (renderEmail()) and saved block
// template (renderBlocks()), rendered in Node by the package itself with its sample props and Angle's theme, checked by
// its own checkEmail(), and served to the stories as `virtual:email-kit` (email-kit.d.ts). The package is loaded from
// its source through Vite (runnerImport), with @angleos/ui/email from this package's source too: neither needs building
// first, and an edit to either shows on save.
// Template stories are generated, one file per entry of `templates` and `blockTemplates` (writeTemplateStories), so a
// new template shows up with no story to write.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { type Plugin, runnerImport, type ViteDevServer } from "vite";
import type { EmailKit } from "virtual:email-kit";

const uiDir = fileURLToPath(new URL("../../", import.meta.url));
const emailDir = join(uiDir, "../email/");
/** What a change to re-renders the emails. */
const sources = [join(emailDir, "src"), join(emailDir, "templates"), join(uiDir, "src/email"), join(uiDir, "src/recipes")].map(
  (dir) => dir + sep,
);

/** The slice of @angleos/email the kit uses. Typed here, as packages/ui type-checks before @angleos/email is built. */
interface EmailPackage {
  templates: Record<string, { name: string; sample: unknown }>;
  renderEmail(template: unknown, props: unknown): Promise<{ subject: string; preheader: string; html: string; text: string }>;
  blockTemplates: Record<string, { sample?: unknown }>;
  renderBlocks(doc: unknown, data: unknown): Promise<{ subject: string; preheader: string; html: string; text: string }>;
  angleTheme: { name: string; tokens: EmailKit["theme"]["tokens"]; logo: EmailKit["theme"]["logo"]; url?: string };
}
interface ChecksModule {
  checkEmail(html: string): EmailKit["templates"][number]["checks"];
  maxBytes: number;
  allowed: Record<string, string>;
}

async function load<T>(file: string): Promise<T> {
  const { module } = await runnerImport<T>(join(emailDir, file), {
    configFile: false,
    root: uiDir,
    logLevel: "warn",
    resolve: { alias: { "@angleos/ui/email": join(uiDir, "src/email/index.ts") } },
  });
  return module;
}

/** Every template's name: `templates`', then `blockTemplates'`. */
export async function templateNames(): Promise<string[]> {
  const pkg = await load<EmailPackage>("src/index.ts");
  return [...Object.keys(pkg.templates), ...Object.keys(pkg.blockTemplates)];
}

/** Every template as renderEmail() or renderBlocks() sends it, with its checks, and the theme the components render in. */
export async function renderKit(): Promise<EmailKit> {
  const [pkg, checks] = await Promise.all([load<EmailPackage>("src/index.ts"), load<ChecksModule>("src/checks.ts")]);
  const rendered = [
    ...Object.entries(pkg.templates).map(([name, template]) => [name, "code", pkg.renderEmail(template, template.sample)] as const),
    ...Object.entries(pkg.blockTemplates).map(([name, doc]) => [name, "blocks", pkg.renderBlocks(doc, doc.sample)] as const),
  ];
  const templates = await Promise.all(
    rendered.map(async ([name, kind, render]) => {
      const email = await render;
      return { name, kind, ...email, checks: checks.checkEmail(email.html) };
    }),
  );
  const { name, tokens, logo, url } = pkg.angleTheme;
  return { theme: { name, tokens, logo, url }, templates, maxBytes: checks.maxBytes, allowed: checks.allowed };
}

/** "sign-in" → "Sign in". */
export function templateTitle(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** One stories file per template, in `dir` (git-ignored), each a few lines over template-stories.tsx. A template no
 * longer in `templates` loses its file. The title and tags are written out: Storybook's indexer reads them without
 * running the file. */
export function writeTemplateStories(dir: string, names: string[]): void {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const shared = relative(dir, fileURLToPath(new URL("./template-stories.js", import.meta.url))).split(sep).join("/");
  for (const name of names) {
    writeFileSync(
      join(dir, `${name}.stories.tsx`),
      `// Generated from @angleos/email's templates by .storybook/email/kit.ts on every Storybook start: don't edit.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { stories, templateMeta } from "${shared.startsWith(".") ? shared : `./${shared}`}";

const meta = {
  ...templateMeta(${JSON.stringify(name)}),
  title: ${JSON.stringify(`Email/Templates/${templateTitle(name)}`)},
  tags: ["autodocs"],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = stories.Light;
export const Dark: Story = stories.Dark;
export const Mobile: Story = stories.Mobile;
export const PlainText: Story = stories.PlainText;
`,
    );
  }
}

const id = "virtual:email-kit";
const resolved = `\0${id}`;

/** Serves `virtual:email-kit`; in `storybook dev`, renders it again when a template or an email component changes.
 * The first render runs in `buildStart`, before any module is transformed: rendered from `load`, mid-build, the kit's
 * module requests wait behind the build's own transforms (the React Compiler's Babel pass runs on the same thread),
 * and on a loaded host one waited past Vite's 60 s limit and failed the deploy (design#204). */
export function emailKit(): Plugin {
  let first: Promise<string> | undefined;
  const render = async () => `export const emailKit = ${JSON.stringify(await renderKit())};`;
  return {
    name: "email-kit",
    async buildStart() {
      first = render();
      // A failure surfaces in `load`, so a run that never imports the kit isn't failed by it.
      await first.catch(() => {});
    },
    resolveId: (source) => (source === id ? resolved : undefined),
    async load(source) {
      if (source !== resolved) return;
      const code = first ?? render();
      first = undefined;
      return code;
    },
    configureServer(server: ViteDevServer) {
      server.watcher.add([join(emailDir, "src"), join(emailDir, "templates")]);
      server.watcher.on("change", (file) => {
        if (!sources.some((dir) => file.startsWith(dir))) return;
        const mod = server.moduleGraph.getModuleById(resolved);
        if (!mod) return;
        server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: "full-reload" });
      });
    },
  };
}

/** Where writeTemplateStories writes, and main.ts's stories glob reads. */
export const templateStoriesDir = join(dirname(fileURLToPath(import.meta.url)), "templates");
