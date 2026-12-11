// Block emails (angle-mail#49): an email written as data, not code. A block document (angle.email.blocks/v1) is a
// subject, a preheader and an ordered list of blocks, each one an @angleos/ui/email component; renderBlocks() draws it
// in the same layout and theme as the templates and returns what renderEmail() returns. The relay's send API takes a
// document as `blocks`, and the Angle Mail console's builder edits one. Text may hold {{placeholders}}, filled from
// `data` when the document is rendered. Saved documents, in templates/<name>.json, are listed as blockTemplates.
import { readdirSync, readFileSync } from "node:fs";
import { Button, Callout, Code, Divider, EmailDocument, EmailSection, Heading, Image, Link, Text } from "@angleos/ui/email";
import { Fragment, type ReactElement } from "react";
import { LayoutFooter, LayoutHeader } from "./layout.js";
import { renderElement, type RenderedEmail } from "./render.js";
import { angleTheme, type EmailTheme } from "./theme.js";

export const blocksSchema = "angle.email.blocks/v1";

export type Block =
  /** The theme's logo, linked to its site. First, if there is one. */
  | { type: "header"; align?: "left" | "center" }
  /** The email's title (level 1, its one h1) or a section's (level 2). Default: 1 for the first heading, 2 after. */
  | { type: "heading"; text: string; level?: 1 | 2 }
  /** A paragraph. A line break is a line break; `[words](https://…)` is a link. */
  | { type: "text"; text: string; tone?: "default" | "muted"; size?: "body" | "small" }
  | { type: "button"; text: string; href: string; variant?: "default" | "outline" | "secondary" }
  /** https PNG or JPEG at twice the size it shows at; width at most the column's 552 px. */
  | { type: "image"; src: string; width: number; height: number; alt: string; href?: string; align?: "left" | "center" }
  /** A box with a title and, below it, text as a text block's. */
  | { type: "callout"; title: string; text?: string; variant?: "info" | "caution" | "destructive" }
  /** A code to type: large and spaced. */
  | { type: "code"; text: string }
  | { type: "divider" }
  /** Why the reader got the email, above the theme's name and postal address. Last, if there is one. */
  | { type: "footer"; text: string };

export type BlockType = Block["type"];

export interface BlockDocument {
  schema: typeof blocksSchema;
  subject: string;
  /** The line a client shows beside the subject in the inbox. */
  preheader?: string;
  /** The theme it is drawn in when the sender gives none: Angle's. */
  theme?: "angle";
  lang?: string;
  dir?: "ltr" | "rtl";
  blocks: Block[];
  /** Data to preview it with: the builder and the snapshots fill its placeholders from this. Not used to send. */
  sample?: BlockData;
}

/** The values placeholders are filled from: `{{name}}` takes data.name. */
export type BlockData = Record<string, string | number>;

export interface BlockProblem {
  /** Where, as a path into the document: "blocks[2].href", "subject", or "data.name" for the data. */
  path: string;
  message: string;
}

/** A document or its data that can't be rendered: each problem, with its path. The message names the first. */
export class BlocksError extends Error {
  readonly path: string;
  readonly problems: BlockProblem[];
  constructor(problems: BlockProblem[]) {
    const [first] = problems;
    super(`${first!.path} ${first!.message}${problems.length > 1 ? ` (and ${problems.length - 1} more)` : ""}`);
    this.name = "BlocksError";
    this.path = first!.path;
    this.problems = problems;
  }
}

/** The limits a document is held to: a few screens of an email, well under Gmail's 102 KB clip. */
export const blockLimits = {
  blocks: 60,
  subject: 200,
  preheader: 300,
  /** A text or callout block's text. */
  text: 5000,
  /** Any other string: a heading, a label, a URL, alt text. */
  string: 2000,
  /** The column is 600 px with 24 px each side. */
  imageWidth: 552,
  imageHeight: 2000,
  dataKeys: 100,
};

