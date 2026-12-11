// /llms.txt and /llms-full.txt (llmstxt.org): a site's summary for language models, as Markdown. The builders write
// what Lighthouse's `llms-txt` audit passes (core/audits/agentic/llms-txt.js, Lighthouse 13.8), and throw when their
// output wouldn't: an H1, at least one Markdown link, 50 characters or more. checkLlmsTxt() runs the same rules on a
// served response, where the status and content type count too.

/** A problem list with the file it's about; what every builder and assert in @angleos/ui/agent throws. */
export class AgentFileError extends Error {
  readonly file: string;
  readonly problems: readonly string[];
  constructor(file: string, problems: readonly string[]) {
    super(`${file}: ${problems.join(" ")}`);
    this.name = "AgentFileError";
    this.file = file;
    this.problems = problems;
  }
}

export const LLMS_TXT_PATH = "/llms.txt";
export const LLMS_FULL_TXT_PATH = "/llms-full.txt";
/** Not HTML, which is what the audit asks; UTF-8, so punctuation outside ASCII arrives intact. */
export const LLMS_TXT_CONTENT_TYPE = "text/plain; charset=utf-8";

export interface LlmsLink {
  title: string;
  /** Absolute, or a path resolved against the input's `baseUrl`. */
  url: string;
  /** After the link, as `: description`. */
  description?: string;
}

export interface LlmsSection {
  /** An H2. */
  title: string;
  links: readonly LlmsLink[];
}

export interface LlmsTxtInput {
  /** The site or product's name: the H1. */
  name: string;
  /** One or two sentences: the blockquote under the H1. */
  summary: string;
  /** Paragraphs between the summary and the first section. */
  details?: string | readonly string[];
  sections: readonly LlmsSection[];
  /** Links a model can skip when its context is short: llmstxt.org's `## Optional` section, written last. */
  optional?: readonly LlmsLink[];
  /** The origin relative URLs resolve against, e.g. `https://example.com`. llms.txt is read off-site, so use one. */
  baseUrl?: string;
}

export interface LlmsFullSection {
  /** An H2, or H3 and below when nested. */
  title: string;
  /** Markdown paragraphs. */
  body?: string | readonly string[];
  links?: readonly LlmsLink[];
  sections?: readonly LlmsFullSection[];
}

export interface LlmsFullTxtInput {
  name: string;
  summary: string;
  /** The page or site the text is a copy of, linked under the summary. */
  url: string;
  details?: string | readonly string[];
  sections: readonly LlmsFullSection[];
  baseUrl?: string;
}

const oneLine = (text: string) => text.replace(/\s*[\r\n]+\s*/g, " ").trim();
const paragraphs = (text: string | readonly string[] | undefined) => (typeof text === "string" ? [text] : (text ?? []));
const resolve = (url: string, baseUrl?: string) => (baseUrl ? new URL(url, baseUrl).href : url);

/** `[text](url)`, with brackets in the text escaped and the URL's spaces and parentheses percent-encoded. */
export function markdownLink(text: string, url: string): string {
  const label = oneLine(text).replace(/[[\]\\]/g, "\\$&");
  const href = url.trim().replace(/[\s()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
  return `[${label}](${href})`;
}

const item = (link: LlmsLink, baseUrl?: string) =>
  `- ${markdownLink(link.title, resolve(link.url, baseUrl))}${link.description ? `: ${oneLine(link.description)}` : ""}`;

const quote = (text: string) =>
  text
    .trim()
    .split(/\r?\n/)
    .map((line) => (line.trim() ? `> ${line.trim()}` : ">"))
    .join("\n");

function blocks(parts: readonly (string | false | undefined)[]) {
  return `${parts.filter((p): p is string => Boolean(p && p.trim())).join("\n\n")}\n`;
}

/** /llms.txt from a site's name, summary and link sections; throws AgentFileError if the result fails the audit. */
export function buildLlmsTxt(input: LlmsTxtInput): string {
  const section = (title: string, links: readonly LlmsLink[]) =>
    links.length > 0 && `## ${oneLine(title)}\n\n${links.map((l) => item(l, input.baseUrl)).join("\n")}`;
  const text = blocks([
    `# ${oneLine(input.name)}`,
    quote(input.summary),
    ...paragraphs(input.details),
    ...input.sections.map((s) => section(s.title, s.links)),
    section("Optional", input.optional ?? []),
  ]);
  assertLlmsTxt(text, LLMS_TXT_PATH);
  return text;
}

/** /llms-full.txt: the site's whole text as Markdown, under the same H1 and summary; throws like buildLlmsTxt. */
export function buildLlmsFullTxt(input: LlmsFullTxtInput): string {
  const section = (s: LlmsFullSection, level: number): string[] => [
    `${"#".repeat(Math.min(level, 6))} ${oneLine(s.title)}`,
    ...paragraphs(s.body),
    s.links?.length ? s.links.map((l) => item(l, input.baseUrl)).join("\n") : "",
    ...(s.sections ?? []).flatMap((child) => section(child, level + 1)),
  ];
  const url = resolve(input.url, input.baseUrl);
  const text = blocks([
    `# ${oneLine(input.name)}`,
    quote(input.summary),
    `Source: ${markdownLink(url, url)}`,
    ...paragraphs(input.details),
    ...input.sections.flatMap((s) => section(s, 2)),
  ]);
  assertLlmsTxt(text, LLMS_FULL_TXT_PATH);
  return text;
}

/** A served llms.txt: its body, and the response's status and Content-Type when there was one. */
export interface LlmsTxtResponse {
  body: string;
  status?: number;
  contentType?: string;
}

// The audit's own tests (llms-txt.js): a page that starts like an HTML document, or HTML-ish tags under an HTML
// content type, is a fallback page; an H1 is `# ` at a line's start; a link is `[text](url)` on one line.
const HTML_DOCUMENT = /^\s*<(!doctype\s+html|html)\b/i;
const HTML_START_TAG = /^\s*<(!doctype|html|head|body|meta|title|script|style|link)\b/i;
const H1 = /^[^\S\r\n]*#[^\S\r\n]+.+/m;
const LINK = /\[[^[\]\r\n]+\]\([^)\r\n]+\)/;

/**
 * What stops an llms.txt passing Lighthouse's `llms-txt` audit; empty when it passes. A 4xx is reported too: the
 * audit calls that "not applicable", which means the site has no llms.txt at all.
 */
export function checkLlmsTxt(file: string | LlmsTxtResponse): string[] {
  const { body, status, contentType = "" } = typeof file === "string" ? { body: file } : file;
  if (status !== undefined) {
    if (status >= 500 || status === 429) return [`HTTP ${status}: the audit fails a server error or rate limit.`];
    if (status >= 400) return [`HTTP ${status}: the audit reads a 4xx as no llms.txt.`];
  }
  if (HTML_DOCUMENT.test(body) || (/html/i.test(contentType) && HTML_START_TAG.test(body)))
    return ["It's an HTML page, not Markdown: the server likely sent a fallback page because the file is missing."];
  const problems: string[] = [];
  if (!H1.test(body)) problems.push("No H1 (a line starting `# `).");
  if (!LINK.test(body)) problems.push("No Markdown link (`[text](url)`).");
  if (body.length < 50) problems.push(`${body.length} characters; the audit wants 50 or more.`);
  return problems;
}

/** Throws AgentFileError with checkLlmsTxt's problems, if it has any. */
export function assertLlmsTxt(file: string | LlmsTxtResponse, name = LLMS_TXT_PATH): void {
  const problems = checkLlmsTxt(file);
  if (problems.length > 0) throw new AgentFileError(name, problems);
}
