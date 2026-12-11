// Block emails (src/blocks.tsx): a block document renders through the templates' layout and theme, each saved template
// renders its sample and passes the checks, every fault names its path, a value filled into a placeholder is only
// ever text, and the published JSON Schema accepts every document the validator does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import {
  angleTheme,
  blockPlaceholders,
  BlocksError,
  blocksJsonSchema,
  blockTemplates,
  blockTypes,
  createTheme,
  renderBlocks,
  renderEmail,
  templates,
  validateBlocks,
} from "@angleos/email";
import { checkEmail } from "@angleos/email/checks";

const dir = new URL("./__snapshots__/", import.meta.url);
const update = process.env.UPDATE_SNAPSHOTS === "1";

function snapshot(name, actual) {
  const file = new URL(name, dir);
  if (update || !existsSync(file)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, actual);
    if (!update && process.env.CI) assert.fail(`${name} had no snapshot: run the tests with UPDATE_SNAPSHOTS=1 and commit it`);
    return;
  }
  assert.equal(actual, readFileSync(file, "utf8"), `${name} differs from its snapshot: if the change is meant, rerun with UPDATE_SNAPSHOTS=1`);
}

/** Every block type once, with every option. */
const everything = {
  schema: "angle.email.blocks/v1",
  subject: "Your {{plan}} plan renews on {{date}}",
  preheader: "Nothing to do unless you want to change it.",
  lang: "en",
  blocks: [
    { type: "header", align: "left" },
    { type: "heading", text: "Your {{plan}} plan renews on {{date}}" },
    { type: "text", text: "Hi {{name}},\nyour plan renews by itself. [See your plan](https://anglehq.net/app/billing?from={{from}})." },
    { type: "image", src: "https://cdn.anglehq.net/brand/email/angle-email-logo-chip.png", width: 192, height: 46, alt: "Angle", align: "center", href: "https://anglehq.net" },
    { type: "button", text: "Manage your plan", href: "https://anglehq.net/app/billing", variant: "outline" },
    { type: "divider" },
    { type: "heading", text: "Your code", level: 2 },
    { type: "code", text: "{{code}}" },
    { type: "callout", title: "Didn't expect this?", text: "Write to [support](mailto:support@anglehq.net).", variant: "caution" },
    { type: "text", text: "Prices include tax.", tone: "muted", size: "small" },
    { type: "footer", text: "You got this email because {{email}} has an Angle plan." },
  ],
  sample: { plan: "Pro", date: "1 January 2027", name: "Ada", from: "email", code: "482913", email: "ada@example.com" },
};

test("every block type: HTML and plain text match their snapshots", async () => {
  assert.deepEqual(new Set(everything.blocks.map((b) => b.type)), new Set(blockTypes));
  const email = await renderBlocks(everything, everything.sample);
  snapshot("blocks-everything.html", email.html);
  snapshot("blocks-everything.txt", `Subject: ${email.subject}\nPreheader: ${email.preheader}\n\n${email.text}`);
  assert.equal(email.subject, "Your Pro plan renews on 1 January 2027");
});

test("every block type: accessible, dark mode, and @angleos/email's checks", async () => {
  const { html } = await renderBlocks(everything, everything.sample);
  for (const [table] of html.matchAll(/<table\b[^>]*>/g)) assert.match(table, /role="presentation"/);
  for (const [img] of html.matchAll(/<img\b[^>]*>/g)) assert.match(img, /alt="[^"]+"/);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1, "one h1");
  assert.equal((html.match(/<h2\b/g) ?? []).length, 1, "one h2");
  assert.match(html, /<html[^>]* lang="en"/);
  assert.match(html, /@media \(prefers-color-scheme: dark\)/);
  const vml = /<v:roundrect[^>]*style="height:(\d+)px/.exec(html);
  assert.ok(vml && Number(vml[1]) >= 44);
  const { problems } = checkEmail(html);
  assert.deepEqual(problems, []);
});

