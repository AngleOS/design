// UI candidates (design#89, Part B): a React Doctor report read against @angleos/ui. The report and the sources are
// written by hand in the shapes React Doctor 0.9 and angle-ai's apps take (a confirm dialog repeated across settings
// pages, table headers with their own `.map()` callbacks, the Expo app's cards and rows), not copied from them.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  RECIPES,
  candidatesJson,
  formatCandidates,
  nativeExportNames,
  parseReactDoctorReport,
  triageReactDoctor,
  uiExportNames,
} from "@angleos/ui/checks";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const confirm = (title, action) => `import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function Danger({ open, onConfirm }) {
  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>${title}</AlertDialogTitle>
          <AlertDialogDescription>This can't be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>${action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
`;

const tableHeader = (heads, srOnlyLabel) => `import { TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function Head() {
  return (
    <TableHeader>
      <TableRow>
${heads.map((h) => `        <TableHead>${h}</TableHead>`).join("\n")}
${srOnlyLabel ? `        <TableHead><span className="sr-only">${srOnlyLabel}</span></TableHead>\n` : ""}      </TableRow>
    </TableHeader>
  );
}
`;

const fullTable = (heads) => `import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function DataTable() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
${heads.map((h) => `          <TableHead>${h}</TableHead>`).join("\n")}
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>1</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}
`;

const header = (param, cells) => `import { MetricCell, MetricHeader, MetricRow } from "@/components/ui/metrics";

export function Head({ columns }) {
  return (
    <MetricHeader>
      <MetricRow>
${cells.map((c) => `        <MetricCell>${c}</MetricCell>`).join("\n")}
        {columns.map((${param}) => (
          <MetricCell key={${param}.id}>{${param}.label}</MetricCell>
        ))}
      </MetricRow>
    </MetricHeader>
  );
}
`;

const complex = `export function Busy({ rows }) {
  return (
    <div className="grid gap-2">
      <span>{rows.length}</span>
      <span>rows</span>
    </div>
  );
}

export function Calm({ rows }) {
  return <Busy rows={rows} />;
}
`;

// The Expo app's settings tab: a card titled by its first Text, and a row that opens a screen.
const nativeCard = (style, title, detail) => `import { Pressable, StyleSheet, Text, View } from "react-native";

export function Section({ value }) {
  return (
    <View style={${style}}>
      <Text style={styles.sectionTitle}>${title}</Text>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.muted}>${detail}</Text>
    </View>
  );
}

export function Row({ onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>${title}</Text>
        <Text style={styles.muted}>${detail}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ card: { borderRadius: 12 } });
`;

// A row a web recipe (SectionHeader) would match, on the native build, which has no SectionHeader.
const nativeHeader = (title) => `import { HStack, Heading } from "@angleos/ui";
import { Link } from "expo-router";
import { View } from "react-native";

export function Header() {
  return (
    <HStack justify="between">
      <Heading>${title}</Heading>
      <Link href="/settings">Edit</Link>
    </HStack>
  );
}
`;

const radioFieldSet = (legend, items) => `import { Field, FieldLabel, FieldLegend, FieldSet, RadioGroup, RadioGroupItem } from "@angleos/ui";

export function Picker({ value, onValueChange }) {
  return (
    <FieldSet>
      <FieldLegend variant="label">${legend}</FieldLegend>
      <RadioGroup value={value} onValueChange={onValueChange}>
        {${items}.map((item) => (
          <Field key={item.value} orientation="horizontal">
            <RadioGroupItem id={item.value} value={item.value} />
            <FieldLabel htmlFor={item.value}>{item.label}</FieldLabel>
          </Field>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}
`;