const fields: Record<BlockType, Record<string, Field>> = {
  header: { align: { kind: "enum", values: ["left", "center"] } },
  heading: { text: { kind: "string", required: true }, level: { kind: "enum", values: [1, 2] } },
  text: {
    text: { kind: "string", required: true, multiline: true },
    tone: { kind: "enum", values: ["default", "muted"] },
    size: { kind: "enum", values: ["body", "small"] },
  },
  button: {
    text: { kind: "string", required: true },
    href: { kind: "url", required: true },
    variant: { kind: "enum", values: ["default", "outline", "secondary"] },
  },
  image: {
    src: { kind: "image", required: true },
    width: { kind: "int", required: true, max: blockLimits.imageWidth },
    height: { kind: "int", required: true, max: blockLimits.imageHeight },
    alt: { kind: "string", required: true },
    href: { kind: "url" },
    align: { kind: "enum", values: ["left", "center"] },
  },
  callout: {
    title: { kind: "string", required: true },
    text: { kind: "string", multiline: true },
    variant: { kind: "enum", values: ["info", "caution", "destructive"] },
  },
  code: { text: { kind: "string", required: true } },
  divider: {},
  footer: { text: { kind: "string", required: true, multiline: true } },
};

/** Every block type, in the order a builder offers them. */
export const blockTypes = Object.keys(fields) as BlockType[];

type Field =
  | { kind: "string"; required?: boolean; multiline?: boolean }
  | { kind: "url"; required?: boolean }
  | { kind: "image"; required?: boolean }
  | { kind: "int"; required?: boolean; max: number }
  | { kind: "enum"; values: (string | number)[] };

const DOCUMENT = ["schema", "subject", "preheader", "theme", "lang", "dir", "blocks", "sample"];
const PLACEHOLDER = /\{\{\s*([A-Za-z_][A-Za-z0-9_-]*)\s*\}\}/g;
const LINK = /\[([^\]\n]+)\]\(([^()\s]+)\)/g;
// Control characters but tab and, where text may break lines, newline.
const CONTROL = /[\0-\x08\x0b-\x1f\x7f]/;
const CONTROL_LINE = /[\0-\x08\x0a-\x1f\x7f]/;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const quote = (v: unknown) => JSON.stringify(v);

/** Each problem with a document, as {path, message}: none means renderBlocks() can draw it, given data for each of its
 * placeholders. A URL that holds a placeholder is checked once it's filled in. */