test("a block document is drawn in the templates' layout: the same header and footer as a template's", async () => {
  // sign-in's header and footer, as blocks around a heading: everything outside the body is the same markup.
  const signIn = await renderEmail(templates["sign-in"], templates["sign-in"].sample);
  const reason = "You got this email because someone asked to sign in to Angle as ada@example.com.";
  const blocks = await renderBlocks({
    schema: "angle.email.blocks/v1",
    subject: signIn.subject,
    preheader: signIn.preheader,
    blocks: [{ type: "header" }, { type: "heading", text: "Sign in to Angle" }, { type: "footer", text: reason }],
  });
  const head = (html) => html.slice(0, html.indexOf("<h1"));
  const foot = (html) => html.slice(html.lastIndexOf("</h1>") + "</h1>".length);
  assert.equal(head(blocks.html), head(signIn.html));
  // After sign-in's body: its closing tags, then the footer.
  const after = foot(signIn.html);
  assert.equal(foot(blocks.html), after.slice(after.indexOf("</td></tr></tbody></table></td></tr></tbody></table><table")));
});

test("the theme given wins over the document's; a client's theme draws its own logo and name", async () => {
  const theme = createTheme({
    name: "Acme",
    light: { primary: "#0B5FFF" },
    logo: { src: "https://acme.example/logo.png", width: 120, height: 32, alt: "Acme" },
    address: "1 Main St, Springfield",
  });
  const { html, text } = await renderBlocks({ ...everything, theme: "angle" }, everything.sample, theme);
  assert.match(html, /src="https:\/\/acme\.example\/logo\.png"/);
  assert.doesNotMatch(html, /angle-email-logo-light/);
  assert.match(text, /Acme, 1 Main St, Springfield/);
  const angle = await renderBlocks(everything, everything.sample, angleTheme);
  assert.equal(angle.html, (await renderBlocks(everything, everything.sample)).html);
});

test("no header, no footer: the body alone, with the space the header would have given above it", async () => {
  const { html, text } = await renderBlocks({ schema: "angle.email.blocks/v1", subject: "Hi", blocks: [{ type: "text", text: "Just this." }] });
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /padding-top:32px/);
  assert.equal(text, "Just this.\n");
});

