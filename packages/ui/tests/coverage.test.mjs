// UI coverage (design#89): each bucket, the exceptions file, the baseline ratchet, new elements on changed lines, and
// `angleos-ui coverage`. Sources are written by hand in the shapes angle-ai's apps take (its shell components shadowing
// @angleos/ui's, Radix imported directly, React Native, an OG image's markup), not copied from them.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  classifyElements,
  coverageJson,
  formatCoverageSummary,
  matchesGlob,
  measureAppCoverage,
  newElements,
  parseAddedLines,
  rangeAdmits,
  readExceptions,
  uiExportNames,
} from "@angleos/ui/checks";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

/** `bucket tag` for each counted element. */
const buckets = (source, file = "page.tsx") => classifyElements(source, file).map((e) => `${e.bucket} ${e.tag}`);

function tempApp(files) {
  const dir = mkdtempSync(join(tmpdir(), "angleos-coverage-"));
  write(dir, files);
  return dir;
}
function write(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), `${typeof text === "string" ? text : JSON.stringify(text)}\n`);
  }
}
const run = (args, cwd) => spawnSync(process.execPath, [cli, "coverage", ...args], { cwd, encoding: "utf8" });

test("uiExportNames reads every entry point's components and leaves types out", () => {
  const names = uiExportNames();
  for (const n of [
    "Button",
    "Page",
    "PageHeader",
    "VStack",
    "Hero",
    "Steps",
    "AIComposer",
    "ActiveTools",
    "DictateButton",
    "PastedTextChips",
    "Message",
    "Bubble",
    "Attachment",
    "MessageScroller",
    "ToolCall",
    "Reasoning",
    "StreamingMarkdown",
    "ModelPicker",
  ]) {
    assert.ok(names.has(n), n);
  }
  assert.ok(!names.has("ButtonProps"));
  assert.ok(!names.has("AIComposerProps"));
  assert.ok(!names.has("cn"));
});

test("ui: imported from @angleos/ui or a subpath, through aliases and namespace members", () => {
  const source = [
    'import { Button, Dialog as UiDialog } from "@angleos/ui";',
    'import { Hero } from "@angleos/ui/marketing";',
    'import * as Ui from "@angleos/ui";',
    "export const A = () => (",
    "  <UiDialog>",
    "    <Button />",
    "    <Hero />",
    "    <Ui.Card />",
    "  </UiDialog>",
    ");",
  ].join("\n");
  assert.deepEqual(buckets(source), ["ui UiDialog", "ui Button", "ui Hero", "ui Ui.Card"]);
});

test("raw: platform elements, motion.div and React Native's own components; what raw-element allows isn't counted", () => {
  const source = [
    'import { motion } from "motion/react";',
    "export function Page({ html, ...rest }) {",
    "  return (",
    "    <html><body>",
    '      <div className="flex">',
    "        <p>Copy</p>",
    "        <motion.div />",
    '        <svg viewBox="0 0 1 1"><path d="M0 0" /></svg>',
    "        <article dangerouslySetInnerHTML={{ __html: html }} />",
    '        <div className="prose"><p>Rendered</p></div>',
    "        <li {...rest} />",
    "      </div>",
    "    </body></html>",
    "  );",
    "}",
  ].join("\n");
  assert.deepEqual(buckets(source), ["raw div", "raw p", "raw motion.div"]);

  const native = [
    'import { StatusBar, Text, View } from "react-native";',
    'import { Button } from "@angleos/ui";',
    "export default function Screen() {",
    "  return <View><StatusBar /><Text>Hi</Text><Button /></View>;",
    "}",
  ].join("\n");
  assert.deepEqual(buckets(native, "app/index.tsx"), ["raw View", "raw Text", "ui Button"]);
});

test("shadow: the app's own component named like an @angleos/ui one, imported or declared in the file", () => {
  const source = [
    'import { Page } from "@/components/shell/page";',
    'import { PageHeader as Header } from "../shell/page-header";',
    'import { ActiveTools } from "./active-tools";',
    'import ChatList from "@/components/chat/list";',
    "function Card({ children }) { return children; }",
    "export const A = () => (",
    "  <Page>",
    "    <Header />",
    "    <ActiveTools />",
    "    <Card />",
    "    <ChatList />",
    "  </Page>",
    ");",
  ].join("\n");
  assert.deepEqual(buckets(source), ["shadow Page", "shadow Header", "shadow ActiveTools", "shadow Card"]);
});

