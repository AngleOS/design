// Guardrails for packages/ui/vitest.config.ts (AngleOS/projects#1488): browser projects configure generous
// timeouts, upfront optimizeDeps.include for heavy Storybook/UI dependencies, distinct sequence.groupOrder,
// and a single-worker cap that holds even when VITEST_MAX_WORKERS > 1 is exported on a shared agent VM.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import test from "node:test";

const uiDir = path.resolve(import.meta.dirname, "..");

function inspectConfig(envPatch = {}) {
  const script = `
    import cfg from "./vitest.config.ts";
    const projects = cfg.test.projects.map((p) => {
      const capPlugin = (p.plugins ?? []).flat().find((pl) => pl && pl.name === "ui-cap-browser-workers");
      const simProject = { config: { maxWorkers: 4 } };
      if (capPlugin?.configureVitest) capPlugin.configureVitest({ project: simProject });
      return {
        name: p.test.name,
        maxWorkers: p.test.maxWorkers ?? null,
        fileParallelism: p.test.fileParallelism ?? null,
        testTimeout: p.test.testTimeout ?? null,
        hookTimeout: p.test.hookTimeout ?? null,
        connectTimeout: p.test.browser?.connectTimeout ?? null,
        iframeTimeout: p.test.env?.VITEST_BROWSER_IFRAME_TIMEOUT ?? null,
        groupOrder: p.test.sequence?.groupOrder ?? 0,
        optimizeDepsInclude: p.optimizeDeps?.include ?? [],
        clampedFrom4: capPlugin ? simProject.config.maxWorkers : null,
        pool: p.test.pool ?? null,
        environment: p.test.environment ?? null,
        instances: p.test.browser?.instances?.length ?? null,
        launchArgs: p.test.browser?.provider?.options?.launchOptions?.args ?? [],
      };
    });
    process.stdout.write(JSON.stringify({
      maxWorkers: cfg.test.maxWorkers,
      fileParallelism: cfg.test.fileParallelism,
      projects,
    }));
  `;
  const env = { ...process.env };
  delete env.VITEST_MAX_WORKERS;
  Object.assign(env, envPatch);
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", script], {
    cwd: uiDir,
    env,
    encoding: "utf8",
  });
  return JSON.parse(out);
}

test("vitest.config.ts bounds browser projects and pre-bundles heavy Storybook deps", () => {
  const unset = inspectConfig();
  assert.equal(unset.maxWorkers, 1, "top-level maxWorkers defaults to 1 without VITEST_MAX_WORKERS");
  assert.equal(unset.fileParallelism, false, "fileParallelism is false when maxWorkers is 1");

  const withEnv2 = inspectConfig({ VITEST_MAX_WORKERS: "2" });
  assert.equal(withEnv2.maxWorkers, 2, "top-level maxWorkers honours VITEST_MAX_WORKERS=2 for jsdom projects");
  assert.equal(withEnv2.fileParallelism, true, "fileParallelism enables when VITEST_MAX_WORKERS > 1");

  for (const bad of ["0", "-2", "2abc", "  "]) {
    const invalid = inspectConfig({ VITEST_MAX_WORKERS: bad });
    assert.equal(invalid.maxWorkers, 1, `invalid VITEST_MAX_WORKERS=${JSON.stringify(bad)} falls back to 1`);
    assert.equal(invalid.fileParallelism, false, `invalid VITEST_MAX_WORKERS=${JSON.stringify(bad)} keeps fileParallelism false`);
  }

  const storybook = withEnv2.projects.find((p) => p.name === "storybook");
  const themes = withEnv2.projects.find((p) => p.name === "themes");
  assert.ok(storybook, "storybook project defined");
  assert.ok(themes, "themes project defined");

  for (const proj of [storybook, themes]) {
    assert.equal(proj.maxWorkers, 1, `${proj.name} caps maxWorkers to 1`);
    assert.equal(proj.fileParallelism, false, `${proj.name} disables fileParallelism`);
    assert.equal(proj.clampedFrom4, 1, `${proj.name} configureVitest clamps VITEST_MAX_WORKERS override back to 1`);
    assert.ok(proj.testTimeout >= 60_000, `${proj.name} sets testTimeout >= 60s`);
    assert.ok(proj.hookTimeout >= 60_000, `${proj.name} sets hookTimeout >= 60s`);
    assert.ok(proj.connectTimeout >= 120_000, `${proj.name} sets browser.connectTimeout >= 120s`);
    assert.ok(Number(proj.iframeTimeout) >= 120_000, `${proj.name} sets VITEST_BROWSER_IFRAME_TIMEOUT >= 120s`);
    assert.ok(proj.groupOrder > 0, `${proj.name} uses a dedicated sequence.groupOrder > 0`);
    for (const dep of ["react", "react-dom", "axe-core", "radix-ui", "lucide-react", "shiki/core", "storybook/test"]) {
      assert.ok(proj.optimizeDepsInclude.includes(dep), `${proj.name} pre-bundles ${dep}`);
    }
  }
  assert.notEqual(storybook.groupOrder, themes.groupOrder, "storybook and themes run in separate sequence groups");
  for (const dep of ["storybook/preview-api", "storybook/internal/preview-api", "@storybook/addon-docs/blocks"]) {
    assert.ok(storybook.optimizeDepsInclude.includes(dep), `storybook pre-bundles ${dep}`);
  }
  for (const dep of ["@storybook/react-vite", "@testing-library/react"]) {
    assert.ok(themes.optimizeDepsInclude.includes(dep), `themes pre-bundles ${dep}`);
  }
});

// design#384: the jsdom projects run in a vm pool (one worker, a fresh context a file, not a fresh jsdom process), and
// the theme pass runs all eleven themes in one Chromium instance with its frames unthrottled.
test("vitest.config.ts runs jsdom in a vm pool and every theme in one Chromium", () => {
  const { projects } = inspectConfig();
  const jsdom = projects.filter((p) => p.environment === "jsdom");
  assert.deepEqual(jsdom.map((p) => p.name).sort(), ["native", "unit", "unit (uncompiled)"]);
  for (const p of jsdom) assert.equal(p.pool, "vmForks", `${p.name} runs in vmForks`);
  const themes = projects.find((p) => p.name === "themes");
  assert.equal(themes.instances, 1, "themes runs in one browser instance");
  assert.ok(themes.launchArgs.includes("--disable-frame-rate-limit"), "themes unthrottles Chromium's frames");
  assert.equal(projects.find((p) => p.name === "storybook").instances, 1, "storybook runs in neutral light alone");
});