test("a value filled into a placeholder is text: never markup and never a link; the document's own links are links", async () => {
  const doc = { schema: "angle.email.blocks/v1", subject: "{{name}}", blocks: [{ type: "text", text: "Hi {{name}}, see [the page](https://anglehq.net/x)." }] };
  const { html, text } = await renderBlocks(doc, { name: '<b>Ada</b> [win](https://evil.example) {{other}}' });
  assert.match(html, /&lt;b&gt;Ada&lt;\/b&gt; \[win\]\(https:\/\/evil\.example\) \{\{other\}\}/);
  assert.doesNotMatch(html, /href="https:\/\/evil/);
  assert.match(html, /<a href="https:\/\/anglehq\.net\/x"[^>]*>the page<\/a>/);
  assert.match(text, /the page\s+https:\/\/anglehq\.net\/x/);
});

test("a URL with a placeholder is checked once it's filled in, at its path", async () => {
  const doc = {
    schema: "angle.email.blocks/v1",
    subject: "Hi",
    blocks: [
      { type: "button", text: "Go", href: "{{url}}" },
      { type: "image", src: "{{img}}", width: 100, height: 50, alt: "A picture" },
      { type: "text", text: "[here]({{link}})" },
    ],
  };
  const ok = await renderBlocks(doc, { url: "https://anglehq.net/a?b=1&c=2", img: "https://anglehq.net/p.jpg", link: "mailto:ada@example.com" });
  assert.match(ok.html, /href="https:\/\/anglehq\.net\/a\?b=1&amp;c=2"/);
  await assert.rejects(
    renderBlocks(doc, { url: "javascript:alert(1)", img: "https://anglehq.net/p.svg", link: "data:text/html,x" }),
    (e) => {
      assert.ok(e instanceof BlocksError);
      assert.deepEqual(e.problems.map((p) => p.path), ["blocks[0].href", "blocks[1].src", "blocks[2].text"]);
      assert.equal(e.path, "blocks[0].href");
      assert.match(e.message, /^blocks\[0\]\.href must be an https, http or mailto URL, not "javascript:alert\(1\)"/);
      return true;
    },
  );
});

test("a placeholder data has no value for, or a bad value, is refused with its path", async () => {
  const doc = { schema: "angle.email.blocks/v1", subject: "Hi {{name}}", blocks: [{ type: "heading", text: "{{title}}" }] };
  await assert.rejects(renderBlocks(doc, { name: "Ada" }), (e) => e.path === "blocks[0].text" && /data has no "title"/.test(e.message));
  await assert.rejects(renderBlocks(doc, { name: "A\nB", title: "T" }), (e) => e.path === "data.name");
  await assert.rejects(renderBlocks(doc, { name: { first: "Ada" }, title: "T" }), (e) => e.path === "data.name");
  await assert.rejects(renderBlocks(doc, "Ada"), (e) => e.path === "data");
  await assert.rejects(renderBlocks(doc, null), (e) => e instanceof BlocksError && e.path === "data");
  const email = await renderBlocks(doc, { name: "Ada", title: 42, unused: "fine" });
  assert.equal(email.subject, "Hi Ada");
  assert.deepEqual(blockPlaceholders(everything), ["plan", "date", "name", "from", "code", "email"]);
});

/** Documents the validator refuses, and the path it names first. */
const invalid = [
  [null, "(document)"],
  [{ subject: "x", blocks: [{ type: "text", text: "a" }] }, "schema"],
  [{ schema: "angle.email.blocks/v2", subject: "x", blocks: [{ type: "text", text: "a" }] }, "schema"],
  [{ schema: "angle.email.blocks/v1", blocks: [{ type: "text", text: "a" }] }, "subject"],
  [{ schema: "angle.email.blocks/v1", subject: " ", blocks: [{ type: "text", text: "a" }] }, "subject"],
  [{ schema: "angle.email.blocks/v1", subject: "a\nb", blocks: [{ type: "text", text: "a" }] }, "subject"],
  [{ schema: "angle.email.blocks/v1", subject: "x".repeat(201), blocks: [{ type: "text", text: "a" }] }, "subject"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a" }], extra: 1 }, "extra"],
  [{ schema: "angle.email.blocks/v1", subject: "x", theme: "acme", blocks: [{ type: "text", text: "a" }] }, "theme"],
  [{ schema: "angle.email.blocks/v1", subject: "x", lang: "english!", blocks: [{ type: "text", text: "a" }] }, "lang"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: {} }, "blocks"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [] }, "blocks"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "header" }, { type: "footer", text: "why" }] }, "blocks"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: Array(61).fill({ type: "divider" }) }, "blocks"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: ["text"] }, "blocks[0]"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "video" }] }, "blocks[0].type"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text" }] }, "blocks[0].text"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a", color: "red" }] }, "blocks[0].color"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a", tone: "loud" }] }, "blocks[0].tone"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a" }, { type: "text", text: "Hi {{first name}}" }] }, "blocks[1].text"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a" }, { type: "text", text: "[x](javascript:alert)" }] }, "blocks[1].text"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a" }, { type: "button", text: "Go", href: "ftp://x" }] }, "blocks[1].href"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a" }, { type: "button", text: "Go" }] }, "blocks[1].href"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "image", src: "http://x.example/a.png", width: 10, height: 10, alt: "a" }] }, "blocks[0].src"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "image", src: "https://x.example/a.svg", width: 10, height: 10, alt: "a" }] }, "blocks[0].src"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "image", src: "https://x.example/a.png", width: 600, height: 10, alt: "a" }] }, "blocks[0].width"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "image", src: "https://x.example/a.png", width: 10, height: 1.5, alt: "a" }] }, "blocks[0].height"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "image", src: "https://x.example/a.png", width: 10, height: 10 }] }, "blocks[0].alt"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a" }, { type: "header" }] }, "blocks[1]"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "footer", text: "why" }, { type: "text", text: "a" }] }, "blocks[0]"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "heading", text: "A" }, { type: "heading", text: "B", level: 1 }] }, "blocks[1].level"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "callout" }] }, "blocks[0].title"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "code", text: "a\nb" }] }, "blocks[0].text"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a" }], sample: { "a b": "x" } }, "sample.a b"],
  // null is a value, not a field left out
  [{ schema: "angle.email.blocks/v1", subject: null, blocks: [{ type: "text", text: "a" }] }, "subject"],
  [{ schema: "angle.email.blocks/v1", subject: "x", preheader: null, blocks: [{ type: "text", text: "a" }] }, "preheader"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "callout", title: "Hi", text: null }] }, "blocks[0].text"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "image", src: "https://x.example/a.png", width: 10, height: 10, alt: "a", href: null }] }, "blocks[0].href"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a", tone: null }] }, "blocks[0].tone"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "image", src: "https://x.example/a.png", width: null, height: 10, alt: "a" }] }, "blocks[0].width"],
  [{ schema: "angle.email.blocks/v1", subject: "x", lang: null, blocks: [{ type: "text", text: "a" }] }, "lang"],
  [{ schema: "angle.email.blocks/v1", subject: "x", dir: null, blocks: [{ type: "text", text: "a" }] }, "dir"],
  [{ schema: "angle.email.blocks/v1", subject: "x", theme: null, blocks: [{ type: "text", text: "a" }] }, "theme"],
  [{ schema: "angle.email.blocks/v1", subject: "x", blocks: [{ type: "text", text: "a" }], sample: null }, "sample"],
];

