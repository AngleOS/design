// The marketing stories are the copy consumers start from, so their rendered text passes the no-slop copy lint
// (.github/scripts/slop-lint.py, the hub's bin/slop-lint), as a consumer's published pages do.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { composeStories, type composeStory } from "@storybook/react-vite";
import { cleanup, render } from "@testing-library/react";
import { afterAll, expect, test } from "vitest";

type StoriesFile = Parameters<typeof composeStories>[0];
type ComposedStory = ReturnType<typeof composeStory>;

const lint = path.join(import.meta.dirname, "../../../../.github/scripts/slop-lint.py");
const files = import.meta.glob<StoriesFile>("./*.stories.tsx", { eager: true });
const dir = mkdtempSync(path.join(tmpdir(), "story-copy-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("every marketing story's copy passes slop-lint", async () => {
  for (const file of Object.values(files)) {
    for (const [name, Story] of Object.entries(composeStories(file)) as [string, ComposedStory][]) {
      await Story.load();
      const { container } = render(<Story />);
      const slug = `${file.default.title}-${name}`.replaceAll(/\W+/g, "-");
      writeFileSync(path.join(dir, `${slug}.html`), `<!doctype html><body>${container.innerHTML}</body>`);
      cleanup();
    }
  }
  expect(readdirSync(dir).length, `${Object.keys(files).length} story files`).toBeGreaterThan(20);
  let report = "";
  try {
    execFileSync("python3", [lint, dir], { encoding: "utf8" });
  } catch (error) {
    report = String((error as { stdout?: string }).stdout ?? error).replaceAll(`${dir}/`, "");
  }
  expect(report).toBe("");
});
