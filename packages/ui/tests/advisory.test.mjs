// The advisory checks (design#77): raw-element, spacing-class and the no-slop rules, warnings unless an app opts a rule
// into `failOn`; the Markdown summary; and the `angleos-ui check` CLI.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ADVISORY_RULES,
  assertNoViolations,
  checkRawElements,
  checkSpacingClasses,
  findAdvisoryIssues,
  formatMarkdownSummary,
  isSpacingClass,
  runUiChecks,
} from "@angleos/ui/checks";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

/** The `rule:line` of each finding, for compact assertions. */
const found = (source, file = "page.tsx", rules) =>
  findAdvisoryIssues(source, file, rules).map((v) => `${v.rule}:${v.line}`);

function tempApp(files) {
  const dir = mkdtempSync(join(tmpdir(), "angleos-advisory-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

test("isSpacingClass knows margin, padding, gap, space-* and flex/grid layout classes, through variants", () => {
  for (const c of ["p-4", "md:px-2", "-mt-1", "gap-x-3", "space-y-2", "flex", "md:flex-col", "grid-cols-3", "items-center", "justify-between", "!m-0", "hover:gap-2"])
    assert.ok(isSpacingClass(c), c);
  for (const c of ["text-sm", "rounded-full", "flex-1", "grow", "justify-self-end", "border", "w-full"])
    assert.ok(!isSpacingClass(c), c);
});

test("raw-element flags app markup and allows the document shell, SVG, spread props and rendered content", () => {
  const source = [
    "export function Page({ html, ...rest }) {",
    "  return (",
    "    <html>",
    "      <body>",
    '        <div className="mx-auto">',
    "          <p>Copy</p>",
    "          <svg viewBox=\"0 0 1 1\"><path d=\"M0 0\" /><g><circle r=\"1\" /></g></svg>",
    "          <article dangerouslySetInnerHTML={{ __html: html }} />",
    '          <div className="prose"><p>Rendered</p></div>',
    "          <li {...rest} />",
    "          <VStack><h2>Title</h2></VStack>",
    "        </div>",
    "      </body>",
    "    </html>",
    "  );",
    "}",
  ].join("\n");
  assert.deepEqual(found(source, "page.tsx", ["raw-element"]), ["raw-element:5", "raw-element:6", "raw-element:11"]);
  const [div, p, h2] = findAdvisoryIssues(source, "page.tsx", ["raw-element"]);
  assert.match(div.message, /VStack, HStack or Grid/);
  assert.match(p.message, /Text/);
  assert.match(h2.message, /Heading/);
  assert.equal(div.severity, "warning");
});

test("raw-element and spacing-class read .astro templates, past the frontmatter, comments and scripts", () => {
  const source = [
    "---",
    'const items = ["a"];',
    "const x = <div>not markup</div>;",
    "---",
    "<!-- <div class=\"flex\"> -->",
    '<section class="flex flex-col gap-4">',
    '  <Card class:list={["p-2", { active: true }]} />',
    "  <svg><path d=\"M0 0\" /></svg>",
    '  <div set:html={items} />',
    "</section>",
    "<script>const el = document.createElement('div');</script>",
  ].join("\n");
  assert.deepEqual(found(source, "Page.astro", ["raw-element", "spacing-class"]), [
    "raw-element:6",
    "spacing-class:6",
    "spacing-class:7",
  ]);
});

test("spacing-class flags a component's className too, and reads string literals inside expressions", () => {
  const source = [
    'const a = <Card className="mt-4 rounded-lg" />;',
    'const b = <VStack gap="md" className="rounded-lg" />;',
    'const c = <Button className={cn("w-full", open && "px-2")} />;',
    "const d = <Box className={`grid ${cols}`} />;",
  ].join("\n");
  assert.deepEqual(found(source, "a.tsx", ["spacing-class"]), ["spacing-class:1", "spacing-class:3", "spacing-class:4"]);
  assert.match(findAdvisoryIssues(source, "a.tsx", ["spacing-class"])[0].message, /\(mt-4\)/);
});

test("eyebrow-label flags an uppercase, tracked label directly over a heading", () => {
  const source = [
    "export const A = () => (",
    "  <Section>",
    '    <Text className="uppercase tracking-widest">New</Text>',
    "    <h2>Plan your week</h2>",
    '    <span className="uppercase tracking-wide">Step 1</span>',
    "    <CardTitle>Then this</CardTitle>",
    '    <span className="uppercase">No tracking</span>',
    "    <Heading>Fine</Heading>",
    '    <span className="uppercase tracking-wide">Not over a heading</span>',
    "    <p>Body</p>",
    "  </Section>",
    ");",
  ].join("\n");
  assert.deepEqual(found(source, "a.tsx", ["eyebrow-label"]), ["eyebrow-label:3", "eyebrow-label:5"]);
});

test("idle-animation flags pulse, ping and bounce outside Spinner and Skeleton", () => {
  const source = [
    'export const Dot = () => <span className="animate-ping" />;',
    'export function CardSkeleton() { return <div className="animate-pulse" />; }',
    'export const Arrow = () => <Icon className="motion-safe:animate-bounce" />;',
    'export const Row = () => <Skeleton><div className="animate-pulse" /></Skeleton>;',
    'export const Spin = () => <Loader className="animate-spin" />;',
  ].join("\n");
  assert.deepEqual(found(source, "a.tsx", ["idle-animation"]), ["idle-animation:1", "idle-animation:3"]);
  assert.deepEqual(found(source, "components/spinner.tsx", ["idle-animation"]), []);
});

test("gradient-text flags bg-clip-text over a gradient, not a solid clip", () => {
  const source = [
    'const a = <h1 className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent" />;',
    'const b = <h1 className="bg-linear-to-r bg-clip-text" />;',
    'const c = <h1 className="bg-primary bg-clip-text" />;',
  ].join("\n");
  assert.deepEqual(found(source, "a.tsx", ["gradient-text"]), ["gradient-text:1", "gradient-text:2"]);
});

test("badge-over-hero flags a Badge or pill opening a centred Hero only", () => {
  const source = [
    "export const A = () => (",
    "  <>",
    '    <Hero align="center">',
    "      <Badge>New</Badge>",
    "      <Heading>Title</Heading>",
    "    </Hero>",
    '    <Hero align="center">',
    '      <span className="rounded-full border px-3">Beta</span>',
    "    </Hero>",
    "    <Hero>",
    "      <Badge>Left-aligned</Badge>",
    "    </Hero>",
    '    <Hero align="center">',
    "      <Heading>Title</Heading>",
    "      <Badge>After</Badge>",
    "    </Hero>",
    "  </>",
    ");",
  ].join("\n");
  assert.deepEqual(found(source, "a.tsx", ["badge-over-hero"]), ["badge-over-hero:4", "badge-over-hero:8"]);
});

test("layout-transition flags transition-all and a transition on a layout property, in markup or a cva() string", () => {
  const source = [
    'export const A = () => <div className="transition-all duration-200" />;',
    'const row = cva("pointer-coarse:transition-[width,opacity] ease-out");',
    'export const B = () => <div className="transition-[opacity,scale] transition-transform transition-colors" />;',
    'const c = cn(open && "md:transition-[margin-left]", "transition-[grid-template-rows]");',
    'export const D = () => <div className="transition-[top] data-[state=open]:transition-[translate]" />;',
  ].join("\n");
  assert.deepEqual(found(source, "a.tsx", ["layout-transition"]), [
    "layout-transition:1",
    "layout-transition:2",
    "layout-transition:4",
    "layout-transition:4",
    "layout-transition:5",
  ]);
  const [all, width] = findAdvisoryIssues(source, "a.tsx", ["layout-transition"]);
  assert.match(all.message, /"transition-all" transitions every property/);
  assert.match(width.message, /"pointer-coarse:transition-\[width,opacity\]" transitions width:/);
});

test("credential-field flags an unlabelled credential field and a password field without autocomplete", () => {
  const source = [
    "export const SignIn = ({ id, rest }) => (",
    "  <form>",
    '    <Input type="password" placeholder="Password" />',
    '    <Input preset="one-time-code" />',
    '    <input autoComplete="section-login username" />',
    '    <FieldLabel htmlFor="pw">Password</FieldLabel>',
    '    <Input id="pw" type="password" />',
    '    <Input aria-label="Password" preset="current-password" />',
    '    <Label>New password <Input type="password" autoComplete="new-password" /></Label>',
    '    <FieldLabel htmlFor={id}>Code</FieldLabel>',
    '    <InputGroupInput id={id} preset="one-time-code" />',
    '    <Input type="password" {...rest} />',
    '    <Input preset="email" />',
    '    <Input type="text" />',
    '    <input type="hidden" autoComplete="username" value="ada@example.com" />',
    "  </form>",
    ");",
  ].join("\n");
  assert.deepEqual(found(source, "a.tsx", ["credential-field"]), [
    "credential-field:3",
    "credential-field:4",
    "credential-field:5",
    "credential-field:7",
  ]);
  const [unlabelled, , , noAutocomplete] = findAdvisoryIssues(source, "a.tsx", ["credential-field"]);
  assert.match(unlabelled.message, /password field with no label/);
  assert.match(noAutocomplete.message, /preset="current-password"/);

  const astro = '<label for="otp">Code</label>\n<input id="otp" autocomplete="one-time-code">\n<input type="password">\n';
  assert.deepEqual(found(astro, "page.astro", ["credential-field"]), ["credential-field:3"]);
});

test("advisory findings warn by default, fail when opted into failOn, and respect ruleAllow and disable", () => {
  const dir = tempApp({
    "app/page.tsx": 'export const P = () => <div className="flex gap-2"><span className="animate-ping" /></div>;',
    "app/legacy.tsx": 'export const L = () => <p className="mt-2">Old</p>;',
    "app/page.test.tsx": "export const T = () => <div />;",
    "lib/util.ts": "export const x = '<div className=\"p-4\" />';",
  });
  try {
    const all = runUiChecks(dir);
    assert.ok(all.length > 0 && all.every((v) => v.severity === "warning"), "only warnings");
    assert.deepEqual([...new Set(all.map((v) => v.file))].sort(), ["app/legacy.tsx", "app/page.tsx"]);
    assert.doesNotThrow(() => assertNoViolations(all));

    const failing = runUiChecks(dir, { failOn: ["idle-animation"] });
    const errors = failing.filter((v) => v.severity !== "warning");
    assert.deepEqual(errors.map((v) => v.rule), ["idle-animation"]);
    assert.throws(() => assertNoViolations(failing), /idle-animation/);

    const allowed = runUiChecks(dir, { ruleAllow: { "raw-element": ["app/legacy.tsx"] }, disable: ["spacing-class"] });
    assert.ok(!allowed.some((v) => v.rule === "spacing-class"));
    assert.ok(!allowed.some((v) => v.rule === "raw-element" && v.file === "app/legacy.tsx"));
    assert.ok(allowed.some((v) => v.rule === "raw-element" && v.file === "app/page.tsx"));

    assert.deepEqual(checkRawElements(dir).map((v) => v.file).sort(), ["app/legacy.tsx", "app/page.tsx", "app/page.tsx"]);
    assert.deepEqual(checkSpacingClasses(dir).map((v) => v.file).sort(), ["app/legacy.tsx", "app/page.tsx"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("formatMarkdownSummary tables the rules and each rule's files, busiest first", () => {
  assert.equal(formatMarkdownSummary([]), "## UI checks\n\nNo findings.\n");
  const md = formatMarkdownSummary(
    [
      { rule: "raw-element", severity: "warning", file: "b.tsx", line: 3, message: "", snippet: "" },
      { rule: "raw-element", severity: "warning", file: "a.tsx", line: 1, message: "", snippet: "" },
      { rule: "raw-element", severity: "warning", file: "a.tsx", line: 9, message: "", snippet: "" },
      { rule: "hard-coded-colours", file: "c.tsx", line: 2, message: "", snippet: "" },
    ],
    { title: "Web checks" },
  );
  assert.match(md, /^## Web checks\n/);
  assert.match(md, /\*\*1 error, 3 warnings\*\* in 3 files\./);
  assert.match(md, /\| `raw-element` \| warning \| 3 \| 2 \|\n\| `hard-coded-colours` \| error \| 1 \| 1 \|/);
  assert.match(md, /\| `a\.tsx` \| 2 \| 1, 9 \|\n\| `b\.tsx` \| 1 \| 3 \|/);
  assert.match(md, /<details><summary><code>raw-element<\/code>: 3 findings in 2 files<\/summary>/);
  for (const rule of ADVISORY_RULES) assert.ok(formatMarkdownSummary([{ rule, file: "x", message: "" }]).includes(rule));
});

test("angleos-ui check prints the summary and exits 1 only on errors", () => {
  const dir = tempApp({ "page.tsx": 'export const P = () => <div className="flex gap-2"><h1 className="bg-gradient-to-r bg-clip-text">Hi</h1></div>;' });
  try {
    const warn = spawnSync(process.execPath, [cli, "check", dir], { encoding: "utf8" });
    assert.equal(warn.status, 0, warn.stderr);
    assert.match(warn.stdout, /^## UI checks/);
    assert.match(warn.stdout, /`gradient-text` \| warning/);

    const fail = spawnSync(process.execPath, [cli, "check", "--fail-on", "gradient-text", dir], { encoding: "utf8" });
    assert.equal(fail.status, 1);
    assert.match(fail.stdout, /`gradient-text` \| error/);

    const quiet = spawnSync(process.execPath, [cli, "check", "--disable", "raw-element", "--disable", "spacing-class", "--allow", "page.tsx", dir], { encoding: "utf8" });
    assert.match(quiet.stdout, /No findings\./);

    const bad = spawnSync(process.execPath, [cli, "check", "--fail-on", "hard-coded-colours", dir], { encoding: "utf8" });
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /Not an advisory rule: hard-coded-colours/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
