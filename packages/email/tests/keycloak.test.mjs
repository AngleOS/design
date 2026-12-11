// The Keycloak email theme (src/keycloak.tsx, @angleos/email/keycloak/*): each template is Angle's layout with
// Keycloak's values written in as FreeMarker, passes the same checks as the other emails, and leaves no token behind.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { checkEmail } from "@angleos/email/checks";
import { FTL, keycloakEmailTheme, keycloakEmails } from "../dist/keycloak.js";

const files = Object.fromEntries((await keycloakEmailTheme()).map((f) => [f.path, f.data]));
const dist = new URL("../dist/keycloak/angle/", import.meta.url).pathname;

/** The HTML as Keycloak would send it: each FreeMarker expression swapped for a sample value. */
const sample = (ftl) => ftl
  .replace(/<#if requiredActions\?\?>.*?<\/#if>/s, "Update Password")
  .replace(/\$\{properties\.accountUrl\}/g, "https://auth.anglehq.net/realms/angle/account")
  .replace(/\$\{link\}/g, "https://auth.anglehq.net/realms/angle/login-actions/action-token?key=sample")
  .replace(/\$\{[^}]+\}/g, "sample");

test("the build wrote every file keycloakEmailTheme makes", () => {
  for (const [path, data] of Object.entries(files)) assert.equal(readFileSync(dist + path, "utf8"), data, path);
});

for (const e of keycloakEmails) {
  test(`${e.file}: HTML and text, FreeMarker in place of every token`, () => {
    const html = files[`email/html/${e.file}`];
    const text = files[`email/text/${e.file}`];
    assert.ok(html && text);
    assert.doesNotMatch(html + text, /kcftl/, "a token left");
    assert.match(html, /<html[^>]* lang="\$\{locale\.language\}"/);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, "one h1");
    assert.ok(text.startsWith('<#ftl output_format="plainText">\n'));
    // FreeMarker reads ${…} and #{…} as interpolations: the only ones are FTL's.
    const known = new Set(Object.values(FTL).flatMap((v) => v.match(/\$\{.*?\}(?=[^}]*$)|\$\{[^}]*\}/g) ?? []));
    for (const [m] of (html + text).matchAll(/\$\{[^}]*\}/g)) assert.ok([...known].some((k) => k.startsWith(m)) || m.startsWith('${msg("requiredAction.'), m);
    assert.doesNotMatch(html + text, /#\{/);
  });

  test(`${e.file}: passes the size, image and caniemail checks`, () => {
    assert.deepEqual(checkEmail(sample(files[`email/html/${e.file}`])).problems, []);
  });
}

test("template.ftl: Keycloak's other emails nest their words in the same layout", () => {
  const t = files["email/html/template.ftl"];
  assert.match(t, /^<#macro emailLayout>\n<!DOCTYPE/);
  assert.match(t, /<div [^>]*><#nested><\/div>/);
  assert.ok(t.trimEnd().endsWith("</#macro>"));
  assert.deepEqual(checkEmail(sample(t.replace(/<\/?#macro[^>]*>/g, "").replace("<#nested>", "<p>Words</p>"))).problems, []);
});

test("subjects: one per template, in Angle's words, Keycloak's message keys", () => {
  const lines = files["email/messages/messages_en.properties"].split("\n").filter((l) => l && !l.startsWith("#"));
  assert.equal(lines.length, keycloakEmails.length);
  assert.ok(lines.includes("emailVerificationSubject=Confirm your email address for Angle"));
  assert.ok(lines.includes("executeActionsSubject=Finish setting up your Angle account"));
});

test("theme.properties: a child of Keycloak's base email theme, with the account console the notices link to", () => {
  const p = files["email/theme.properties"];
  assert.match(p, /^parent=base$/m);
  assert.match(p, /^accountUrl=https:\/\/auth\.anglehq\.net\/realms\/angle\/account$/m);
  assert.ok(existsSync(dist + "email/theme.properties"));
});
