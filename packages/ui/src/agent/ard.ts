// /.well-known/ard.json, the Agentic Resource Discovery manifest (ARD v0.91, agenticresourcediscovery.org).
// checkArdManifest() follows Lighthouse's `ard-schema` audit, which runs the ARD conformance tester
// (lighthouse/third-party/ard/ard.js) and the spec's JSON Schema: an error scores 0 and a warning 0.9, so
// buildArdManifest() throws on either. tests/agent.test.mjs runs both against the same manifests.
import { AgentFileError } from "./llms-txt.js";

export const ARD_PATH = "/.well-known/ard.json";
export const ARD_CONTENT_TYPE = "application/json";
/** The document format version buildArdManifest writes as `specVersion`, which ARD's tester warns without (§5.1). */
export const ARD_SPEC_VERSION = "0.91";
/** The `Link` response header that points a page at its manifest, one of the audit's discovery signals. */
export const ARD_LINK_HEADER = `<${ARD_PATH}>; rel="ard"`;

/** `<link rel="ard">`'s attributes, to spread onto a `<link>` in a page's `<head>`. */
export function ardLinkProps(href: string = ARD_PATH) {
  return { rel: "ard", href, type: ARD_CONTENT_TYPE } as const;
}

const attr = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The same `<link rel="ard">` as HTML, for a template that writes its `<head>` as a string. */
export function ardLinkTag(href: string = ARD_PATH): string {
  return `<link rel="ard" href="${attr(href)}" type="${ARD_CONTENT_TYPE}">`;
}

/** The robots.txt line that advertises the manifest; it takes an absolute URL. */
export function ardAgentmapLine(manifestUrl: string): string {
  return `Agentmap: ${new URL(manifestUrl).href}`;
}

export interface ArdTrustManifest {
  identity: string;
  identityType?: string;
  [key: string]: unknown;
}

/** An entry as ARD publishes it. */
export interface ArdEntry {
  identifier: string;
  displayName: string;
  /** A media type, e.g. `application/pdf`. */
  type: string;
  url?: string;
  data?: Record<string, unknown>;
  description?: string;
  representativeQueries?: string[];
  capabilities?: string[];
  tags?: string[];
  version?: string;
  updatedAt?: string;
  metadata?: Record<string, string | number | boolean | null>;
  trustManifest?: ArdTrustManifest;
  [key: string]: unknown;
}

export interface ArdManifest {
  specVersion?: string;
  entries: ArdEntry[];
  [key: string]: unknown;
}

interface ArdEntryFields {
  displayName: string;
  type: string;
  description?: string;
  /** 2 to 5 searches an agent might make for this entry; the semantic index is built from them. */
  representativeQueries: readonly string[];
  capabilities?: readonly string[];
  tags?: readonly string[];
  version?: string;
  /** RFC 3339, e.g. `2026-12-11T00:00:00Z`. */
  updatedAt?: string;
  metadata?: Record<string, string | number | boolean | null>;
  trustManifest?: ArdTrustManifest;
}

/**
 * An entry to build: its `name` (and optional `kind`) make the identifier `urn:air:<publisher>:<name>[:<kind>]`, and
 * it has exactly one of `url` (absolute, or resolved against the manifest's `baseUrl`) or `data` (an object).
 */
export type ArdEntryInput = ArdEntryFields & { name: string; kind?: string } & (
    | { url: string; data?: never }
    | { data: Record<string, unknown>; url?: never }
  );

export interface ArdManifestInput {
  /** The publisher's domain, e.g. `example.com`. */
  publisher: string;
  entries: readonly ArdEntryInput[];
  baseUrl?: string;
}

/** `urn:air:<publisher>:<name>[:<kind>]`. */
export function ardIdentifier(publisher: string, name: string, kind?: string): string {
  return `urn:air:${publisher}:${name}${kind ? `:${kind}` : ""}`;
}

/** The manifest from a publisher and its entries; throws AgentFileError on anything checkArdManifest reports. */
export function buildArdManifest({ publisher, entries, baseUrl }: ArdManifestInput): ArdManifest {
  const manifest: ArdManifest = {
    specVersion: ARD_SPEC_VERSION,
    entries: entries.map(({ name, kind, url, data, representativeQueries, capabilities, tags, ...fields }) => ({
      identifier: ardIdentifier(publisher, name, kind),
      ...fields,
      ...(url !== undefined ? { url: baseUrl ? new URL(url, baseUrl).href : url } : {}),
      ...(data !== undefined ? { data } : {}),
      representativeQueries: [...representativeQueries],
      ...(capabilities ? { capabilities: [...capabilities] } : {}),
      ...(tags ? { tags: [...tags] } : {}),
    })),
  };
  assertArdManifest(manifest);
  return manifest;
}