export function validateBlocks(doc: unknown): BlockProblem[] {
  const problems: BlockProblem[] = [];
  const problem = (path: string, message: string) => problems.push({ path, message });
  if (!isObject(doc)) return [{ path: "(document)", message: "must be a JSON object" }];
  for (const key of Object.keys(doc)) {
    if (!DOCUMENT.includes(key)) problem(key, `is not a field of a block document (they are: ${DOCUMENT.join(", ")})`);
  }
  if (doc.schema !== blocksSchema) problem("schema", `must be ${quote(blocksSchema)}`);
  checkString(problem, "subject", doc.subject, { required: true, max: blockLimits.subject });
  checkString(problem, "preheader", doc.preheader, { max: blockLimits.preheader });
  if (doc.theme !== undefined && doc.theme !== "angle") problem("theme", 'must be "angle": a client\'s theme is given when sending');
  if (doc.lang !== undefined && (typeof doc.lang !== "string" || !/^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/.test(doc.lang))) {
    problem("lang", `must be a language tag like "en" or "pt-BR", not ${quote(doc.lang)}`);
  }
  if (doc.dir !== undefined && doc.dir !== "ltr" && doc.dir !== "rtl") problem("dir", 'must be "ltr" or "rtl"');
  if (doc.sample !== undefined) problems.push(...checkData(doc.sample, "sample"));

  const blocks = doc.blocks;
  if (!Array.isArray(blocks)) {
    problem("blocks", "must be a list of blocks");
    return problems;
  }
  if (blocks.length > blockLimits.blocks) problem("blocks", `has ${blocks.length} blocks; at most ${blockLimits.blocks}`);
  let body = 0;
  let h1 = 0;
  let headings = 0;
  blocks.forEach((block, i) => {
    const at = `blocks[${i}]`;
    if (!isObject(block)) return problem(at, "must be an object with a type");
    const type = block.type;
    if (typeof type !== "string" || !Object.hasOwn(fields, type)) {
      return problem(`${at}.type`, `must be one of ${blockTypes.join(", ")}, not ${quote(type)}`);
    }
    const spec = fields[type as BlockType];
    for (const key of Object.keys(block)) {
      if (key !== "type" && !Object.hasOwn(spec, key)) {
        const known = Object.keys(spec);
        problem(`${at}.${key}`, `is not a field of a ${type} block${known.length ? ` (they are: ${known.join(", ")})` : ""}`);
      }
    }
    for (const [key, field] of Object.entries(spec)) checkField(problem, `${at}.${key}`, block[key], field);
    if (type === "header" && i !== 0) problem(at, "is a header: it goes first, once");
    if (type === "footer" && i !== blocks.length - 1) problem(at, "is a footer: it goes last, once");
    if (type !== "header" && type !== "footer") body++;
    if (type === "heading") {
      const level = block.level ?? (headings === 0 ? 1 : 2);
      if (level === 1 && ++h1 > 1) problem(`${at}.level`, "is 1, and an email has one level-1 heading: make it 2");
      headings++;
    }
  });
  if (body === 0) problem("blocks", "needs a block besides the header and footer");
  return problems;
}

function checkString(
  problem: (path: string, message: string) => void,
  path: string,
  value: unknown,
  { required = false, max = blockLimits.string, multiline = false } = {},
): value is string {
  // Only a field left out is absent: null is a value, and not a string (the JSON Schema says the same).
  if (value === undefined || (value === null && required)) {
    if (required) problem(path, "is required");
    return false;
  }
  if (value === null) return problem(path, "must be a string: leave the field out to have none"), false;
  if (typeof value !== "string") return problem(path, "must be a string"), false;
  if (required && !value.trim()) return problem(path, "is empty"), false;
  if (value.length > max) return problem(path, `is ${value.length} characters; at most ${max}`), false;
  if ((multiline ? CONTROL : CONTROL_LINE).test(value)) {
    return problem(path, multiline ? "has a control character" : "has a line break or a control character"), false;
  }
  for (const [match] of value.matchAll(/\{\{[^}]*\}?\}?/g)) {
    if (!new RegExp(`^${PLACEHOLDER.source}$`).test(match)) {
      return problem(path, `has ${quote(match)}: a placeholder is {{name}}, letters, digits, _ and -`), false;
    }
  }
  return true;
}

function checkField(problem: (path: string, message: string) => void, path: string, value: unknown, field: Field) {
  if (field.kind === "enum") {
    if (value !== undefined && !field.values.includes(value as string | number)) {
      problem(path, `must be one of ${field.values.map(quote).join(", ")}, not ${quote(value)}`);
    }
    return;
  }
  if (field.kind === "int") {
    if (value === undefined && !field.required) return;
    if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > field.max) {
      problem(path, `must be a whole number of px, 1 to ${field.max}`);
    }
    return;
  }
  const multiline = field.kind === "string" && field.multiline;
  const max = multiline ? blockLimits.text : blockLimits.string;
  if (!checkString(problem, path, value, { required: field.required, max, multiline })) return;
  const text = value as string;
  if (multiline) {
    for (const [, , href] of text.matchAll(LINK)) {
      if (!hasPlaceholder(href!)) checkUrl(problem, path, href!, "link");
    }
  } else if (field.kind === "url" && !hasPlaceholder(text)) {
    checkUrl(problem, path, text, "link");
  } else if (field.kind === "image" && !hasPlaceholder(text)) {
    checkUrl(problem, path, text, "image");
  }
}

