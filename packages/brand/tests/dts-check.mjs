// Checks hand-written .d.ts files against the JavaScript modules they describe, with the TypeScript compiler API:
// every export is declared and every declaration exists, each exported value has the declared shape (object keys
// both ways, recursively; literals; arrays; functions), and option unions match the runtime tables they name.
// tests/dts-sync.test.mjs runs it over lib/; tests/fixtures/dts-sync/ proves it fails on drift.
import { pathToFileURL } from "node:url";
import ts from "typescript";

const { TypeFlags: TF, SymbolFlags: SF } = ts;
const SAMPLES_FILE = "__dts_sync_samples.ts";

/**
 * Compile the .d.ts files, plus a virtual module that evaluates `samples` (expressions over a module bound to `m`),
 * so a call's declared return type can be checked against what the call returns.
 * @param {string[]} dtsFiles absolute paths
 * @param {Record<string, string[]>} [samples] absolute .d.ts path → expressions, e.g. "m.ogTheme()"
 */
export function compile(dtsFiles, samples = {}) {
  const options = {
    strict: true, noEmit: true, skipDefaultLibCheck: true, types: [],
    module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022,
  };
  const entries = Object.entries(samples).flatMap(([dts, exprs]) => exprs.map((expr) => ({ dts, expr })));
  const dir = dtsFiles[0].slice(0, dtsFiles[0].lastIndexOf("/") + 1);
  const virtualPath = dir + SAMPLES_FILE;
  const imports = [...new Set(entries.map((e) => e.dts))];
  const source = [
    ...imports.map((dts, i) => `import * as m${i} from ${JSON.stringify(spec(dir, dts))};`),
    ...entries.map((e, j) => `export const s${j} = ((m: typeof m${imports.indexOf(e.dts)}) => (${e.expr}))(m${imports.indexOf(e.dts)});`),
  ].join("\n");
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  host.fileExists = (f) => f === virtualPath || fileExists.call(host, f);
  host.readFile = (f) => (f === virtualPath ? source : readFile.call(host, f));
  host.getSourceFile = (f, lang, ...rest) =>
    f === virtualPath ? ts.createSourceFile(f, source, lang) : getSourceFile.call(host, f, lang, ...rest);
  const roots = entries.length ? [...dtsFiles, virtualPath] : dtsFiles;
  const program = ts.createProgram(roots, options, host);
  const checker = program.getTypeChecker();
  const diagnostics = [];
  for (const f of roots) {
    const sf = program.getSourceFile(f);
    if (!sf) {
      diagnostics.push(`${f.slice(dir.length)}: source file not loaded`);
      continue;
    }
    for (const d of [...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf)]) {
      const where = d.file ? `${d.file.fileName.slice(dir.length)}:${d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}` : "";
      diagnostics.push(`${where}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
    }
  }
  const sampleTypes = new Map();
  const vsf = program.getSourceFile(virtualPath);
  if (vsf) {
    const exps = checker.getExportsOfModule(checker.getSymbolAtLocation(vsf));
    entries.forEach((e, j) => sampleTypes.set(e, checker.getTypeOfSymbol(exps.find((s) => s.name === `s${j}`))));
  }
  return { program, checker, diagnostics, samples: [...sampleTypes].map(([e, type]) => ({ ...e, type })) };
}

const spec = (dir, dts) => "./" + dts.slice(dir.length).replace(/\.d\.ts$/, ".js");

/** The value exports a .d.ts declares, by name: their resolved symbols. */
export function declaredValues({ program, checker }, dtsPath) {
  const sf = program.getSourceFile(dtsPath);
  const out = new Map();
  for (const sym of checker.getExportsOfModule(checker.getSymbolAtLocation(sf))) {
    const target = sym.flags & SF.Alias ? checker.getAliasedSymbol(sym) : sym;
    if (target.flags & SF.Value) out.set(sym.name, target);
  }
  return out;
}

/** The members of an exported literal-union type alias (as strings), or null when it isn't one. */
export function unionMembers({ program, checker }, dtsPath, alias) {
  const sf = program.getSourceFile(dtsPath);
  const sym = checker.getExportsOfModule(checker.getSymbolAtLocation(sf)).find((s) => s.name === alias);
  if (!sym || !(sym.flags & SF.TypeAlias)) return null;
  return literalValues(checker.getDeclaredTypeOfSymbol(sym));
}

/** Exported type aliases that are unions of string or number literals. */
export function literalUnionAliases({ program, checker }, dtsPath) {
  const sf = program.getSourceFile(dtsPath);
  return checker.getExportsOfModule(checker.getSymbolAtLocation(sf))
    .filter((s) => s.flags & SF.TypeAlias && literalValues(checker.getDeclaredTypeOfSymbol(s)))
    .map((s) => s.name);
}

function literalValues(type) {
  const types = type.isUnion() ? type.types : [type];
  if (!types.every((t) => t.isStringLiteral() || t.isNumberLiteral())) return null;
  return types.map((t) => String(t.value));
}

/** Compare a .d.ts with its runtime module: exports both ways, then each export's shape. */
export async function checkModule(ctx, dtsPath, jsPath) {
  const problems = [];
  const mod = await import(pathToFileURL(jsPath).href);
  const declared = declaredValues(ctx, dtsPath);
  const runtime = Object.keys(mod);
  for (const name of runtime) if (!declared.has(name)) problems.push(`${name}: exported at runtime, not declared`);
  for (const [name, sym] of declared) {
    if (!Object.hasOwn(mod, name)) problems.push(`${name}: declared, not exported at runtime`);
    else checkValue(ctx.checker, mod[name], ctx.checker.getTypeOfSymbol(sym), name, problems);
  }
  return problems;
}

/**
 * Push a problem for each place `value` doesn't fit `type`: primitives must be assignable as literals, functions
 * need call signatures, arrays and tuples recurse into elements, and plain objects must have exactly the declared
 * keys (optional ones may be missing; an index signature admits any key), recursively. Class instances (URL,
 * Error) are taken as declared. For a union of object types, the closest member decides.
 */
export function checkValue(checker, value, type, path, problems, stack = []) {
  if (type.intrinsicName === "error") {
    problems.push(`${path}: unresolved type`);
    return;
  }
  if (type.flags & (TF.Any | TF.Unknown)) return;
  const shown = () => checker.typeToString(type);
  if (value === null || value === undefined) {
    const t = value === null ? checker.getNullType() : checker.getUndefinedType();
    if (!checker.isTypeAssignableTo(t, type)) problems.push(`${path}: is ${value}, declared ${shown()}`);
    return;
  }
  type = checker.getNonNullableType(type);
  const literal = {
    string: () => checker.getStringLiteralType(value),
    number: () => checker.getNumberLiteralType(value),
    boolean: () => (value ? checker.getTrueType() : checker.getFalseType()),
  }[typeof value];
  if (literal) {
    if (!checker.isTypeAssignableTo(literal(), type)) problems.push(`${path}: ${JSON.stringify(value)} isn't ${shown()}`);
    return;
  }
  if (typeof value === "function") {
    const members = type.isUnion() ? type.types : [type];
    if (!members.some((t) => t.getCallSignatures().length || t.getConstructSignatures().length)) {
      problems.push(`${path}: a function at runtime, declared ${shown()}`);
    }
    return;
  }
  if (typeof value !== "object" || stack.includes(value) || stack.length > 24) return;
  const members = (type.isUnion() ? type.types : [type]).filter((t) => t.flags & (TF.Object | TF.Intersection | TF.NonPrimitive));
  if (!members.length) return problems.push(`${path}: an object at runtime, declared ${shown()}`);
  let best;
  for (const t of members) {
    const found = [];
    checkObject(checker, value, t, path, found, [...stack, value]);
    if (!found.length) return;
    if (!best || found.length < best.length) best = found;
  }
  problems.push(...best);
}

function checkObject(checker, value, type, path, problems, stack) {
  if (type.flags & TF.NonPrimitive) return;
  const isArray = checker.isArrayType(type), isTuple = checker.isTupleType(type);
  if (Array.isArray(value)) {
    if (!isArray && !isTuple) return problems.push(`${path}: an array at runtime, declared ${checker.typeToString(type)}`);
    const args = checker.getTypeArguments(type);
    value.forEach((v, i) => {
      const t = isArray ? args[0] : args[i];
      if (t) checkValue(checker, v, t, `${path}[${i}]`, problems, stack);
      else problems.push(`${path}[${i}]: at runtime, past the declared tuple`);
    });
    if (isTuple && value.length < args.length) problems.push(`${path}: ${value.length} items at runtime, declared ${args.length}`);
    return;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return;
  if (isArray || isTuple) return problems.push(`${path}: an object at runtime, declared ${checker.typeToString(type)}`);
  const declared = new Map(checker.getPropertiesOfType(type).map((p) => [p.name, p]));
  const index = checker.getIndexInfosOfType(type);
  for (const key of Object.keys(value)) {
    const prop = declared.get(key);
    const info = prop ? undefined
      : index.find((i) => i.keyType.flags & TF.String || (i.keyType.flags & TF.Number && /^\d+$/.test(key)));
    if (!prop && !info) {
      problems.push(`${path}.${key}: at runtime, not declared`);
      continue;
    }
    checkValue(checker, value[key], prop ? checker.getTypeOfSymbol(prop) : info.type, `${path}.${key}`, problems, stack);
  }
  for (const [name, prop] of declared) {
    if (!Object.hasOwn(value, name) && !(prop.flags & SF.Optional)) problems.push(`${path}.${name}: declared, not at runtime`);
  }
}

/** Compare a union's members with the runtime keys that back it, both ways. */
export function compareUnion(label, declared, runtime) {
  const problems = [];
  if (!declared) return [`${label}: not an exported union of literals`];
  const have = new Set(runtime.map(String)), want = new Set(declared);
  for (const k of have) if (!want.has(k)) problems.push(`${label}: runtime has "${k}", the union lacks it`);
  for (const k of want) if (!have.has(k)) problems.push(`${label}: the union has "${k}", runtime lacks it`);
  return problems;
}