const FILES = {
  "src/members.tsx": confirm("Sign out all members?", "Sign out"),
  "src/sharing.tsx": confirm("Replace the link?", "Replace"),
  "src/data.tsx": confirm("Delete your account?", "Delete"),
  "src/problem.tsx": radioFieldSet("What is it about?", "categories"),
  "src/report.tsx": radioFieldSet("Reason", "reasons"),
  "src/audit.tsx": tableHeader(["Time", "Who", "What", "Of"], "Links"),
  "src/operator.tsx": tableHeader(["Time", "Operator", "What", "To"], "Actions"),
  "src/table-a.tsx": fullTable(["When", "Status"]),
  "src/table-b.tsx": fullTable(["Batch", "Status"]),
  "src/runs.tsx": header("c", ["When", "Took"]),
  "src/batches.tsx": header("r", ["Batch", "Status"]),
  "src/runs-again.tsx": header("run", ["When", "Took"]),
  "src/busy.tsx": complex,
  "app/(tabs)/settings.tsx": nativeCard("styles.card", "Account", "Signed in"),
  "app/(tabs)/voice.tsx": nativeCard("styles.card", "Voice", "Talk to Angle"),
  "app/(tabs)/code.tsx": nativeCard("{ borderRadius: 12, backgroundColor: colors.card }", "Code", "Your sessions"),
  "app/(tabs)/plain.tsx": nativeCard("styles.box", "Plain", "No card"),
  "app/(tabs)/header-a.tsx": nativeHeader("Voice"),
  "app/(tabs)/header-b.tsx": nativeHeader("Code"),
};

/** 1-based line and column of the first `needle` in `text`. */
function at(text, needle) {
  const i = text.indexOf(needle);
  assert.ok(i >= 0, needle);
  const before = text.slice(0, i).split("\n");
  return { line: before.length, column: before.at(-1).length + 1 };
}
function loc(file, needle, endNeedle) {
  const text = FILES[file];
  const start = at(text, needle);
  return { filePath: file, ...start, endLine: at(text, endNeedle).line };
}
function family(nodes, lines, path, [first, ...rest]) {
  return {
    rule: "duplicate-jsx-subtree",
    ...first,
    message: `${rest.length + 1} copies of this ${nodes}-node JSX tree appear across ${new Set([first, ...rest].map((l) => l.filePath)).size} files, repeating about ${lines} lines. Composition path: ${path}.`,
    relatedLocations: rest,
  };
}
const complexity = (name, cyc, cog, l) => ({
  rule: "no-high-complexity-react-function",
  ...l,
  message: `\`${name}\` has cyclomatic complexity ${cyc}, cognitive complexity ${cog}, and 3 parameters.`,
});

const dialogs = ["src/members.tsx", "src/sharing.tsx", "src/data.tsx"].map((f) =>
  loc(f, "<AlertDialog open", "</AlertDialog>"),
);
const tableHeaders = ["src/audit.tsx", "src/operator.tsx"].map((f) => loc(f, "<TableHeader>", "</TableHeader>"));
const headers = ["src/runs.tsx", "src/batches.tsx"].map((f) => loc(f, "<MetricHeader>", "</MetricHeader>"));
const tabs = ["app/(tabs)/settings.tsx", "app/(tabs)/voice.tsx", "app/(tabs)/code.tsx"];
const cards = tabs.map((f) => loc(f, "<View style=", "    </View>"));
const rows = tabs.map((f) => loc(f, "<Pressable", "</Pressable>"));

