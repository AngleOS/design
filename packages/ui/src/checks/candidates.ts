// UI candidates (design#89, Part B): React Doctor's repeated JSX and complex components, read against @angleos/ui.
// `react-doctor/duplicate-jsx-subtree` reports each repeated tree with every copy. This keeps the families worth a
// component and says, for each, whether @angleos/ui already has it ("provided": use X) or it is a new component, with a
// proposed name and the props its copies differ in. A family in a React Native file is `native`: a component for the
// React Native build (design#78), read against what that build exports. `no-high-complexity-react-function` findings
// over the threshold whose markup is raw or repeated are listed to split. It reads the copies' source; it never runs
// React Doctor.
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import type { ts as TypeScript } from "ts-morph";
import {
  type ClassifyOptions,
  type CoverageBucket,
  type CoverageCounts,
  elementBucket,
  emptyCounts,
  nativeExportNames,
  uiExportNames,
} from "./coverage.js";
import { baseUtility } from "./layout.js";
import { type ImportBinding, type MarkupElement, loadTs, parseElements, parseImports } from "./markup.js";

/** A place in React Doctor's report: a path relative to the scanned directory, 1-based line and column. */
export type ReactDoctorLocation = {
  filePath: string;
  line: number;
  column?: number;
  endLine?: number;
  message?: string;
};
export type ReactDoctorDiagnostic = ReactDoctorLocation & {
  rule: string;
  relatedLocations?: ReactDoctorLocation[];
};
/** The part of `react-doctor --json`'s report this reads. */
export type ReactDoctorReport = { version?: string; directory?: string; diagnostics: ReactDoctorDiagnostic[] };

export type CandidateCopy = { file: string; line: number; endLine: number };
/** `web`: markup for the DOM build. `native`: React Native's (`View`, `Text`), for the build its `react-native` condition
 * resolves to (design#78). */
export type CandidatePlatform = "web" | "native";
/** A leaf the copies differ in: its value in each copy, in the order of `copies`. A list joins its items with ` · `. */
export type CandidateProp = { name: string; values: string[] };

export type CandidateFamily = {
  /** `provided`: @angleos/ui has it, use `name`. `new`: a component to build, `name` proposed. */
  kind: "provided" | "new";
  name: string;
  /** Which build it belongs in: `native` when its first copy's file imports `react-native`. */
  platform: CandidatePlatform;
  /** What made it `provided`: the recipe it matched. */
  why?: string;
  /** React Doctor's composition path to the first copy: `RunHistory > Table > TableHeader`. */
  path: string;
  copies: CandidateCopy[];
  files: number;
  nodes: number;
  /** Lines one copy takes, and the lines one shared component saves: lines × (copies − 1). */
  lines: number;
  saved: number;
  props: CandidateProp[];
  /** The first copy's elements by bucket, as `angleos-ui coverage` counts them. */
  counts: CoverageCounts;
  /** False when the source couldn't be read or the copies' leaves didn't line up, so `props` is empty. */
  read: boolean;
};

export type SplitCandidate = {
  component: string;
  file: string;
  line: number;
  endLine: number;
  cyclomatic: number;
  cognitive: number;
  /** Raw elements inside it, and copies of a kept family inside it. */
  raw: number;
  repeated: number;
};

export type CandidatesReport = {
  reactDoctor?: string;
  families: CandidateFamily[];
  /** Families React Doctor reported that fell under the thresholds. */
  dropped: number;
  /** React Doctor duplicate/complexity diagnostics whose message format could not be parsed. */
  unparseable: number;
  split: SplitCandidate[];
  thresholds: Required<Pick<CandidateOptions, "minNodes" | "minCopies" | "minFiles" | "complexity">>;
};

export type CandidateOptions = ClassifyOptions & {
  /** Component names the React Native build exports, which a `native` family's recipe must name (defaults to this
   * package's). */
  nativeExports?: ReadonlySet<string>;
  /** The directory React Doctor scanned, which its paths are relative to (default: the report's `directory`). */
  root?: string;
  /** A family is kept with this many nodes (default 6, React Doctor's own floor) and either `minCopies` copies
   * (default 3) or copies in `minFiles` files (default 2). */
  minNodes?: number;
  minCopies?: number;
  minFiles?: number;
  /** A component is listed to split over this cyclomatic or cognitive complexity (default 15). */
  complexity?: number;
};

