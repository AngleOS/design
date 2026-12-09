// The layout codemod (design#77): golden before/after files in tests/fixtures/codemod, written by hand in the shapes
// apps write (no app's own code), plus the snapping, the report and `angleos-ui codemod layout`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { formatCodemodReport, planLayout, runLayoutCodemod, spaceForTailwind, transformLayout } from "@angleos/ui/codemod";

const fixtures = fileURLToPath(new URL("fixtures/codemod/", import.meta.url));
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const read = (name) => readFileSync(join(fixtures, name), "utf8");

for (const name of ["boxes", "imports", "left-alone"]) {
  test(`codemod layout turns ${name}.input.tsx into ${name}.output.tsx, and leaves the output as it is`, () => {
    const result = transformLayout(read(`${name}.input.tsx`), `${name}.tsx`);
    assert.equal(result.output, read(`${name}.output.tsx`));
    assert.equal(transformLayout(result.output, `${name}.tsx`).changed, false);
  });
}

test("the issue's examples map as written", () => {
  const props = (classes) => {
    const plan = planLayout(classes.split(" "));
    return plan?.kind === "convert" ? `${plan.component} ${plan.props.join(" ")}` : plan?.reason;
  };
  assert.equal(props("flex flex-col gap-4"), 'VStack gap="md"');
  assert.equal(props("flex items-center gap-2"), 'HStack gap="xs" align="center"');
  assert.equal(props("grid gap-6"), 'VStack gap="lg"');
  assert.equal(props("grid grid-cols-1 md:grid-cols-3 gap-6"), 'Grid columns={{ base: 1, md: 3 }} gap="lg"');
  assert.equal(props("flex gap-2"), 'HStack gap="xs" align="stretch"');
  assert.equal(planLayout(["rounded-lg", "p-4"]), undefined);
});

test("spacing steps map 1→2xs … 16→3xl, and off-scale values snap to the nearest, ties upward", () => {
  const steps = { 0: "none", 1: "2xs", 2: "xs", 3: "sm", 4: "md", 6: "lg", 8: "xl", 12: "2xl", 16: "3xl" };
  for (const [n, s] of Object.entries(steps)) assert.deepEqual(spaceForTailwind(n), { space: s, snapped: false, px: n * 4 });
  assert.deepEqual(spaceForTailwind("5"), { space: "lg", snapped: true, px: 20 });
  assert.deepEqual(spaceForTailwind("0.5"), { space: "2xs", snapped: true, px: 2 });
  assert.equal(spaceForTailwind("px").space, "2xs");
  assert.equal(spaceForTailwind("7").space, "xl");
  assert.equal(spaceForTailwind("20").space, "3xl");
  assert.deepEqual(spaceForTailwind("[16px]"), { space: "md", snapped: false, px: 16 });
  assert.deepEqual(spaceForTailwind("[10px]"), { space: "sm", snapped: true, px: 10 });
  assert.equal(spaceForTailwind("[1.5rem]").space, "lg");
  assert.equal(spaceForTailwind("[var(--gap)]"), undefined);
});

test("each snap and each box left alone is reported with its line", () => {
  const boxes = transformLayout(read("boxes.input.tsx"), "boxes.tsx");
  assert.deepEqual(boxes.snaps, [{ line: 29, token: "gap-5", to: "lg", fromPx: 20, toPx: 24 }]);
  assert.equal(boxes.conversions.length, 10);
  assert.deepEqual(boxes.skipped, []);

  const alone = transformLayout(read("left-alone.input.tsx"), "left-alone.tsx");
  assert.deepEqual(
    alone.skipped.map((s) => `${s.line} ${s.reason}`),
    [
      "10 className is an expression",
      "11 no prop for gap-x or gap-y (gap-x-4)",
      "12 no inline layout component (inline-flex)",
      "13 display changes at a breakpoint (md:flex)",
      "14 no matching prop (md:items-center)",
      "15 no matching prop (grid-flow-col)",
      "16 justify-* on a grid, where Grid's justify sets justify-items (justify-between)",
      "17 a value with no step on the scale (gap-[var(--shelf-gap)])",
      '18 a variant or "!" on a layout class (hover:gap-4)',
      "19 no matching prop (flex-row-reverse)",
      "20 the name is taken in this file (HStack)",
      "23 a class only a grid reads (place-items-center)",
    ],
  );

  const imports = transformLayout(read("imports.input.tsx"), "imports.tsx");
  assert.deepEqual(imports.imports.map((i) => i.from), ["@/components/shell/card", "@/components/shell/badge", "@/components/shell/text"]);
  assert.deepEqual(imports.skipped.map((s) => s.line), [6, 8]);
});