const hasPlaceholder = (s: string) => new RegExp(PLACEHOLDER.source).test(s);

/** A link is https, http or mailto; an image https PNG or JPEG (Gmail and Outlook show no SVG, Gmail no data: URI). */
function checkUrl(problem: (path: string, message: string) => void, path: string, value: string, kind: "link" | "image") {
  let url: URL | undefined;
  try {
    url = new URL(value);
  } catch {
    url = undefined;
  }
  if (kind === "link") {
    const ok = url && (url.protocol === "mailto:" ? url.pathname.includes("@") : /^https?:$/.test(url.protocol) && url.hostname);
    if (!ok) problem(path, `must be an https, http or mailto URL, not ${quote(value)}`);
    return;
  }
  if (!url || url.protocol !== "https:" || !url.hostname) return problem(path, `must be an https URL, not ${quote(value)}`);
  if (!/\.(png|jpe?g)$/i.test(url.pathname)) {
    problem(path, `must be a PNG or JPEG (a path ending .png, .jpg or .jpeg), not ${quote(value)}: no client shows SVG reliably`);
  }
}

/** The problems with the values placeholders are filled from. */
function checkData(data: unknown, path: string): BlockProblem[] {
  const problems: BlockProblem[] = [];
  if (data === undefined) return problems;
  if (!isObject(data)) return [{ path, message: "must be an object of name: text" }];
  const keys = Object.keys(data);
  if (keys.length > blockLimits.dataKeys) problems.push({ path, message: `has ${keys.length} entries; at most ${blockLimits.dataKeys}` });
  for (const key of keys) {
    const value = data[key];
    if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key)) {
      problems.push({ path: `${path}.${key}`, message: "is not a placeholder name: letters, digits, _ and -" });
    } else if (typeof value === "number" ? !Number.isFinite(value) : typeof value !== "string") {
      problems.push({ path: `${path}.${key}`, message: "must be text or a number" });
    } else if (typeof value === "string" && value.length > blockLimits.string) {
      problems.push({ path: `${path}.${key}`, message: `is ${value.length} characters; at most ${blockLimits.string}` });
    } else if (typeof value === "string" && CONTROL_LINE.test(value)) {
      problems.push({ path: `${path}.${key}`, message: "has a line break or a control character" });
    }
  }
  return problems;
}

/** Every placeholder a document uses, in order of first use: the data it needs. */
export function blockPlaceholders(doc: BlockDocument): string[] {
  const names = new Set<string>();
  const walk = (value: unknown) => {
    if (typeof value === "string") for (const [, name] of value.matchAll(PLACEHOLDER)) names.add(name!);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (isObject(value)) for (const [k, v] of Object.entries(value)) if (k !== "sample") walk(v);
  };
  walk({ subject: doc.subject, preheader: doc.preheader, blocks: doc.blocks });
  return [...names];
}

/** Draws a block document, its placeholders filled from data, in a theme: the theme given, else the document's, else
 * Angle's. Throws a BlocksError, naming each problem's path, for a document validateBlocks() faults, a placeholder
 * data has no value for (`data.name`), or a URL that isn't one once filled in. */
export async function renderBlocks(doc: unknown, data: unknown = {}, theme?: EmailTheme): Promise<RenderedEmail> {
  const problems = [...validateBlocks(doc), ...checkData(data, "data")];
  if (problems.length) throw new BlocksError(problems);
  const document = doc as BlockDocument;
  const fill = filler((data ?? {}) as BlockData);
  const subject = fill("subject", document.subject);
  const preheader = fill("preheader", document.preheader ?? "");
  const blocks = document.blocks.map((block, i) => fillBlock(block, `blocks[${i}]`, fill));
  if (fill.problems.length) throw new BlocksError(fill.problems);
  const element = (
    <BlockEmail
      theme={theme ?? angleTheme}
      subject={subject}
      preheader={preheader}
      lang={document.lang}
      dir={document.dir}
      blocks={blocks}
    />
  );
  const email = await renderElement(element, subject, preheader);
  // A skipped image or divider leaves its blank lines behind: one blank line between blocks is enough.
  return { ...email, text: email.text.replace(/\n{3,}/g, "\n\n") };
}