const DUPLICATE_RULE = "duplicate-jsx-subtree";
const COMPLEXITY_RULE = "no-high-complexity-react-function";
const isRule = (d: ReactDoctorDiagnostic, rule: string) => d.rule === rule || d.rule.endsWith(`/${rule}`);

/** Reads `react-doctor --json`'s output, or throws when it isn't one. */
export function parseReactDoctorReport(text: string): ReactDoctorReport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Not JSON: give the file `react-doctor --json --json-out` writes.");
  }
  const report = data as Partial<ReactDoctorReport> | null;
  if (!report || !Array.isArray(report.diagnostics))
    throw new Error("Not a React Doctor report: expected `diagnostics`, from `react-doctor --json`.");
  return report as ReactDoctorReport;
}

// "3 copies of this 7-node JSX tree appear across 3 files, repeating about 30 lines. Composition path: A > B > C."
const FAMILY_MESSAGE = /(\d+)-node JSX tree.*?repeating about (\d+) lines?\.(?:\s*Composition path: (.+?)\.?\s*$)?/s;
// "`ModelPage` has cyclomatic complexity 24, cognitive complexity 25, …"
const COMPLEXITY_MESSAGE = /`([^`]+)` has cyclomatic complexity (\d+), cognitive complexity (\d+)/;

type Source = {
  text: string;
  sf: TypeScript.SourceFile;
  native: boolean;
  elements: Classified[];
};

/** An element, its coverage bucket, and the module its tag is imported from. */
type Classified = { el: MarkupElement; bucket: CoverageBucket | undefined; from?: string };

const NATIVE_MODULE = "react-native";

function classified(el: MarkupElement, imports: ReadonlyMap<string, ImportBinding>, options: ClassifyOptions): Classified {
  const from = imports.get(el.name.split(".")[0] ?? el.name)?.from;
  return { el, bucket: elementBucket(el, imports, options), ...(from ? { from } : {}) };
}

/**
 * Triage of a React Doctor report: the repeated JSX families worth a component, each `provided` (an @angleos/ui
 * component already does it) or `new`, ranked by the lines a shared component saves; and the complex components whose
 * markup is raw or repeated.
 */
export function triageReactDoctor(report: ReactDoctorReport, options: CandidateOptions = {}): CandidatesReport {
  const thresholds = {
    minNodes: options.minNodes ?? 6,
    minCopies: options.minCopies ?? 3,
    minFiles: options.minFiles ?? 2,
    complexity: options.complexity ?? 15,
  };
  const root = options.root ?? report.directory ?? ".";
  const uiExports = options.uiExports ?? uiExportNames();
  const exportsFor = (platform: CandidatePlatform) =>
    platform === "native" ? (options.nativeExports ?? nativeExportNames()) : uiExports;
  const classify: ClassifyOptions = { ...options, uiExports };
  const ts = loadTs();

  const sources = new Map<string, Source | undefined>();
  const load = (file: string): Source | undefined => {
    if (sources.has(file)) return sources.get(file);
    const path = isAbsolute(file) ? file : join(root, file);
    let source: Source | undefined;
    if (existsSync(path)) {
      const text = readFileSync(path, "utf8");
      const imports = parseImports(text, file);
      source = {
        text,
        sf: ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX),
        native: [...imports.values()].some((b) => b.from === NATIVE_MODULE),
        elements: parseElements(text, file).map((el) => classified(el, imports, classify)),
      };
    }
    sources.set(file, source);
    return source;
  };
  const within = (src: Source, line: number, endLine: number) =>
    src.elements.filter(({ el }) => el.line >= line && el.line <= endLine);

  const families: CandidateFamily[] = [];
  const seen = new Set<string>();
  let dropped = 0;
  let unparseable = 0;
  for (const d of report.diagnostics) {
    if (!isRule(d, DUPLICATE_RULE)) continue;
    const locations = [d, ...(d.relatedLocations ?? [])];
    const copies = locations.map((l) => ({ file: l.filePath, line: l.line, endLine: l.endLine ?? l.line }));
    const key = copies.map((c) => `${c.file}:${c.line}`).sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    const m = d.message?.match(FAMILY_MESSAGE);
    if (!m) {
      unparseable += 1;
      continue;
    }
    const nodes = Number(m[1]);
    const files = new Set(copies.map((c) => c.file)).size;
    if (nodes < thresholds.minNodes || (copies.length < thresholds.minCopies && files < thresholds.minFiles)) {
      dropped += 1;
      continue;
    }
    const lines = Number(m[2] ?? copies[0]!.endLine - copies[0]!.line + 1);
    const first = load(copies[0]!.file);
    const family: CandidateFamily = {
      kind: "new",
      name: "",
      platform: first?.native ? "native" : "web",
      path: m?.[3]?.trim() ?? "",
      copies,
      files,
      nodes,
      lines,
      saved: lines * (copies.length - 1),
      props: [],
      counts: emptyCounts(),
      read: false,
    };
    const tree = first ? within(first, copies[0]!.line, copies[0]!.endLine) : [];
    for (const { bucket } of tree) if (bucket) family.counts[bucket] += 1;
    const recipe = tree.length
      ? RECIPES.find((r) => r.platform === family.platform && exportsFor(r.platform).has(r.use) && r.test(tree))
      : undefined;
    if (recipe) {
      family.kind = "provided";
      family.name = recipe.use;
      family.why = recipe.why;
    } else family.name = proposeName(tree, uiExports, family.path);
    const leafSets = locations.map((l) => {
      const src = load(l.filePath);
      const node = src && jsxAt(ts, src.sf, l.line, l.column);
      return node && src ? leavesOf(ts, src.sf, node) : undefined;
    });
    const props = leafSets.every((s): s is Leaf[] => s !== undefined) ? propsOf(leafSets) : undefined;
    if (props) {
      family.props = props;
      family.read = true;
    }
    families.push(family);
  }
  families.sort((a, b) => b.saved - a.saved || b.copies.length - a.copies.length || a.name.localeCompare(b.name));

  const split: SplitCandidate[] = [];
  for (const d of report.diagnostics) {
    if (!isRule(d, COMPLEXITY_RULE)) continue;
    const m = d.message?.match(COMPLEXITY_MESSAGE);
    if (!m) {
      unparseable += 1;
      continue;
    }
    const [cyclomatic, cognitive] = [Number(m[2]), Number(m[3])];
    if (Math.max(cyclomatic, cognitive) <= thresholds.complexity) continue;
    const endLine = d.endLine ?? d.line;
    const src = load(d.filePath);
    const raw = src ? within(src, d.line, endLine).filter((e) => e.bucket === "raw").length : 0;
    const repeated = families.flatMap((f) => f.copies).filter((c) => c.file === d.filePath && c.line >= d.line && c.line <= endLine).length;
    if (raw === 0 && repeated === 0) continue;
    split.push({ component: m[1] ?? "", file: d.filePath, line: d.line, endLine, cyclomatic, cognitive, raw, repeated });
  }
  split.sort((a, b) => b.raw + b.repeated - (a.raw + a.repeated) || b.cognitive - a.cognitive);

  return { ...(report.version ? { reactDoctor: report.version } : {}), families, dropped, unparseable, split, thresholds };
}

// ---- Recipes: trees an @angleos/ui component already draws -------------------------------------------------------

type Recipe = { use: string; why: string; platform: CandidatePlatform; test: (tree: Classified[]) => boolean };

const named = (tree: Classified[], re: RegExp) => tree.some(({ el }) => re.test(el.name));
const classesOf = (el: MarkupElement) => el.classes.map(baseUtility);
const HEADING = /^(?:h[1-6]|Heading|\w*Title)$/;
const ACTION = /^(?:button|a|Button|IconAction|Link)$/;

/** Each names the @angleos/ui component that draws the tree it matches, in its platform's build; the first that matches
 * wins. */
export const RECIPES: readonly Recipe[] = [
  {
    use: "ConfirmDialog",
    why: "an alert dialog with a cancel and a confirm action",
    platform: "web",
    test: (t) => named(t, /AlertDialog(?:\w*\.)?Action$/) && named(t, /AlertDialog(?:\w*\.)?Cancel$/),
  },
  {
    use: "Card",
    why: "a bordered `bg-card` box",
    platform: "web",
    test: ([root]) =>
      !!root?.el.intrinsic &&
      classesOf(root.el).includes("bg-card") &&
      classesOf(root.el).some((c) => /^(?:border|rounded)(?:-|$)/.test(c)),
  },
  {
    use: "RadioGroupFieldSet",
    why: "a radio group in a fieldset with a legend",
    platform: "web",
    test: (t) => named(t, /^(?:fieldset|FieldSet)$/) && named(t, /^RadioGroup$/),
  },
  {
    use: "TableHeaderRow",
    why: "a single-row table header of column labels",
    platform: "web",
    test: (t) =>
      !!t[0] &&
      /^(?:thead|TableHeader)$/.test(t[0].el.name) &&
      t.filter(({ el }) => /^(?:tr|TableRow)$/.test(el.name)).length === 1 &&
      named(t, /^(?:th|TableHead)$/),
  },
  {
    use: "Field",
    why: "a label over a control",
    platform: "web",
    test: (t) =>
      !named(t, /^Field$/) &&
      named(t, /^(?:label|Label)$/) &&
      named(t, /^(?:input|textarea|select|Input|Textarea|Select|NativeSelect)$/),
  },
  {
    use: "PageHeader",
    why: "a row of the page's title and its actions",
    platform: "web",
    test: (t) => headerRow(t) && named(t, /^h1$/),
  },
  {
    use: "SectionHeader",
    why: "a row of a section's title and its actions",
    platform: "web",
    test: (t) => headerRow(t),
  },
  {
    use: "SectionCard",
    why: "a card `View` titled by its first `Text`",
    platform: "native",
    test: ([root]) =>
      !!root &&
      isNativeRaw(root, "View") &&
      cardStyle(root.el.style) &&
      !!root.el.children[0] &&
      root.el.children[0].name === "Text" &&
      root.el.children.length > 1,
  },
];

const isNativeRaw = (c: Classified, name?: string) => c.from === NATIVE_MODULE && (!name || c.el.name === name);
// React Native's `bg-card`: a style named for a card (`styles.card`, `styles.accountCard`, `colors.card`), or an inline one with a radius and
// a fill or border.
const cardStyle = (style: string | undefined) =>
  !!style &&
  (/\bcard\b|[a-z]Card\b/.test(style) || (/\bborderRadius\b/.test(style) && /\b(?:backgroundColor|borderWidth)\b/.test(style)));

function headerRow([root, ...rest]: Classified[]): boolean {
  if (!root) return false;
  const row =
    root.el.name === "HStack" ||
    (root.el.intrinsic && classesOf(root.el).includes("flex") && !classesOf(root.el).includes("flex-col"));
  return row && rest.some(({ el }) => HEADING.test(el.name)) && rest.some(({ el }) => ACTION.test(el.name));
}

// ---- A new component's name and props ----------------------------------------------------------------------------

const words = (name: string) => (name.split(".").pop() ?? name).match(/[A-Z]?[a-z0-9]+|[A-Z]+(?![a-z])/g) ?? [name];
const camel = (parts: string[]) => parts.map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1) : w.toLowerCase())).join("");
const plural = (name: string) => (/(?:s|x|ch|sh)$/.test(name) ? `${name}es` : `${name}s`);

// React Native's own: a pressable is an action; the rest hold things, as a `div` does.
const NATIVE_RAW_NAMES: Record<string, string> = {
  Pressable: "Action",
  TouchableOpacity: "Action",
  TouchableHighlight: "Action",
  FlatList: "List",
  SectionList: "List",
};

const RAW_NAMES: Record<string, string> = {
  section: "Section",
  article: "Article",
  header: "Header",
  footer: "Footer",
  nav: "Nav",
  form: "Form",
  ul: "List",
  ol: "List",
  li: "ListItem",
  dl: "DetailList",
  fieldset: "FieldSet",
  figure: "Figure",
  table: "Table",
  tr: "Row",
};

/**
 * A name for a new component: the first @angleos/ui container inside it that isn't one of the root's own parts, before
 * the root (`RadioGroup` in a `FieldSet`: `RadioGroupFieldSet`); else the root and its only child (`TableHeaderRow`);
 * else the root, or what a raw root is (`ListItem`, `Panel`; React Native's `Pressable` is an `Action`). One
 * @angleos/ui already exports gets `Preset` after it: a native family takes the web build's name too (design#78).
 */
function proposeName(tree: Classified[], uiExports: ReadonlySet<string>, path: string): string {
  const [root, ...rest] = tree;
  const rootName = root?.el.name ?? path.split(" > ").pop()?.trim() ?? "Shared";
  const raw = !!root && (root.el.intrinsic || isNativeRaw(root));
  const base = !raw
    ? words(rootName).join("")
    : root.el.intrinsic
      ? Object.hasOwn(RAW_NAMES, rootName)
        ? RAW_NAMES[rootName]!
        : "Panel"
      : Object.hasOwn(NATIVE_RAW_NAMES, rootName)
        ? NATIVE_RAW_NAMES[rootName]!
        : "Panel";
  const family = words(rootName)[0];
  const inner = rest.find(
    ({ el, bucket }) => bucket && bucket !== "raw" && el.children.length > 0 && words(el.name)[0] !== family,
  );
  let name = base;
  if (inner) name = `${words(inner.el.name).join("")}${base}`;
  else if (root && root.el.children.length === 1 && !raw) {
    const child = words(root.el.children[0]!.name);
    if (child[0] === family && child.length > 1) name = `${base}${child[child.length - 1]}`;
  }
  return uiExports.has(name) ? `${name}Preset` : name;
}

/** `same` is `text` with the tree's own bindings (a `.map()` callback's `c` or `r`) renamed, for comparing copies. */
type Leaf = { name: string; text: string; same: string; tag: string; attr?: string };

const isJsxTree = (ts: typeof TypeScript, n: TypeScript.Node) =>
  ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n);

/** The JSX tree starting at a 1-based line and column, or the outermost one starting on the line. */
function jsxAt(ts: typeof TypeScript, sf: TypeScript.SourceFile, line: number, column?: number): TypeScript.Node | undefined {
  let pos: number | undefined;
  try {
    if (column !== undefined) pos = sf.getPositionOfLineAndCharacter(line - 1, column - 1);
  } catch {
    pos = undefined;
  }
  let onLine: TypeScript.Node | undefined;
  let exact: TypeScript.Node | undefined;
  const visit = (n: TypeScript.Node) => {
    if (exact) return;
    if (isJsxTree(ts, n)) {
      const start = n.getStart(sf);
      if (start === pos) exact = n;
      else if (!onLine && sf.getLineAndCharacterOfPosition(start).line === line - 1) onLine = n;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return exact ?? onLine;
}

const LEAF_NAMES: Record<string, string> = {
  h1: "title",
  h2: "title",
  h3: "title",
  h4: "title",
  h5: "title",
  h6: "title",
  p: "description",
  button: "action",
  a: "link",
  label: "label",
  legend: "legend",
  li: "item",
  th: "column",
  td: "cell",
  small: "note",
  code: "code",
};

/** A text leaf's prop name: what its element is within the root (`AlertDialogTitle` in `AlertDialogContent`: `title`). */
function leafName(tag: string, root: string): string {
  if (/^[a-z]/.test(tag)) return Object.hasOwn(LEAF_NAMES, tag) ? LEAF_NAMES[tag]! : "text";
  if (tag === root) return "children";
  const own = words(tag);
  const shared = words(root);
  let i = 0;
  while (i < own.length - 1 && own[i] === shared[i]) i += 1;
  return camel(own.slice(i));
}

/** Every text, expression and attribute value in a JSX tree, in source order, named for the prop it would be. */
function leavesOf(ts: typeof TypeScript, sf: TypeScript.SourceFile, node: TypeScript.Node): Leaf[] {
  const out: Leaf[] = [];
  const tagOf = (n: TypeScript.Node) =>
    ts.isJsxElement(n) ? n.openingElement.tagName.getText(sf) : ts.isJsxSelfClosingElement(n) ? n.tagName.getText(sf) : "";
  const root = tagOf(node);
  // Names the tree binds itself (callback parameters) differ between copies without the copies differing.
  const bound = new Set<string>();
  const bind = (n: TypeScript.Node) => {
    if (ts.isParameter(n)) {
      const names = (b: TypeScript.BindingName): void => {
        if (ts.isIdentifier(b)) bound.add(b.text);
        else for (const e of b.elements) if (!ts.isOmittedExpression(e)) names(e.name);
      };
      names(n.name);
    }
    ts.forEachChild(n, bind);
  };
  bind(node);
  const same = (text: string) => (bound.size ? text.replace(/[\w$]+/g, (w) => (bound.has(w) ? "_" : w)) : text);
  const attrs = (opening: TypeScript.JsxOpeningElement | TypeScript.JsxSelfClosingElement, tag: string) => {
    for (const attr of opening.attributes.properties) {
      if (!ts.isJsxAttribute(attr) || !attr.initializer) continue;
      const name = attr.name.getText(sf);
      if (name === "key") continue;
      const init = attr.initializer;
      const text = ts.isStringLiteral(init) ? init.text : ts.isJsxExpression(init) && init.expression ? init.expression.getText(sf) : init.getText(sf);
      out.push({ name, text, same: same(text), tag, attr: name });
    }
  };
  const visit = (n: TypeScript.Node, owner: string) => {
    if (ts.isJsxElement(n)) {
      const tag = tagOf(n);
      attrs(n.openingElement, tag);
      for (const child of n.children) visitChild(child, tag);
    } else if (ts.isJsxSelfClosingElement(n)) attrs(n, tagOf(n));
    else if (ts.isJsxFragment(n)) for (const child of n.children) visitChild(child, owner);
  };
  const visitChild = (child: TypeScript.Node, owner: string) => {
    if (ts.isJsxText(child)) {
      const text = child.text.replace(/\s+/g, " ").trim();
      if (text) out.push({ name: leafName(owner, root), text, same: text, tag: owner });
    } else if (ts.isJsxExpression(child)) {
      if (!child.expression) return;
      const nested: TypeScript.Node[] = [];
      const find = (n: TypeScript.Node): void => {
        if (isJsxTree(ts, n)) nested.push(n);
        else ts.forEachChild(n, find);
      };
      find(child.expression);
      if (nested.length) for (const n of nested) visit(n, owner);
      else {
        const text = child.expression.getText(sf);
        out.push({ name: leafName(owner, root), text, same: same(text), tag: owner });
      }
    } else visit(child, owner);
  };
  visit(node, root);
  return out;
}

/**
 * The props a shared component needs: the leaves whose values differ between copies. Copies whose leaves don't line
 * up (React Doctor's match ignores some of what this reads) give none. An attribute named like another leaf takes its
 * element's name before it (`legendId`); leaves that still share a name are one list prop (`heads`).
 */
function propsOf(copies: Leaf[][]): CandidateProp[] | undefined {
  const [first, ...others] = copies;
  if (!first || others.some((c) => c.length !== first.length || c.some((l, i) => l.tag !== first[i]!.tag || l.attr !== first[i]!.attr)))
    return undefined;
  const count = (names: string[]) => names.reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map<string, number>());
  let names = first.map((l) => l.name);
  const initial = count(names);
  names = first.map((l, i) => {
    const name = names[i]!;
    if (!l.attr || (initial.get(name) ?? 0) < 2 || /^[a-z]/.test(l.tag)) return name;
    const owner = leafName(l.tag, first[0]?.tag ?? l.tag);
    return owner === "children" ? name : camel([...words(owner), name]);
  });
  const groups = new Map<string, number[]>();
  names.forEach((n, i) => groups.set(n, [...(groups.get(n) ?? []), i]));
  const props: CandidateProp[] = [];
  for (const [name, indexes] of groups) {
    const keys = copies.map((c) => indexes.map((i) => c[i]!.same).join(" · "));
    if (keys.every((k) => k === keys[0])) continue;
    const values = copies.map((c) => indexes.map((i) => c[i]!.text).join(" · "));
    props.push({ name: indexes.length > 1 ? plural(name) : name, values });
  }
  return props;
}

// ---- Output ------------------------------------------------------------------------------------------------------

/** The report's JSON (`ui-candidates.json`): every kept family, ranked, and the components to split. */
export function candidatesJson(report: CandidatesReport) {
  return {
    tool: "@angleos/ui candidates",
    ...(report.reactDoctor ? { reactDoctor: report.reactDoctor } : {}),
    thresholds: report.thresholds,
    dropped: report.dropped,
    unparseable: report.unparseable,
    families: report.families.map((f, i) => ({ rank: i + 1, ...f })),
    split: report.split,
  };
}

const where = (copies: CandidateCopy[], limit = 4) => {
  const cells = copies.slice(0, limit).map((c) => `\`${c.file}:${c.line}\``);
  if (copies.length > limit) cells.push(`and ${copies.length - limit} more`);
  return cells.join(", ");
};
const copiesCell = (f: CandidateFamily) => `${f.copies.length} in ${f.files} ${f.files === 1 ? "file" : "files"}`;
const markupCell = (c: CoverageCounts) =>
  (["ui", "raw", "shadow", "bypass"] as const)
    .filter((b) => c[b])
    .map((b) => `${c[b]} ${b}`)
    .join(", ") || "app components";
