// Each template renders to HTML and plain text, matching its snapshot in tests/__snapshots__. When a change to a
// template or to @angleos/ui is meant to change an email, look at the diff and rerun with UPDATE_SNAPSHOTS=1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { angleTheme, createTheme, renderEmail, templates } from "@angleos/email";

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

for (const [name, template] of Object.entries(templates)) {
  test(`${name}: HTML and plain text match their snapshots`, async () => {
    const email = await renderEmail(template, template.sample);
    snapshot(`${name}.html`, email.html);
    snapshot(`${name}.txt`, `Subject: ${email.subject}\nPreheader: ${email.preheader}\n\n${email.text}`);
  });

  test(`${name}: renders the same twice`, async () => {
    const [a, b] = await Promise.all([renderEmail(template, template.sample), renderEmail(template, template.sample)]);
    assert.equal(a.html, b.html);
  });

  test(`${name}: accessible: lang, presentation tables, alt text, 16 px body text, 44 px button`, async () => {
    const { html } = await renderEmail(template, { ...template.sample, lang: "en-GB" });
    assert.match(html, /<html[^>]* lang="en-GB"/);
    assert.match(html, /<html[^>]* dir="ltr"/);
    for (const [table] of html.matchAll(/<table\b[^>]*>/g)) assert.match(table, /role="presentation"/);
    for (const [img] of html.matchAll(/<img\b[^>]*>/g)) assert.match(img, /alt="[^"]+"/);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, "one h1");
    // Body copy is 16 px; only the footnotes (the fallback link, the footer) are 14 px; nothing is smaller.
    // (The divider's 1 px cell holds no text.)
    const sizes = [...html.matchAll(/font-size:(\d+)px/g)].map((m) => Number(m[1])).filter((s) => s > 1);
    assert.ok(Math.min(...sizes) >= 14, `smallest text ${Math.min(...sizes)} px`);
    for (const [p] of html.matchAll(/<p\b[^>]*style="([^"]*)"[^>]*>/g)) {
      if (/font-size:/.test(p) && !/font-size:14px/.test(p)) assert.match(p, /font-size:(1[6-9]|[2-9]\d)px/, p);
    }
    const vml = /<v:roundrect[^>]*style="height:(\d+)px/.exec(html);
    assert.ok(vml && Number(vml[1]) >= 44);
  });

  test(`${name}: plain text has every word and link, without the HTML's extras`, async () => {
    const { text } = await renderEmail(template, template.sample);
    assert.ok(text.includes(template.sample.url), "the link");
    assert.doesNotMatch(text, /cdn\.anglehq\.net|\.png/, "no logo");
    assert.doesNotMatch(text, /If the button doesn't work/, "no HTML-only fallback");
    assert.doesNotMatch(text, /<|&[a-z]+;/, "no markup");
    for (const line of text.split("\n")) assert.ok(line.length <= 78 || /https?:\/\//.test(line), line);
  });

  test(`${name}: dark mode: color-scheme, prefers-color-scheme, Outlook's [data-ogsc] and the night logo`, async () => {
    const { html } = await renderEmail(template, template.sample);
    assert.match(html, /<meta name="color-scheme" content="light dark"/);
    assert.match(html, /<meta name="supported-color-schemes" content="light dark"/);
    assert.match(html, /@media \(prefers-color-scheme: dark\)/);
    assert.match(html, /\[data-ogsc\]/);
    assert.match(html, /src="https:\/\/cdn\.anglehq\.net\/brand\/email\/angle-email-logo-light\.png"/);
    assert.match(html, /src="https:\/\/cdn\.anglehq\.net\/brand\/email\/angle-email-logo-night\.png"/);
  });
}

test("sign-in without a code: the subject and body say link only", async () => {
  const { code: _, ...props } = templates["sign-in"].sample;
  const email = await renderEmail(templates["sign-in"], props);
  assert.equal(email.subject, "Sign in to Angle");
  assert.doesNotMatch(email.text, /code/i);
  assert.match(email.text, /The link works once, for 10 minutes\./);
});

test("a template in a client's theme carries the client's name, colours and logo", async () => {
  const theme = createTheme({
    name: "Acme",
    light: { primary: "#0B5FFF" },
    logo: { src: "https://acme.example/logo.png", width: 120, height: 32, alt: "Acme" },
    address: "1 Main Street, Springfield",
  });
  const url = "https://acme.example/invite/accept?token=sample-token";
  const email = await renderEmail(templates.invite, { ...templates.invite.sample, org: "Acme", url }, theme);
  assert.equal(email.subject, "Ada Lovelace invited you to Acme");
  assert.match(email.html, /background-color:#0B5FFF/);
  assert.match(email.html, /src="https:\/\/acme.example\/logo.png"/);
  assert.match(email.text, /Acme, 1 Main Street, Springfield/);
  assert.doesNotMatch(email.html, /Angle|anglehq/);
});

test("Angle's theme has no address of its own: an app adds one from its config, as the README shows", async () => {
  const signIn = templates["sign-in"];
  const plain = await renderEmail(signIn, signIn.sample);
  assert.doesNotMatch(plain.text, /^Angle, /m);
  const email = await renderEmail(signIn, signIn.sample, { ...angleTheme, address: "1 Main Street, Springfield" });
  assert.match(email.text, /Angle, 1 Main Street, Springfield/);
  assert.match(email.html, /Angle, 1 Main Street, Springfield/);
});