type Filler = ((path: string, text: string) => string) & { problems: BlockProblem[]; headings: number };

function filler(data: BlockData): Filler {
  const problems: BlockProblem[] = [];
  const fill = ((path: string, text: string) =>
    text.replace(PLACEHOLDER, (match, name: string) => {
      if (!Object.hasOwn(data, name)) {
        problems.push({ path, message: `has ${match}, and data has no ${quote(name)}` });
        return match;
      }
      return String(data[name]);
    })) as Filler;
  fill.problems = problems;
  fill.headings = 0;
  return fill;
}

/** Text as it is drawn: lines, and in them words and links, each filled in. */
type Inline = { text: string; href?: string }[][];

/** A block with its placeholders filled in, and its text parsed into lines and links. */
type Filled =
  | { type: "header"; align: "left" | "center" }
  | { type: "heading"; text: string; level: 1 | 2 }
  | { type: "text"; text: Inline; tone: "default" | "muted"; size: "body" | "small" }
  | { type: "button"; text: string; href: string; variant: "default" | "outline" | "secondary" }
  | { type: "image"; src: string; width: number; height: number; alt: string; href?: string; align: "left" | "center" }
  | { type: "callout"; title: string; text?: Inline; variant: "info" | "caution" | "destructive" }
  | { type: "code"; text: string }
  | { type: "divider" }
  | { type: "footer"; text: Inline };

function fillBlock(block: Block, at: string, fill: Filler): Filled {
  const url = (path: string, value: string, kind: "link" | "image") => {
    const filled = fill(path, value);
    if (filled !== value) checkUrl((p, message) => fill.problems.push({ path: p, message }), path, filled, kind);
    return filled;
  };
  // The document's own [words](url) are links; a value filled into the text is only ever text.
  const inline = (path: string, text: string): Inline =>
    text.split("\n").map((line) => {
      const parts: Inline[number] = [];
      let last = 0;
      for (const m of line.matchAll(LINK)) {
        if (m.index > last) parts.push({ text: fill(path, line.slice(last, m.index)) });
        parts.push({ text: fill(path, m[1]!), href: url(path, m[2]!, "link") });
        last = m.index + m[0].length;
      }
      if (last < line.length || !parts.length) parts.push({ text: fill(path, line.slice(last)) });
      return parts;
    });
  switch (block.type) {
    case "header":
      return { type: "header", align: block.align ?? "center" };
    case "heading": {
      // As validateBlocks() counts them: the first heading is the title unless the document says otherwise.
      const level = block.level ?? (fill.headings === 0 ? 1 : 2);
      fill.headings++;
      return { type: "heading", text: fill(`${at}.text`, block.text), level };
    }
    case "text":
      return { type: "text", text: inline(`${at}.text`, block.text), tone: block.tone ?? "default", size: block.size ?? "body" };
    case "button":
      return { type: "button", text: fill(`${at}.text`, block.text), href: url(`${at}.href`, block.href, "link"), variant: block.variant ?? "default" };
    case "image":
      return {
        type: "image",
        src: url(`${at}.src`, block.src, "image"),
        width: block.width,
        height: block.height,
        alt: fill(`${at}.alt`, block.alt),
        href: block.href === undefined ? undefined : url(`${at}.href`, block.href, "link"),
        align: block.align ?? "left",
      };
    case "callout":
      return {
        type: "callout",
        title: fill(`${at}.title`, block.title),
        text: block.text === undefined ? undefined : inline(`${at}.text`, block.text),
        variant: block.variant ?? "info",
      };
    case "code":
      return { type: "code", text: fill(`${at}.text`, block.text) };
    case "divider":
      return { type: "divider" };
    case "footer":
      return { type: "footer", text: inline(`${at}.text`, block.text) };
  }
}