function report(diagnostics) {
  const dir = mkdtempSync(join(tmpdir(), "angleos-candidates-"));
  for (const [name, text] of Object.entries(FILES)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return { dir, report: { schemaVersion: 1, version: "0.9.23", directory: dir, diagnostics } };
}

const FULL = [
  family(7, 12, "Danger > AlertDialog", dialogs),
  family(6, 9, "Head > MetricHeader", headers),
  complexity("Busy", 18, 20, loc("src/busy.tsx", "export function Busy", "</div>")),
  complexity("Calm", 16, 16, loc("src/busy.tsx", "export function Calm", "return <Busy")),
];

test("every recipe names a component its platform's build exports", () => {
  const names = { web: uiExportNames(), native: nativeExportNames() };
  assert.ok(names.native.has("SectionCard") && !names.native.has("Card"), "the native build's own list");
  for (const r of RECIPES) assert.ok(names[r.platform].has(r.use), `${r.use} (${r.platform})`);
});

test("a family in a React Native file is `native`, and a native recipe names it: a card View titled by its first Text is SectionCard", () => {
  const { report: r } = report([family(4, 7, "Section > View", cards)]);
  const [f] = triageReactDoctor(r, { minNodes: 4 }).families;
  assert.equal(f.platform, "native");
  assert.equal(f.kind, "provided");
  assert.equal(f.name, "SectionCard");
  assert.deepEqual(f.counts, { ui: 0, raw: 4, shadow: 0, bypass: 0 });
  assert.deepEqual(
    f.props.map((p) => p.name),
    ["style", "texts"],
  );
  assert.match(formatCandidates(triageReactDoctor(r, { minNodes: 4 })), /\| 1 \| `SectionCard` \(React Native\) \| a card `View`/);
  // Read against the native build's exports, not the web's: one without SectionCard has nothing to use.
  assert.equal(triageReactDoctor(r, { minNodes: 4, nativeExports: new Set() }).families[0].kind, "new");

  // Without a card's style, it is a new native component, named for what a raw View is.
  const plain = ["app/(tabs)/plain.tsx", "app/(tabs)/settings.tsx"].map((file) => loc(file, "<View style=", "    </View>"));
  const [p] = triageReactDoctor(report([family(4, 7, "Section > View", plain)]).report, { minNodes: 4 }).families;
  assert.equal(p.kind, "new");
  assert.equal(p.name, "Panel");
});

test("a new native family: a Pressable root is an `Action`, listed under its own heading", () => {
  const { report: r } = report([family(6, 7, "Row > Pressable", rows), family(6, 9, "Head > MetricHeader", headers)]);
  const out = triageReactDoctor(r);
  const row = out.families.find((f) => f.platform === "native");
  assert.equal(row.kind, "new");
  assert.equal(row.name, "Action");
  assert.equal(out.families.find((f) => f.name === "MetricHeaderRow").platform, "web");
  const md = formatCandidates(out);
  assert.match(md, /### New components\n\n\| #[^\n]*\n[^\n]*\n\| 1 \| `MetricHeaderRow` \|/);
  assert.match(md, /### New native components\n\nRepeated React Native markup[^\n]*\n\n\| #[^\n]*\n[^\n]*\n\| 1 \| `Action` \| `texts` \| 5 raw \| 3 in 3 files \| 14 \|/);
  assert.deepEqual(
    candidatesJson(out).families.map((f) => [f.name, f.platform]),
    [
      ["Action", "native"],
      ["MetricHeaderRow", "web"],
    ],
  );
});

test("a web recipe doesn't name a native family: the native build has no SectionHeader", () => {
  const copies = ["app/(tabs)/header-a.tsx", "app/(tabs)/header-b.tsx"].map((f) => loc(f, "<HStack", "</HStack>"));
  const { report: r } = report([family(3, 6, "Header > HStack", copies)]);
  const [f] = triageReactDoctor(r, { minNodes: 3 }).families;
  assert.equal(f.platform, "native");
  assert.equal(f.kind, "new");
  // The same tree on the web is a SectionHeader.
  const web = triageReactDoctor(r, { minNodes: 3, nativeExports: new Set(["SectionHeader"]) }).families[0];
  assert.equal(web.kind, "new", "a web recipe stays web even when the native build exports its component");
});

test("a family a recipe matches is `provided`, named for the @angleos/ui component, with its differing leaves as props", () => {
  const { report: r } = report([family(7, 12, "Danger > AlertDialog", dialogs)]);
  const [f] = triageReactDoctor(r).families;
  assert.equal(f.kind, "provided");
  assert.equal(f.name, "ConfirmDialog");
  assert.equal(f.platform, "web");
  assert.equal(f.copies.length, 3);
  assert.equal(f.files, 3);
  assert.equal(f.saved, 24);
  assert.ok(f.read);
  assert.deepEqual(
    f.props.map((p) => [p.name, p.values]),
    [
      ["title", ["Sign out all members?", "Replace the link?", "Delete your account?"]],
      ["action", ["Sign out", "Replace", "Delete"]],
    ],
  );
});

test("a FieldSet wrapping a RadioGroup is `provided` as RadioGroupFieldSet", () => {
  const copies = ["src/problem.tsx", "src/report.tsx"].map((f) => loc(f, "<FieldSet>", "</FieldSet>"));
  const { report: r } = report([family(6, 12, "Picker > FieldSet", copies)]);
  const [f] = triageReactDoctor(r).families;
  assert.equal(f.kind, "provided");
  assert.equal(f.name, "RadioGroupFieldSet");
  assert.equal(f.platform, "web");
  assert.equal(f.why, "a radio group in a fieldset with a legend");
});

test("a TableHeader wrapping a single TableRow of TableHeads is `provided` as TableHeaderRow", () => {
  const { report: r } = report([family(7, 10, "Head > TableHeader", tableHeaders)]);
  const [f] = triageReactDoctor(r).families;
  assert.equal(f.kind, "provided");
  assert.equal(f.name, "TableHeaderRow");
  assert.equal(f.platform, "web");
  assert.equal(f.why, "a single-row table header of column labels");

  // A whole Table wrapping TableHeader + TableBody is not a TableHeaderRow.
  const wholeTables = ["src/table-a.tsx", "src/table-b.tsx"].map((file) => loc(file, "<Table>", "</Table>"));
  const [whole] = triageReactDoctor(report([family(8, 12, "DataTable > Table", wholeTables)]).report).families;
  assert.equal(whole.kind, "new");
  assert.notEqual(whole.name, "TableHeaderRow");
});

test("a family no recipe matches is `new`: a proposed name, and a list prop for leaves that share one", () => {
  const { report: r } = report([family(6, 9, "Head > MetricHeader", headers)]);
  const [f] = triageReactDoctor(r).families;
  assert.equal(f.kind, "new");
  assert.equal(f.name, "MetricHeaderRow");
  assert.deepEqual(
    f.props.map((p) => [p.name, p.values]),
    [["cells", ["When · Took · c.label", "Batch · Status · r.label"]]],
  );
});

test("copies that differ only in their own callbacks' parameter names have no props", () => {
  const copies = ["src/runs.tsx", "src/runs-again.tsx"].map((f) => loc(f, "<MetricHeader>", "</MetricHeader>"));
  const { report: r } = report([family(6, 9, "Head > MetricHeader", copies)]);
  const [f] = triageReactDoctor(r).families;
  assert.ok(f.read);
  assert.deepEqual(f.props, []);
  assert.match(formatCandidates(triageReactDoctor(r)), /none: the copies are the same/);
});

test("a name @angleos/ui already exports, for a new family, gets `Preset`", () => {
  const { report: r } = report([family(6, 9, "Head > MetricHeader", headers)]);
  const [f] = triageReactDoctor(r, { uiExports: new Set(["MetricHeaderRow"]) }).families;
  assert.equal(f.name, "MetricHeaderRowPreset");
});

test("families are ranked by the lines one shared component saves", () => {
  const { report: r } = report([family(6, 30, "Head > MetricHeader", headers), family(7, 12, "Danger > AlertDialog", dialogs)]);
  assert.deepEqual(
    triageReactDoctor(r).families.map((f) => [f.name, f.saved]),
    [
      ["MetricHeaderRow", 30],
      ["ConfirmDialog", 24],
    ],
  );
});

test("thresholds: too few nodes, or two copies in one file, are dropped; the same family reported twice counts once", () => {
  const small = family(5, 9, "Head > MetricHeader", headers);
  const oneFile = family(6, 9, "Head > MetricHeader", [headers[0], { ...headers[0], line: headers[0].line + 20 }]);
  const { report: r } = report([small, oneFile, family(7, 12, "A", dialogs), family(7, 12, "A", [...dialogs].reverse())]);
  const out = triageReactDoctor(r);
  assert.equal(out.dropped, 2);
  assert.deepEqual(
    out.families.map((f) => f.name),
    ["ConfirmDialog"],
  );
  assert.equal(triageReactDoctor(r, { minNodes: 5 }).dropped, 1);
  assert.equal(triageReactDoctor(r, { minFiles: 1, minNodes: 5 }).dropped, 0);
});

test("a family whose source can't be read keeps its place, unnamed by a recipe and with its props `not read`", () => {
  const { report: r } = report([family(7, 12, "Danger > AlertDialog", dialogs)]);
  const out = triageReactDoctor(r, { root: join(tmpdir(), "angleos-candidates-missing") });
  const [f] = out.families;
  assert.equal(f.kind, "new");
  // Named from React Doctor's composition path; @angleos/ui exports an AlertDialog, so it gets `Preset`.
  assert.equal(f.name, "AlertDialogPreset");
  assert.equal(f.read, false);
  assert.match(formatCandidates(out), /\| `AlertDialogPreset` \| not read \|/);
});

test("split: only complex components over the threshold whose markup is raw or repeated", () => {
  const { report: r } = report(FULL);
  const { split } = triageReactDoctor(r);
  // Calm is over the threshold but renders only an app component: nothing to move to @angleos/ui.
  assert.deepEqual(
    split.map((s) => [s.component, s.cyclomatic, s.cognitive, s.raw, s.repeated]),
    [["Busy", 18, 20, 3, 0]],
  );
  assert.equal(triageReactDoctor(r, { complexity: 20 }).split.length, 0);
});

test("formatCandidates: a section for each kind, top N, and what's left in the JSON", () => {
  const { report: r } = report(FULL);
  const out = triageReactDoctor(r);
  const md = formatCandidates(out);
  assert.match(md, /^## UI candidates\n\nFrom React Doctor 0\.9\.23: 2 repeated JSX families kept/);
  assert.match(md, /### Use what @angleos\/ui has\n[\s\S]*\| 1 \| `ConfirmDialog` \| an alert dialog/);
  assert.match(md, /### New components\n[\s\S]*\| 1 \| `MetricHeaderRow` \| `cells` \| app components \| 2 in 2 files \| 9 \|/);
  assert.match(md, /### Split[\s\S]*\| `Busy` \| 18, 20 \| 3 \| 0 \| `src\/busy\.tsx:1` \|/);
  assert.doesNotMatch(md, /more in/);
  assert.match(formatCandidates(out, { limit: 0 }), /And 3 more in `ui-candidates\.json`\./);
  assert.match(formatCandidates(triageReactDoctor({ diagnostics: [] })), /Nothing to act on\./);

  const json = candidatesJson(out);
  assert.equal(json.reactDoctor, "0.9.23");
  assert.deepEqual(
    json.families.map((f) => [f.rank, f.kind, f.name]),
    [
      [1, "provided", "ConfirmDialog"],
      [2, "new", "MetricHeaderRow"],
    ],
  );
});

test("parseReactDoctorReport rejects what isn't a React Doctor report", () => {
  assert.throws(() => parseReactDoctorReport("{"), /Not JSON/);
  assert.throws(() => parseReactDoctorReport('{"score": 80}'), /Not a React Doctor report/);
  assert.equal(parseReactDoctorReport('{"diagnostics": []}').diagnostics.length, 0);
});

test("angleos-ui candidates: Markdown on stdout, the JSON with --json, exit 2 on bad input and 0 otherwise", () => {
  const { dir, report: r } = report(FULL);
  const file = join(dir, "react-doctor.json");
  writeFileSync(file, JSON.stringify(r));
  const run = (...args) => spawnSync(process.execPath, [cli, "candidates", ...args], { encoding: "utf8" });

  const ok = run("--json", join(dir, "out.json"), "--limit", "1", file);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /`ConfirmDialog`/);
  assert.match(ok.stdout, /`MetricHeaderRow`/);
  assert.deepEqual(
    JSON.parse(readFileSync(join(dir, "out.json"), "utf8")).families.map((f) => f.name),
    ["ConfirmDialog", "MetricHeaderRow"],
  );
  assert.match(run("--min-nodes", "7", file).stdout, /1 repeated JSX family kept/);

  const bad = join(dir, "bad.json");
  writeFileSync(bad, "{}");
  for (const args of [[], [file, file], [bad], [join(dir, "missing.json")], ["--limit", "x", file]]) {
    const res = run(...args);
    assert.equal(res.status, 2, `${args.join(" ")}: ${res.stdout}`);
  }
});