/** The manifest as served: two-space JSON and a final newline. */
export function serializeArdManifest(manifest: ArdManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export interface ArdIssue {
  /** The entry's displayName, identifier or `Entry #n`, or `Root`; the tester's labels. */
  entry: string;
  message: string;
}

// The tester's patterns (ard.js), from the spec.
const URN_COMPONENT = "(?:[a-zA-Z0-9._~!$&'()*+,;=@/-]|%[0-9a-fA-F]{2})+";
const URN = new RegExp(`^urn:air:[a-zA-Z0-9.-]+:${URN_COMPONENT}(?::${URN_COMPONENT})?$`);
const RESTRICTED_NAME = "[0-9A-Za-z][0-9A-Za-z!#$&^_.+\\-]{0,126}";
const TOKEN = "[!#$%&'*+\\-.^_`|~0-9A-Za-z]+";
const QUOTED = '"(?:[\\t !#-\\[\\]-~]|\\\\[\\t !-~])*"';
const PARAMETER = `[ \\t]*;[ \\t]*(${TOKEN})[ \\t]*=[ \\t]*(${TOKEN}|${QUOTED})`;
const MEDIA_TYPE = new RegExp(`^(${RESTRICTED_NAME})/(${RESTRICTED_NAME})((?:${PARAMETER})*)$`);
// The discovery types ARD standardises; any other application/* type is a valid extension, and anything else warns.
const STANDARD_TYPES = [
  "application/ai-catalog+json",
  "application/agent-card+json",
  "application/a2a-agent-card+json",
  "application/mcp-server-card+json",
  "application/agent-skills+json",
  "application/agent-skills+md",
  "application/agent-skills+zip",
  "application/agent-skills+gzip",
  'text/markdown; profile="urn:air:agent-skills"',
  "application/agent-plugins+zip",
  "application/agent-plugins+gzip",
  "application/ai-registry",
  "application/ai-registry+json",
];
const RENAMED_TYPES: Record<string, string> = { "application/mcp-server+json": "application/mcp-server-card+json" };

function parseMediaType(value: string): { base: string; key: string } | undefined {
  const match = MEDIA_TYPE.exec(value);
  if (!match) return undefined;
  const base = `${match[1]!.toLowerCase()}/${match[2]!.toLowerCase()}`;
  const params = [...match[3]!.matchAll(new RegExp(PARAMETER, "g"))].map((p) => [p[1]!.toLowerCase(), p[2]!]).sort();
  if (new Set(params.map(([name]) => name)).size !== params.length) return undefined;
  return { base, key: JSON.stringify([base, params]) };
}
const standard = STANDARD_TYPES.map((t) => parseMediaType(t)!);

/** The tester's verdict on an entry's `type`: a warning, or nothing for a standard or application/* type. */
function mediaTypeWarning(value: unknown): string | undefined {
  if (typeof value !== "string") return "Media type must be a string.";
  const parsed = parseMediaType(value);
  if (!parsed) return `Media type '${value}' is not a valid IANA media type: expected 'type/subtype' with optional parameters.`;
  if (standard.some((s) => s.key === parsed.key)) return undefined;
  if (RENAMED_TYPES[parsed.base]) return `Media type '${value}' was renamed; use '${RENAMED_TYPES[parsed.base]}'.`;
  if (standard.some((s) => s.base === parsed.base))
    return `Media type '${value}' has parameters other than the standard type's: use one of ${STANDARD_TYPES.filter((t) => t.startsWith(parsed.base)).join(", ")}.`;
  if (parsed.base.startsWith("application/")) return undefined;
  return `Media type '${value}' is neither an application/* type nor one of ARD's standard discovery types.`;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStrings = (v: unknown) => Array.isArray(v) && v.every((s) => typeof s === "string");
// JSON Schema's `uri` and `date-time` formats, as the tester checks them (ajv-formats, full mode): an absolute URI
// with a scheme, and RFC 3339.
const isUri = (v: string) => /^[a-z][a-z0-9+.-]*:[^\s]*$/i.test(v) && URL.canParse(v);
const isDateTime = (v: string) =>
  /^\d{4}-\d{2}-\d{2}[t\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:z|[+-]\d{2}:?\d{2})$/i.test(v) && !Number.isNaN(Date.parse(v));

/** Type errors the spec's JSON Schema reports for an entry's known fields. */
function schemaErrors(entry: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const string = (key: string) => {
    if (key in entry && typeof entry[key] !== "string") errors.push(`'${key}' must be a string.`);
  };
  for (const key of ["@id", "identifier", "displayName", "type", "description", "version"]) string(key);
  for (const key of ["representativeQueries", "capabilities", "tags"])
    if (key in entry && !isStrings(entry[key])) errors.push(`'${key}' must be an array of strings.`);
  if (typeof entry.url === "string" && !isUri(entry.url)) errors.push(`'url' must be an absolute URI; got '${entry.url}'.`);
  else string("url");
  if ("data" in entry && !isObject(entry.data)) errors.push("'data' must be a JSON object.");
  if (typeof entry.updatedAt === "string" && !isDateTime(entry.updatedAt))
    errors.push(`'updatedAt' must be an RFC 3339 date-time; got '${entry.updatedAt}'.`);
  else string("updatedAt");
  if ("metadata" in entry) {
    const metadata = entry.metadata;
    if (!isObject(metadata) || Object.values(metadata).some((v) => v !== null && typeof v === "object"))
      errors.push("'metadata' must be an object of strings, numbers, booleans and nulls.");
  }
  return errors;
}

/**
 * What Lighthouse's `ard-schema` audit reports on a manifest (an object, or its JSON): errors fail the audit, and
 * warnings take its score to 0.9.
 */
export function checkArdManifest(manifest: unknown): { errors: ArdIssue[]; warnings: ArdIssue[] } {
  const errors: ArdIssue[] = [];
  const warnings: ArdIssue[] = [];
  let root = manifest;
  if (typeof manifest === "string") {
    try {
      root = JSON.parse(manifest);
    } catch (error) {
      return { errors: [{ entry: "Root", message: `Malformed JSON: ${(error as Error).message}` }], warnings };
    }
  }
  if (!isObject(root)) errors.push({ entry: "Root", message: "The manifest must be a JSON object." });
  const top = isObject(root) ? root : {};
  if (top.specVersion === undefined || top.specVersion === null)
    warnings.push({ entry: "Root", message: "Missing 'specVersion': a catalog consumer that requires it does not accept the manifest." });
  else if (typeof top.specVersion !== "string") errors.push({ entry: "Root", message: "'specVersion' must be a string." });
  if ("collections" in top)
    warnings.push({ entry: "Root", message: "Top-level 'collections' were removed from ARD; model hierarchies inside 'entries'." });
  const entries = top.entries;
  if (entries === undefined || entries === null) {
    errors.push({ entry: "Root", message: "Missing required 'entries' array." });
    return { errors, warnings };
  }
  if (!Array.isArray(entries)) {
    errors.push({ entry: "Root", message: "'entries' must be a JSON array." });
    return { errors, warnings };
  }
  entries.forEach((raw, index) => {
    const entry = isObject(raw) ? raw : {};
    const label = String(entry.displayName || entry.identifier || `Entry #${index}`);
    const error = (message: string) => errors.push({ entry: label, message });
    const warn = (message: string) => warnings.push({ entry: label, message });
    if (!isObject(raw)) error("An entry must be a JSON object.");
    for (const message of schemaErrors(entry)) error(message);
    if (!entry.identifier) error("Missing required 'identifier'.");
    else if (typeof entry.identifier === "string" && !URN.test(entry.identifier))
      error(`Identifier '${entry.identifier}' does not match 'urn:air:<publisher>:<name>[:<kind>]'.`);
    if (!entry.displayName) error("Missing required 'displayName'.");
    if (!entry.type) error("Missing required 'type' (a media type).");
    else {
      const warning = mediaTypeWarning(entry.type);
      if (warning) warn(warning);
    }
    const hasUrl = "url" in entry;
    const hasData = "data" in entry;
    if (hasUrl && hasData) error("Both 'url' and 'data' are set; an entry has exactly one.");
    else if (!hasUrl && !hasData) error("Neither 'url' nor 'data' is set; an entry has exactly one.");
    const queries = entry.representativeQueries;
    if (queries === undefined || queries === null)
      warn("No 'representativeQueries': search builds its index from them, so nothing finds this entry.");
    else if (Array.isArray(queries) && (queries.length < 2 || queries.length > 5))
      warn(`${queries.length} 'representativeQueries'; ARD recommends 2 to 5.`);
    const trust = entry.trustManifest;
    if (trust !== undefined && trust !== null) {
      if (!isObject(trust)) error("'trustManifest' must be a JSON object.");
      else if (!trust.identity) error("'trustManifest' is missing its required 'identity'.");
    }
  });
  return { errors, warnings };
}

/** Throws AgentFileError if checkArdManifest reports an error, or a warning unless `warnings: "allow"`. */
export function assertArdManifest(manifest: unknown, { warnings: allow }: { warnings?: "allow" } = {}): void {
  const { errors, warnings } = checkArdManifest(manifest);
  const problems = [...errors, ...(allow === "allow" ? [] : warnings)].map((i) => `${i.entry}: ${i.message}`);
  if (problems.length > 0) throw new AgentFileError(ARD_PATH, problems);
}
