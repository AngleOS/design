// Storybook's Email/* section (.storybook/email/kit.ts): every template in @angleos/email's `templates` gets a stories
// file, written before Storybook indexes them, and the kit serves each template as renderEmail() sends it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { emailKit, renderKit, templateNames, templateTitle, writeTemplateStories } from "../.storybook/email/kit.ts";

const snapshots = fileURLToPath(new URL("../../email/tests/__snapshots__/", import.meta.url));
const main = readFileSync(fileURLToPath(new URL("../.storybook/main.ts", import.meta.url)), "utf8");

test("a template's title is its key in sentence case", () => {
  assert.equal(templateTitle("sign-in"), "Sign in");
  assert.equal(templateTitle("invite"), "Invite");
  assert.equal(templateTitle("password_reset-code"), "Password reset code");
});

test("each template gets a stories file with its title and the four views; a removed one loses its file", () => {
  const dir = mkdtempSync(join(tmpdir(), "email-kit-"));
  writeFileSync(join(dir, "gone.stories.tsx"), "");
  writeTemplateStories(dir, ["sign-in", "welcome-back"]);
  assert.deepEqual(readdirSync(dir).sort(), ["sign-in.stories.tsx", "welcome-back.stories.tsx"]);
  const file = readFileSync(join(dir, "welcome-back.stories.tsx"), "utf8");
  // Storybook's indexer reads the title and tags without running the file, so both are literals.
  assert.match(file, /templateMeta\("welcome-back"\)/);
  assert.match(file, /title: "Email\/Templates\/Welcome back"/);
  assert.match(file, /tags: \["autodocs"\]/);
  for (const story of ["Light", "Dark", "Mobile", "PlainText"]) {
    assert.match(file, new RegExp(`export const ${story}: Story = stories\\.${story};`));
  }
  assert.match(file, /from "\.\.?\/.*template-stories\.js"/);
});

test("Storybook writes the template stories before it indexes them, and serves the kit", () => {
  assert.match(main, /stories: async \(\) => \{\s*writeTemplateStories\(templateStoriesDir, await templateNames\(\)\);/);
  assert.match(main, /"\.\/email\/\*\*\/\*\.stories\.tsx"/);
  assert.match(main, /viteFinal: .*emailKit\(\)\]/);
});

// Rendered from `load`, mid-build, the kit's module requests waited behind the build's transforms and timed out on a
// loaded host (design#204): `buildStart` renders it before any module is transformed, and `load` serves that render.
test("the kit renders in buildStart, and load serves that render; a later load (dev, after an edit) renders again", async () => {
  const plugin = emailKit();
  const id = plugin.resolveId("virtual:email-kit");
  assert.equal(plugin.resolveId("./other.js"), undefined);
  await plugin.buildStart();
  const start = performance.now();
  const first = await plugin.load(id);
  assert.ok(performance.now() - start < 200, `load took ${Math.round(performance.now() - start)} ms after buildStart`);
  const kit = JSON.parse(first.replace(/^export const emailKit = /, "").replace(/;$/, ""));
  assert.deepEqual(kit.templates.map((t) => t.name), await templateNames());
  assert.equal(await plugin.load(id), first);
  assert.equal(await plugin.load("/src/other.ts"), undefined);
});

// @angleos/email's blocks.test.mjs names a saved block template's snapshots block-<name>.
const snapshot = (t, ext) => join(snapshots, `${t.kind === "blocks" ? "block-" : ""}${t.name}.${ext}`);

test("the stories are every template in @angleos/email's `templates`, then its saved block templates", async () => {
  const names = await templateNames();
  assert.ok(names.includes("sign-in") && names.includes("invite") && names.includes("announcement"), names.join(", "));
  assert.equal(new Set(names).size, names.length, "no two templates share a name");
  for (const name of names) {
    assert.ok(existsSync(join(snapshots, `${name}.html`)) || existsSync(join(snapshots, `block-${name}.html`)), `${name} has a snapshot`);
  }
});

test("each template is served as renderEmail() or renderBlocks() sends it: @angleos/email's own snapshots, and its checks", async () => {
  const kit = await renderKit();
  assert.deepEqual(kit.templates.map((t) => t.name), await templateNames());
  assert.equal(kit.templates.find((t) => t.name === "announcement")?.kind, "blocks");
  for (const t of kit.templates) {
    assert.equal(t.html, readFileSync(snapshot(t, "html"), "utf8"), `${t.name}.html`);
    // render.test.mjs's snapshot of the text part heads it with the subject and preheader.
    const text = `Subject: ${t.subject}\nPreheader: ${t.preheader}\n\n${t.text}`;
    assert.equal(text, readFileSync(snapshot(t, "txt"), "utf8"), `${t.name}.txt`);
    assert.equal(t.checks.ok, true, `${t.name}: ${t.checks.problems.join("; ")}`);
    assert.equal(t.checks.bytes, Buffer.byteLength(t.html));
  }
  assert.ok(kit.theme.tokens.light.background && kit.theme.tokens.dark.background && kit.theme.logo.alt);
  assert.ok(kit.maxBytes > 0 && Object.keys(kit.allowed).length > 0);
});