/** The space above each block, after the one before it: the templates' rhythm. */
const space: Record<BlockType, string> = {
  header: "",
  heading: "mt-8",
  text: "mt-4",
  button: "mt-6",
  image: "mt-6",
  callout: "mt-8",
  code: "mt-3",
  divider: "mt-8",
  footer: "",
};

function BlockEmail({
  theme,
  subject,
  preheader,
  lang,
  dir,
  blocks,
}: {
  theme: EmailTheme;
  subject: string;
  preheader: string;
  lang?: string;
  dir?: "ltr" | "rtl";
  blocks: Filled[];
}) {
  const header = blocks[0]?.type === "header" ? blocks[0] : undefined;
  const footer = blocks.at(-1)?.type === "footer" ? (blocks.at(-1) as Extract<Filled, { type: "footer" }>) : undefined;
  const body = blocks.filter((b) => b.type !== "header" && b.type !== "footer");
  return (
    <EmailDocument tokens={theme.tokens} title={subject} preview={preheader || undefined} lang={lang} dir={dir}>
      {header && <LayoutHeader theme={theme} align={header.align} />}
      <EmailSection className={header ? "px-6 pb-8" : "px-6 pt-8 pb-8"}>
        {body.map((block, i) => {
          const before = body[i - 1];
          const className = i === 0 ? undefined : before?.type === "divider" ? "mt-8" : space[block.type];
          return <BlockElement key={i} block={block} className={className} />;
        })}
      </EmailSection>
      {footer && <LayoutFooter theme={theme} reason={<InlineText text={footer.text} />} />}
    </EmailDocument>
  );
}

function InlineText({ text }: { text: Inline }) {
  return (
    <>
      {text.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {line.map((part, j) =>
            part.href ? (
              <Link key={j} href={part.href}>
                {part.text}
              </Link>
            ) : (
              part.text
            ),
          )}
        </Fragment>
      ))}
    </>
  );
}

function BlockElement({ block, className }: { block: Filled; className?: string }): ReactElement | null {
  switch (block.type) {
    case "heading":
      return (
        <Heading variant={block.level === 1 ? "title" : "headline"} className={className}>
          {block.text}
        </Heading>
      );
    case "text":
      return (
        <Text variant={block.size === "small" ? "footnote" : "body"} tone={block.tone} className={className}>
          <InlineText text={block.text} />
        </Text>
      );
    case "button":
      return (
        <Button href={block.href} variant={block.variant} className={className}>
          {block.text}
        </Button>
      );
    case "image":
      return (
        <Image
          src={block.src}
          width={block.width}
          height={block.height}
          alt={block.alt}
          href={block.href}
          align={block.align}
          className={className}
        />
      );
    case "callout":
      return (
        <Callout title={block.title} variant={block.variant} className={className}>
          {block.text && <InlineText text={block.text} />}
        </Callout>
      );
    case "code":
      return <Code className={className}>{block.text}</Code>;
    case "divider":
      return <Divider className={className} />;
    default:
      return null;
  }
}

/** The saved block templates, by name: each templates/<name>.json in this package, a block document checked when the
 * package loads. The relay sends one as `template: "<name>"`, as it sends a code template. */
export const blockTemplates: Readonly<Record<string, BlockDocument>> = loadTemplates(new URL("../templates/", import.meta.url));

function loadTemplates(dir: URL): Record<string, BlockDocument> {
  const out: Record<string, BlockDocument> = {};
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const name = file.slice(0, -".json".length);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) throw new Error(`@angleos/email: templates/${file}: a name is lowercase words joined by -`);
    const doc: unknown = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    const problems = validateBlocks(doc);
    if (problems.length) throw new Error(`@angleos/email: templates/${file}: ${new BlocksError(problems).message}`);
    out[name] = Object.freeze(doc as BlockDocument);
  }
  return out;
}
