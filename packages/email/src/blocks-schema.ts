// angle.email.blocks/v1 as JSON Schema (draft 2020-12), for editors and CI to check a block document without this
// package. The build writes it to dist/blocks.schema.json (`@angleos/email/blocks.schema.json`). It says what JSON
// Schema can: the fields, their types and limits. validateBlocks() also checks what it can't: the header goes first and
// the footer last, an email has one level-1 heading, a placeholder is well formed, and a URL is one.
import { blockLimits, blocksSchema } from "./blocks.js";

// A line: no line break or other control character but tab. Text a line break may be in: no control character but tab
// and newline.
const LINE = "[^\\u0000-\\u0008\\u000a-\\u001f\\u007f]*";
const LINES = "[^\\u0000-\\u0008\\u000b-\\u001f\\u007f]*";
const text = (max: number = blockLimits.string, chars = LINE) => ({ type: "string", minLength: 1, maxLength: max, pattern: `^${chars}\\S${chars}$` });
const lines = (max: number = blockLimits.text) => text(max, LINES);
const url = { type: "string", minLength: 1, maxLength: blockLimits.string, pattern: `^${LINE}$` };
const block = (type: string, properties: Record<string, object> = {}, required: string[] = [], description?: string) => ({
  type: "object",
  ...(description ? { description } : {}),
  properties: { type: { const: type }, ...properties },
  required: ["type", ...required],
  additionalProperties: false,
});
const data = {
  type: "object",
  maxProperties: blockLimits.dataKeys,
  propertyNames: { pattern: "^[A-Za-z_][A-Za-z0-9_-]*$" },
  additionalProperties: { anyOf: [{ type: "string", maxLength: blockLimits.string, pattern: `^${LINE}$` }, { type: "number" }] },
};

export const blocksJsonSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://packages.anglehq.net/@angleos/email/blocks.schema.json",
  title: "Angle block email",
  description: `${blocksSchema}: an email as an ordered list of blocks, rendered by @angleos/email's renderBlocks(). Text may hold {{placeholders}}, filled from data.`,
  type: "object",
  properties: {
    schema: { const: blocksSchema },
    subject: text(blockLimits.subject),
    preheader: { type: "string", maxLength: blockLimits.preheader, pattern: `^${LINE}$` },
    theme: { const: "angle" },
    lang: { type: "string", pattern: "^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$" },
    dir: { enum: ["ltr", "rtl"] },
    sample: { ...data, description: "Data to preview it with; not used to send." },
    blocks: {
      type: "array",
      maxItems: blockLimits.blocks,
      items: {
        oneOf: [
          block("header", { align: { enum: ["left", "center"] } }, [], "The theme's logo. First, if there is one."),
          block("heading", { text: text(), level: { enum: [1, 2] } }, ["text"]),
          block(
            "text",
            { text: lines(), tone: { enum: ["default", "muted"] }, size: { enum: ["body", "small"] } },
            ["text"],
            "A paragraph: a line break is a line break, and [words](https://…) is a link.",
          ),
          block("button", { text: text(), href: url, variant: { enum: ["default", "outline", "secondary"] } }, ["text", "href"]),
          block(
            "image",
            {
              src: { ...url, description: "https, PNG or JPEG, at twice the size it shows at." },
              width: { type: "integer", minimum: 1, maximum: blockLimits.imageWidth },
              height: { type: "integer", minimum: 1, maximum: blockLimits.imageHeight },
              alt: text(),
              href: url,
              align: { enum: ["left", "center"] },
            },
            ["src", "width", "height", "alt"],
          ),
          block("callout", { title: text(), text: { type: "string", maxLength: blockLimits.text, pattern: `^${LINES}$` }, variant: { enum: ["info", "caution", "destructive"] } }, ["title"]),
          block("code", { text: text() }, ["text"]),
          block("divider"),
          block("footer", { text: lines() }, ["text"], "Why the reader got the email. Last, if there is one."),
        ],
      },
    },
  },
  required: ["schema", "subject", "blocks"],
  additionalProperties: false,
} as const;