test("bypass: a primitive from radix-ui, @radix-ui/*, cmdk, sonner or vaul", () => {
  const source = [
    'import { Dialog as DialogPrimitive } from "radix-ui";',
    'import * as Popover from "@radix-ui/react-popover";',
    'import { Command } from "cmdk";',
    'import { Toaster } from "sonner";',
    "export const A = () => (",
    "  <DialogPrimitive.Root><Popover.Content /><Command /><Toaster /></DialogPrimitive.Root>",
    ");",
  ].join("\n");
  assert.deepEqual(buckets(source), ["bypass DialogPrimitive.Root", "bypass Popover.Content", "bypass Command", "bypass Toaster"]);
});

test("neutral: icons, framework glue, the app's other components and third-party components aren't counted", () => {
  const source = [
    'import { Fragment, Suspense } from "react";',
    'import Link from "next/link";',
    'import { Plus } from "lucide-react";',
    'import { Mark } from "@angleos/brand";',
    'import { Terminal } from "@xterm/react";',
    'import { ChatList } from "@/components/chat/list";',
    "export const A = ({ icon: Icon }) => (",
    "  <Suspense><Fragment><Link href='/' /><Plus /><Mark /><Terminal /><ChatList /><Icon /></Fragment></Suspense>",
    ");",
  ].join("\n");
  assert.deepEqual(buckets(source), []);
});

test(".astro files resolve tags through their frontmatter imports", () => {
  const source = [
    "---",
    'import { Button } from "@angleos/ui";',
    'import Card from "../components/Card.astro";',
    "---",
    '<section class="hero"><Button /><Card /><h1>Title</h1></section>',
  ].join("\n");
  assert.deepEqual(buckets(source, "src/pages/index.astro"), ["raw section", "ui Button", "shadow Card", "raw h1"]);
});

test("matchesGlob: ** across directories, * and ? within one, {a,b} either", () => {
  assert.ok(matchesGlob("src/app/dev/ui/page.tsx", "src/app/dev/**"));
  assert.ok(matchesGlob("src/a.tsx", "src/**/*.tsx"));
  assert.ok(matchesGlob("src/x/y/a.tsx", "src/**/*.tsx"));
  assert.ok(matchesGlob("src/lib/og.tsx", "src/lib/{og,brand-image}.tsx"));
  assert.ok(!matchesGlob("src/lib/other.tsx", "src/lib/{og,brand-image}.tsx"));
  assert.ok(!matchesGlob("src/app/page.tsx", "src/*.tsx"));
  assert.ok(matchesGlob("src/a1.tsx", "src/a?.tsx"));
  assert.ok(!matchesGlob("srcXa.tsx", "src.a.tsx"));
});

test("rangeAdmits reads caret, tilde, exact and >= ranges the way npm does on 0.x", () => {
  assert.equal(rangeAdmits("^0.7.0", "0.13.0"), false);
  assert.equal(rangeAdmits("^0.13.0", "0.13.2"), true);
  assert.equal(rangeAdmits("^1.4.0", "1.9.0"), true);
  assert.equal(rangeAdmits("^1.4.0", "2.0.0"), false);
  assert.equal(rangeAdmits("~0.13.1", "0.13.4"), true);
  assert.equal(rangeAdmits("0.13.0", "0.13.0"), true);
  assert.equal(rangeAdmits(">=0.6.0", "0.13.0"), true);
  assert.equal(rangeAdmits("file:./vendor/ui.tgz", "0.13.0"), undefined);
});