const propsCell = (f: CandidateFamily) =>
  !f.read ? "not read" : f.props.length ? f.props.map((p) => `\`${p.name}\``).join(", ") : "none: the copies are the same";

/** The triage as ranked Markdown, for `$GITHUB_STEP_SUMMARY` and the rolling "ui candidates" issue. */
export function formatCandidates(report: CandidatesReport, options: { limit?: number } = {}): string {
  const limit = options.limit ?? 10;
  const t = report.thresholds;
  const provided = report.families.filter((f) => f.kind === "provided");
  const fresh = report.families.filter((f) => f.kind === "new" && f.platform === "web");
  const native = report.families.filter((f) => f.kind === "new" && f.platform === "native");
  const out = [
    "## UI candidates",
    "",
    `From React Doctor${report.reactDoctor ? ` ${report.reactDoctor}` : ""}: ${report.families.length} repeated JSX ` +
      `${report.families.length === 1 ? "family" : "families"} kept (${t.minNodes}+ nodes, in ${t.minCopies}+ copies or ` +
      `${t.minFiles}+ files), ${report.dropped} under that, and ${report.split.length} complex ` +
      `${report.split.length === 1 ? "component" : "components"} to split. Ranked by the lines one shared component saves.`,
  ];
  if (report.unparseable > 0) {
    out.push(
      "",
      `> Warning: ${report.unparseable} React Doctor diagnostic${report.unparseable === 1 ? "" : "s"} had an unparseable message format and could not be triaged.`,
    );
  }
  if (provided.length) {
    out.push(
      "",
      "### Use what @angleos/ui has",
      "",
      "| # | Use | Matches | Copies | Lines saved | Where |",
      "|---:|---|---|---|---:|---|",
    );
    provided.slice(0, limit).forEach((f, i) =>
      out.push(
        `| ${i + 1} | \`${f.name}\`${f.platform === "native" ? " (React Native)" : ""} | ${f.why} | ${copiesCell(f)} | ` +
          `${f.saved} | ${where(f.copies)} |`,
      ),
    );
  }
  const newTable = (title: string, intro: string[], families: CandidateFamily[]) => {
    if (!families.length) return;
    out.push(
      "",
      title,
      "",
      ...(intro.length ? [...intro, ""] : []),
      "| # | Proposed name | Props | Markup | Copies | Lines saved | Where |",
      "|---:|---|---|---|---|---:|---|",
    );
    families.slice(0, limit).forEach((f, i) =>
      out.push(
        `| ${i + 1} | \`${f.name}\` | ${propsCell(f)} | ${markupCell(f.counts)} | ${copiesCell(f)} | ${f.saved} | ${where(f.copies)} |`,
      ),
    );
  };
  newTable("### New components", [], fresh);
  newTable(
    "### New native components",
    [
      "Repeated React Native markup, for the build an Expo app resolves (design#78). That build exports only names the " +
        "web build has, so each is built in both, with one name and props.",
    ],
    native,
  );
  if (report.split.length) {
    out.push(
      "",
      "### Split: the presentational part belongs in @angleos/ui",
      "",
      "| Component | Complexity (cyclomatic, cognitive) | Raw elements | Repeated trees | Where |",
      "|---|---|---:|---:|---|",
    );
    for (const s of report.split.slice(0, limit))
      out.push(`| \`${s.component}\` | ${s.cyclomatic}, ${s.cognitive} | ${s.raw} | ${s.repeated} | \`${s.file}:${s.line}\` |`);
  }
  if (!report.families.length && !report.split.length) out.push("", "Nothing to act on.");
  const more = [provided, fresh, native, report.split].reduce((n, list) => n + Math.max(0, list.length - limit), 0);
  if (more) out.push("", `And ${more} more in \`ui-candidates.json\`.`);
  return [...out, ""].join("\n");
}