test("a new @angleos/ui import goes after a file's directives when it has no imports", () => {
  const out = transformLayout('"use client";\n\nexport const A = () => <div className="flex flex-col gap-2" />;\n', "a.tsx");
  assert.equal(out.output, '"use client";\n\nimport { VStack } from "@angleos/ui";\n\nexport const A = () => <VStack gap="xs" />;\n');
  const bare = transformLayout('export const A = () => <nav className="flex gap-4">x</nav>;\n', "a.tsx");
  assert.equal(bare.output, 'import { HStack } from "@angleos/ui";\n\nexport const A = () => <HStack as="nav" gap="md" align="stretch">x</HStack>;\n');
});

test("the report counts boxes, imports, snaps and what was left alone", () => {
  const results = ["boxes", "imports", "left-alone"].map((name) => transformLayout(read(`${name}.input.tsx`), `${name}.tsx`));
  const md = formatCodemodReport(results, { dryRun: true });
  assert.match(md, /^## Layout codemod \(dry run\)\n\n3 files read, 2 files would change\./);
  assert.match(md, /\| Boxes to `VStack` \| 3 \|/);
  assert.match(md, /\| Boxes to `HStack` \| 4 \|/);
  assert.match(md, /\| Boxes to `Grid` \| 2 \|/);
  assert.match(md, /\| Shell imports moved to `@angleos\/ui` \| 3 \|/);
  assert.match(md, /\| Values snapped to the scale \| 1 \|/);
  assert.match(md, /\| Left alone \| 14 \|/);
  assert.match(md, /\| `boxes\.tsx:29` \| `gap-5` \| `lg` \| 20 px → 24 px \|/);
  assert.match(md, /\| no matching prop \| 3 \|/);
  assert.match(md, /\| `left-alone\.tsx:10` \| className is an expression \| `<div className=\{cn\("flex gap-2", compact && "gap-1"\)\} \/>` \|/);
});

test("angleos-ui codemod layout writes files unless --dry-run, skipping tests and stories", () => {
  const dir = mkdtempSync(join(tmpdir(), "angleos-codemod-"));
  try {
    cpSync(join(fixtures, "boxes.input.tsx"), join(dir, "boxes.tsx"));
    cpSync(join(fixtures, "boxes.input.tsx"), join(dir, "boxes.test.tsx"));
    const dry = spawnSync(process.execPath, [cli, "codemod", "layout", "--dry-run", dir], { encoding: "utf8" });
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /1 file read, 1 file would change/);
    assert.equal(readFileSync(join(dir, "boxes.tsx"), "utf8"), read("boxes.input.tsx"));

    const run = spawnSync(process.execPath, [cli, "codemod", "layout", dir], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^## Layout codemod\n\n1 file read, 1 file changed/);
    assert.equal(readFileSync(join(dir, "boxes.tsx"), "utf8"), read("boxes.output.tsx"));
    assert.equal(readFileSync(join(dir, "boxes.test.tsx"), "utf8"), read("boxes.input.tsx"));
    assert.deepEqual(runLayoutCodemod([dir]).map((r) => r.changed), [false]);

    const none = spawnSync(process.execPath, [cli, "codemod", "layout"], { encoding: "utf8" });
    assert.equal(none.status, 2);
    assert.match(none.stderr, /Give the files or directories/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