const app = {
  "package.json": { name: "web", dependencies: { "@angleos/ui": "^0.7.0" } },
  "src/components/chat/list.tsx": [
    'import { Button, VStack } from "@angleos/ui";',
    'export const List = () => <VStack><Button /><div /></VStack>;',
  ].join("\n"),
  "src/components/chat/clean.tsx": 'import { Text } from "@angleos/ui";\nexport const C = () => <Text />;',
  "src/components/terminal/host.tsx": [
    'import { Card } from "@angleos/ui";',
    "export const T = () => <Card><div /><span /></Card>;",
  ].join("\n"),
  "src/app/dev/catalogue.tsx": "export const D = () => <div><p /></div>;",
  "src/app/page.tsx": 'import { Page } from "@/components/shell/page";\nexport default () => <Page><p /></Page>;',
  "src/app/page.test.tsx": "test(() => <div />);",
  "src/app/page.stories.tsx": "export const S = () => <div />;",
  "e2e/flow.tsx": "export const E = () => <div />;",
  "src/gen/routes.tsx": "// @generated by the router. DO NOT EDIT.\nexport const R = () => <div />;",
  "ui-coverage.exceptions.json": [
    { glob: "src/app/dev/**", reason: "The dev catalogue shows raw markup on purpose." },
    { glob: "src/components/terminal/*.tsx", reason: "xterm mounts into a host div.", tags: ["div"] },
    { glob: "src/old/**", reason: "Nothing here any more." },
  ],
};