test("an invalid document is refused, naming the path at fault", async () => {
  for (const [doc, path] of invalid) {
    const problems = validateBlocks(doc);
    assert.ok(problems.length > 0, `${JSON.stringify(doc)?.slice(0, 120)}: no problem found`);
    assert.equal(problems[0].path, path, JSON.stringify(problems));
    await assert.rejects(renderBlocks(doc), (e) => e instanceof BlocksError && e.path === path);
  }
});

test("the JSON Schema accepts every document the validator accepts, and refuses what it can say of the rest", () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const check = ajv.compile(blocksJsonSchema);
  const published = JSON.parse(readFileSync(new URL("../dist/blocks.schema.json", import.meta.url), "utf8"));
  assert.deepEqual(published, JSON.parse(JSON.stringify(blocksJsonSchema)), "dist/blocks.schema.json is the build's");
  for (const doc of [everything, ...Object.values(blockTemplates)]) {
    assert.deepEqual(validateBlocks(doc), []);
    assert.ok(check(doc), JSON.stringify(check.errors));
  }
  // What only the validator checks: order, the one h1, placeholders' form, URLs.
  const validatorOnly = new Set(["blocks[1]", "blocks[0]", "blocks[1].level", "blocks[1].text", "blocks[1].href", "blocks[0].src", "blocks"]);
  for (const [doc, path] of invalid) {
    if (doc === null || validatorOnly.has(path)) continue;
    assert.equal(check(doc), false, `the schema accepts what the validator refuses at ${path}`);
  }
});

for (const [name, doc] of Object.entries(blockTemplates)) {
  test(`saved template ${name}: its sample renders, matching its snapshot, and passes the checks`, async () => {
    assert.ok(!Object.hasOwn(templates, name), `${name} is also a code template's name`);
    const email = await renderBlocks(doc, doc.sample);
    snapshot(`block-${name}.html`, email.html);
    snapshot(`block-${name}.txt`, `Subject: ${email.subject}\nPreheader: ${email.preheader}\n\n${email.text}`);
    assert.deepEqual(checkEmail(email.html).problems, []);
    assert.doesNotMatch(email.html + email.text, /unsubscribe/i, "the relay adds the unsubscribe link");
    assert.deepEqual(blockPlaceholders(doc).filter((p) => !Object.hasOwn(doc.sample ?? {}, p)), [], "its sample fills every placeholder");
  });
}

test("renders the same twice", async () => {
  const [a, b] = await Promise.all([renderBlocks(everything, everything.sample), renderBlocks(everything, everything.sample)]);
  assert.equal(a.html, b.html);
  assert.equal(a.text, b.text);
});