test("measureAppCoverage counts per app and directory, honours exceptions and skips tests, stories, e2e and generated files", () => {
  const dir = tempApp(app);
  try {
    const report = measureAppCoverage(dir, { latest: "0.13.0" });
    assert.equal(report.name, "web");
    // ui: Button, VStack, Text, Card; raw: list div, host span, page p; shadow: Page.
    assert.deepEqual(report.counts, { ui: 4, raw: 3, shadow: 1, bypass: 0 });
    assert.equal(report.coverage, 50);
    assert.deepEqual(report.files, { counted: 4, clean: 1 });
    assert.deepEqual(
      report.directories.map((d) => `${d.dir} ${d.coverage}`),
      ["src/app 0", "src/components/chat 75", "src/components/terminal 50"],
    );
    assert.deepEqual(report.exceptions.map((e) => e.matched), [2, 1, 0]);
    assert.equal(report.status, "new");
    assert.deepEqual(report.ui, { declared: "^0.7.0", latest: "0.13.0", current: false });

    const json = coverageJson([report]);
    assert.equal(json.apps[0].topFiles.length, 4);
    assert.equal(json.apps[0].baseline, null);

    const md = formatCoverageSummary([report]);
    assert.match(md, /\| web \| 50\.0% \| no baseline yet \| 4 \| 3 \| 1 \| 0 \| 1 of 4 \| `\^0\.7\.0`, behind 0\.13\.0 \|/);
    assert.match(md, /`src\/old\/\*\*` \| all \| none: remove it\? \| Nothing here any more\. \|/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the baseline: held at the same 0.1 point, raised above it, dropped below it", () => {
  const dir = tempApp(app);
  try {
    for (const [baseline, status] of [[50, "held"], [49.96, "held"], [49.9, "raised"], [50.1, "dropped"]]) {
      write(dir, { "ui-coverage.baseline.json": { coverage: baseline } });
      assert.equal(measureAppCoverage(dir).status, status, String(baseline));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an exceptions entry needs a glob and a reason", () => {
  for (const [entries, message] of [
    [[{ glob: "src/**" }], /has no "reason"/],
    [[{ reason: "x" }], /has no "glob"/],
    [[{ glob: "src/**", reason: "x", tags: "div" }], /"tags" must be an array/],
    [{ glob: "src/**" }, /expected an array/],
  ]) {
    const dir = tempApp({ "ui-coverage.exceptions.json": entries });
    try {
      assert.throws(() => readExceptions(dir), message);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("parseAddedLines and newElements find the raw, shadow and bypass elements on added lines", () => {
  const diff = [
    "diff --git a/src/app/page.tsx b/src/app/page.tsx",
    "--- a/src/app/page.tsx",
    "+++ b/src/app/page.tsx",
    "@@ -2,0 +2 @@",
    "+export default () => <Page><p /></Page>;",
    "diff --git a/src/gone.tsx b/src/gone.tsx",
    "--- a/src/gone.tsx",
    "+++ /dev/null",
    "@@ -1,3 +0,0 @@",
    "diff --git a/src/components/chat/list.tsx b/src/components/chat/list.tsx",
    "+++ b/src/components/chat/list.tsx",
    "@@ -5,2 +6,3 @@ export",
  ].join("\n");
  const added = parseAddedLines(diff);
  assert.deepEqual([...added.get("src/app/page.tsx")], [2]);
  assert.deepEqual([...added.get("src/components/chat/list.tsx")], [6, 7, 8]);
  assert.equal(added.has("/dev/null"), false);

  const dir = tempApp(app);
  try {
    const report = measureAppCoverage(dir);
    assert.deepEqual(
      newElements(report, added).map((e) => `${e.file}:${e.line} ${e.bucket} ${e.tag}`),
      ["src/app/page.tsx:2 shadow Page", "src/app/page.tsx:2 raw p"],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("angleos-ui coverage: --update sets and raises the baseline, never lowers it, and a drop exits 1", () => {
  const dir = tempApp(app);
  try {
    let r = run(["--update", "--json", "report.json"], dir);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /web: baseline set to 50%/);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, "ui-coverage.baseline.json"), "utf8")), { coverage: 50 });
    assert.equal(JSON.parse(readFileSync(join(dir, "report.json"), "utf8")).apps[0].coverage, 50);
    assert.match(r.stdout, /holds at 50\.0%/);

    // A raw element drops it to 4 / 9.
    write(dir, { "src/components/chat/extra.tsx": "export const X = () => <div />;" });
    r = run([], dir);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /\*\*dropped 5\.6 below 50\.0%\*\*/);
    r = run(["--update"], dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /baseline kept at 50%/);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, "ui-coverage.baseline.json"), "utf8")), { coverage: 50 });

    // Replacing it with a component raises coverage to 5 / 9: the run passes and suggests --update.
    write(dir, { "src/components/chat/extra.tsx": 'import { Text } from "@angleos/ui";\nexport const X = () => <Text />;' });
    r = run([], dir);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /up from 50\.0%: run `--update`/);
    r = run(["--update"], dir);
    assert.match(r.stderr, /baseline raised to 55\.6%/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("angleos-ui coverage --base lists new elements in the changed lines, writes the comment and doesn't fail on them", () => {
  const dir = tempApp(app);
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
  try {
    git("init", "-q", "-b", "main");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base", "--allow-empty");
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "app");
    write(dir, {
      "src/components/chat/list.tsx": [
        'import { Button, VStack } from "@angleos/ui";',
        'import { Dialog } from "radix-ui";',
        'export const List = () => <VStack><Button /><div /></VStack>;',
        "export const More = () => <Dialog.Root><span /></Dialog.Root>;",
      ].join("\n"),
    });
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "change");
    const r = run(["--base", "HEAD~1", "--comment", "comment.md"], dir);
    assert.equal(r.status, 0, r.stderr);
    const comment = readFileSync(join(dir, "comment.md"), "utf8");
    assert.match(comment, /2 in the changed lines/);
    assert.match(comment, /\| `src\/components\/chat\/list\.tsx:4` \| `<Dialog\.Root>` \| bypass \| the @angleos\/ui component that wraps it \|/);
    assert.match(comment, /\| `src\/components\/chat\/list\.tsx:4` \| `<span>` \| raw \| Text \|/);
    assert.doesNotMatch(comment, /list\.tsx:3/);
    assert.match(r.stdout, /new elements outside @angleos\/ui/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("angleos-ui coverage rejects a bad exceptions file and --comment without --base", () => {
  const dir = tempApp({ "ui-coverage.exceptions.json": [{ glob: "src/**" }] });
  try {
    let r = run([], dir);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /has no "reason"/);
    r = run(["--comment", "c.md"], dir);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--comment needs --base/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("without --latest the report compares against this package's version", () => {
  const dir = tempApp({ "package.json": { name: "a", dependencies: { "@angleos/ui": `^${version}` } } });
  try {
    assert.deepEqual(measureAppCoverage(dir).ui, { declared: `^${version}`, latest: version, current: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
