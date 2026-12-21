// Guards user-facing email copy against leaking raw backend identifiers (AngleOS/projects#2093, design#243).
// Reads every template's TypeScript prop types (both React Email templates in src/templates/ and the Keycloak
// FreeMarker theme in src/keycloak.tsx), renders every template once per value of each enum-typed prop, and fails
// when any rendered surface (subject, preheader, plain text, or visible HTML text) contains a raw enum identifier
// verbatim (such as `webauthn-passwordless`, `recovery-authn-codes`, `otp`, or `login_error`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import ts from "typescript";
import { Heading, Text } from "@angleos/ui/email";
import { Layout, renderEmail, templates } from "@angleos/email";
import { keycloakEmailTheme, keycloakEmails } from "../dist/keycloak.js";

const pkgRoot = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));

// ---------------------------------------------------------------- TypeScript enum-prop extraction

function loadTypeProgram() {
  const configPath = join(pkgRoot, "tsconfig.json");
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  if (configFile.error) {
    throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, "\n"));
  }
  const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, pkgRoot);
  const program = ts.createProgram(parsed.fileNames, { ...parsed.options, noEmit: true });
  return { program, checker: program.getTypeChecker() };
}

/** Extracts string-literal union members from a TypeScript type (ignoring undefined/null). Returns null if not a string enum. */
function stringLiteralUnion(type, checker) {
  const nonNull = checker.getNonNullableType(type);
  if (!nonNull.isUnion()) return null;
  const literals = [];
  for (const part of nonNull.types) {
    if (!part.isStringLiteral()) return null;
    literals.push(part.value);
  }
  return literals.length >= 2 ? literals : null;
}

/** Walks an object/interface type and returns `{ path, values }` for every string-literal union property. */
function collectEnumProps(type, checker, prefix = [], seen = new Set()) {
  const nonNull = checker.getNonNullableType(type);
  if (seen.has(nonNull)) return [];
  const nextSeen = new Set(seen);
  nextSeen.add(nonNull);

  const out = [];
  for (const sym of nonNull.getProperties()) {
    const propType = checker.getTypeOfSymbol(sym);
    const propNonNull = checker.getNonNullableType(propType);
    const path = [...prefix, sym.getName()];

    const values = stringLiteralUnion(propType, checker);
    if (values) {
      out.push({ path, values });
      continue;
    }

    // Descend into array elements (both enum-string arrays like `readonly Action[]` and object arrays like `sections[].items[].badge.variant`)
    if (checker.isArrayType(propNonNull) || checker.isTupleType(propNonNull)) {
      const args = checker.getTypeArguments(propNonNull);
      const elem = args[0];
      if (elem) {
        const elemValues = stringLiteralUnion(elem, checker);
        if (elemValues) {
          out.push({ path: [...path, "[]"], values: elemValues });
        } else if (elem.getProperties().length > 0 && !(elem.flags & ts.TypeFlags.StringLike)) {
          out.push(...collectEnumProps(elem, checker, [...path, "[]"], nextSeen));
        }
      }
      continue;
    }

    // Descend into plain nested object/interface properties (skip primitives, functions, React elements)
    const isObject = (propNonNull.flags & ts.TypeFlags.Object) !== 0;
    const isCallable = propNonNull.getCallSignatures().length > 0;
    if (isObject && !isCallable && propNonNull.getProperties().length > 0) {
      out.push(...collectEnumProps(propNonNull, checker, path, nextSeen));
    }
  }
  return out;
}

/** Extracts enum-typed props for every template in `src/render.ts`'s `templates` registry and for `src/keycloak.tsx`. */
function extractAllEnumProps() {
  const { program, checker } = loadTypeProgram();

  // 1. React Email templates from src/render.ts (`export const templates = { ... }`)
  const renderFile = program.getSourceFile(join(pkgRoot, "src/render.ts"));
  assert.ok(renderFile, "src/render.ts is in tsconfig program");
  const renderSymbol = checker.getSymbolAtLocation(renderFile);
  const templatesExport = checker.getExportsOfModule(renderSymbol).find((s) => s.getName() === "templates");
  assert.ok(templatesExport, "src/render.ts exports templates");
  const templatesType = checker.getTypeOfSymbol(templatesExport);

  /** @type {Record<string, { path: string[], values: string[] }[]>} */
  const templateEnums = {};
  for (const sym of templatesType.getProperties()) {
    const tplName = sym.getName();
    const tplType = checker.getTypeOfSymbol(sym);
    // Template<P> has `sample: P` — read the resolved P directly from `sample`.
    const sampleProp = tplType.getProperty("sample");
    assert.ok(sampleProp, `template ${tplName} has a typed sample property`);
    const propsType = checker.getTypeOfSymbol(sampleProp);
    templateEnums[tplName] = collectEnumProps(propsType, checker);
  }

  // 2. Keycloak FreeMarker template unions from src/keycloak.tsx (`export interface KeycloakTemplateProps`)
  const keycloakFile = program.getSourceFile(join(pkgRoot, "src/keycloak.tsx"));
  assert.ok(keycloakFile, "src/keycloak.tsx is in tsconfig program");
  const keycloakSymbol = checker.getSymbolAtLocation(keycloakFile);
  const kcPropsExport = checker.getExportsOfModule(keycloakSymbol).find((s) => s.getName() === "KeycloakTemplateProps");
  assert.ok(kcPropsExport, "src/keycloak.tsx exports KeycloakTemplateProps");
  const kcPropsType = checker.getDeclaredTypeOfSymbol(kcPropsExport);
  const keycloakEnums = Object.fromEntries(
    collectEnumProps(kcPropsType, checker).map((e) => [e.path.join("."), e.values]),
  );

  return { templateEnums, keycloakEnums };
}

// ---------------------------------------------------------------- Copy extraction & raw-identifier check

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Removes URLs so path/query tokens (e.g. `?token=sample-token`) are not confused with user-facing prose. */
const stripUrls = (s) => s.replace(/https?:\/\/[^\s<>)"']+/gi, "");

/** Extracts visible user-facing text from rendered email HTML (excluding head, styles, comments, and markup). */
function htmlToVisibleText(html) {
  return html
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Visible copy surfaces of a rendered email. */
function copySurfaces({ subject = "", preheader = "", text = "", html = "" }) {
  return {
    subject: stripUrls(subject),
    preheader: stripUrls(preheader),
    text: stripUrls(text),
    html: stripUrls(htmlToVisibleText(html)),
  };
}

/** Whether a string looks like a raw backend/enum token (lowercase hyphenated/underscored or SCREAMING_SNAKE_CASE). */
const RAW_TOKEN_RE = /^(?:[a-z][a-z0-9]*(?:[-_][a-z0-9]+)+|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)$/;

/** Short unhyphenated lowercase backend identifiers that must never appear verbatim in user-facing copy. */
const RAW_SINGLE_TOKENS = new Set(["otp", "totp", "webauthn"]);

function countWholeToken(haystack, token) {
  const re = new RegExp(`(?<![A-Za-z0-9_-])${escapeRegex(token)}(?![A-Za-z0-9_-])`, "g");
  return (haystack.match(re) ?? []).length;
}

/**
 * Checks a set of renders for one enum prop `(propLabel, renders: { value, surfaces }[])`.
 * Fails if any rendered surface contains a raw identifier value verbatim, or if an enum value's verbatim
 * occurrence count increases above the template's static baseline when that value is passed.
 */
function findLeaksForEnumProp(templateName, propLabel, renders) {
  const problems = [];
  const surfaceKeys = ["subject", "preheader", "text", "html"];

  for (const { value, surfaces } of renders) {
    const alwaysForbidden = RAW_TOKEN_RE.test(value) || RAW_SINGLE_TOKENS.has(value);
    for (const key of surfaceKeys) {
      const count = countWholeToken(surfaces[key], value);
      if (count === 0) continue;

      if (alwaysForbidden) {
        problems.push(`${templateName} (${propLabel}=${JSON.stringify(value)}): raw identifier ${JSON.stringify(value)} leaked into ${key}`);
        continue;
      }

      // For plain single-word lowercase enum values (e.g. "password"), static copy elsewhere in the email may
      // legitimately contain the word ("change your password there"). Fail if passing this value increased its count
      // above the minimum count across the other values of the same prop.
      const peerCounts = renders.filter((r) => r.value !== value).map((r) => countWholeToken(r.surfaces[key], value));
      const baseline = peerCounts.length > 0 ? Math.min(...peerCounts) : 0;
      if (count > baseline) {
        problems.push(
          `${templateName} (${propLabel}=${JSON.stringify(value)}): verbatim prop value ${JSON.stringify(value)} leaked into ${key} (${count} vs baseline ${baseline})`,
        );
      }
    }
  }
  return problems;
}

/** Returns a deep clone of `obj` with every occurrence of `path` (supporting `"[]"` array wildcards) set to `value`. */
function setAtPath(obj, path, value) {
  if (path.length === 0) return value;
  const [head, ...rest] = path;
  if (head === "[]") {
    if (!Array.isArray(obj)) return obj;
    if (obj.length === 0 && rest.length === 0) return [value];
    return obj.map((item) => setAtPath(item, rest, value));
  }
  if (!obj || typeof obj !== "object") return obj;
  if (rest.length === 0) return { ...obj, [head]: value };
  if (!(head in obj) || obj[head] === undefined) return { ...obj };
  return { ...obj, [head]: setAtPath(obj[head], rest, value) };
}

// ---------------------------------------------------------------- Keycloak FreeMarker evaluator

/** Standard Keycloak `base` theme English labels for `msg("requiredAction." + action)`. */
const KEYCLOAK_ACTION_LABELS = {
  CONFIGURE_TOTP: "Configure OTP",
  UPDATE_PASSWORD: "Update Password",
  UPDATE_PROFILE: "Update Profile",
  VERIFY_EMAIL: "Verify Email",
  UPDATE_EMAIL: "Update Email",
  TERMS_AND_CONDITIONS: "Terms and Conditions",
  "webauthn-register": "Webauthn Register",
  "webauthn-register-passwordless": "Webauthn Register Passwordless",
  CONFIGURE_RECOVERY_AUTHN_CODES: "Configure Recovery Authn Codes",
  delete_account: "Delete Account",
};

/**
 * Evaluates a Keycloak FreeMarker template (`email/html/*.ftl` or `email/text/*.ftl`) with concrete runtime values.
 * Deliberately preserves raw `${event.getDetail("credential_type")}` and raw `${action}` interpolations so any
 * template that forgets to map them leaks the raw identifier and fails the check.
 */
function evalKeycloakFtl(ftl, { credential_type = "otp", requiredActions = ["UPDATE_PASSWORD"], event = "login_error" } = {}) {
  let out = ftl.replace(/^<#ftl[^>]*>\n?/, "");

  // Evaluate <#switch event.getDetail("credential_type")!""> ... </#switch>
  out = out.replace(/<#switch\s+event\.getDetail\("credential_type"\)(?:!"[^"]*")?\s*>([\s\S]*?)<\/#switch>/g, (_, body) => {
    const cases = [...body.matchAll(/<#case\s+"([^"]+)"\s*>([\s\S]*?)(?:<#break>|(?=<#case|<#default|$))/g)];
    for (const [, val, text] of cases) {
      if (val === credential_type) return text;
    }
    const def = /<#default>([\s\S]*)$/.exec(body);
    return def ? def[1] : "";
  });

  // Evaluate <#if requiredActions??><#list requiredActions as action>...</#list></#if>
  out = out.replace(
    /<#if\s+requiredActions\?\?>\s*<#list\s+requiredActions\s+as\s+action>([\s\S]*?)<\/#list>\s*<\/#if>/g,
    (_, loopBody) => {
      const sepMatch = /<#sep>([\s\S]*?)<\/#sep>/.exec(loopBody);
      const sep = sepMatch ? sepMatch[1] : "";
      const itemTpl = loopBody.replace(/<#sep>[\s\S]*?<\/#sep>/, "");
      return requiredActions
        .map((action) =>
          itemTpl
            .replace(/\$\{msg\("requiredAction\."\s*\+\s*action\)\}/g, () => KEYCLOAK_ACTION_LABELS[action] ?? action)
            .replace(/\$\{action(?:![^}]*)?\}/g, action),
        )
        .join(sep);
    },
  );

  // Raw credential_type or event.type interpolation (regression guard for design#243)
  out = out
    .replace(/\$\{event\.getDetail\("credential_type"\)(?:![^}]*)?\}/g, credential_type)
    .replace(/\$\{event\.type(?:![^}]*)?\}/g, event);

  // Standard Keycloak sample substitutions
  out = out
    .replace(/\$\{properties\.accountUrl\}/g, "https://auth.anglehq.net/realms/angle/account")
    .replace(/\$\{link\}/g, "https://auth.anglehq.net/realms/angle/login-actions/action-token?key=sample")
    .replace(/\$\{linkExpirationFormatter\(linkExpiration\)\}/g, "10 minutes")
    .replace(/\$\{user\.email\}/g, "ada@example.com")
    .replace(/\$\{newEmail\}/g, "lovelace@example.com")
    .replace(/\$\{realmName\}/g, "Angle")
    .replace(/\$\{event\.date\?string\([^)]*\)\}/g, "10 Dec 2026, 14:02 UTC")
    .replace(/\$\{event\.ipAddress\}/g, "203.0.113.42")
    .replace(/\$\{locale\.language\}/g, "en");

  return out;
}

/** Runs the raw-identifier check on a React Email template across every value of every enum-typed prop. */
async function checkReactTemplate(name, template, enumProps) {
  const problems = [];
  if (enumProps.length === 0) {
    // Still render the template once with its sample to ensure it renders cleanly.
    const rendered = await renderEmail(template, template.sample);
    assert.ok(rendered.subject && rendered.text && rendered.html, `${name} rendered non-empty output`);
    return problems;
  }

  for (const { path, values } of enumProps) {
    const renders = [];
    for (const value of values) {
      const props = setAtPath(template.sample, path, value);
      // Supply optional companion fields if relevant (e.g. security-alert email-changed)
      if (name === "security-alert" && value === "email-changed" && !props.newEmail) {
        props.newEmail = "lovelace@example.com";
      }
      const rendered = await renderEmail(template, props);
      renders.push({ value, surfaces: copySurfaces(rendered) });
    }
    problems.push(...findLeaksForEnumProp(name, path.join("."), renders));
  }
  return problems;
}

/** Runs the raw-identifier check on a Keycloak FreeMarker template across every credential_type, action, and event value. */
function checkKeycloakTemplate(file, { subject, preheader = "", htmlFtl, textFtl }, keycloakEnums) {
  const problems = [];

  // 1. Every credential_type value
  const credRenders = keycloakEnums.credential_type.map((credential_type) => ({
    value: credential_type,
    surfaces: copySurfaces({
      subject,
      preheader,
      html: evalKeycloakFtl(htmlFtl, { credential_type }),
      text: evalKeycloakFtl(textFtl, { credential_type }),
    }),
  }));
  problems.push(...findLeaksForEnumProp(file, "credential_type", credRenders));

  // 2. Every requiredAction value
  const actionRenders = keycloakEnums.action.map((action) => ({
    value: action,
    surfaces: copySurfaces({
      subject,
      preheader,
      html: evalKeycloakFtl(htmlFtl, { requiredActions: [action] }),
      text: evalKeycloakFtl(textFtl, { requiredActions: [action] }),
    }),
  }));
  problems.push(...findLeaksForEnumProp(file, "action", actionRenders));

  // 3. Every Keycloak event identifier (must never appear verbatim in the rendered subject/body)
  const eventRenders = keycloakEnums.event.map((event) => ({
    value: event,
    surfaces: copySurfaces({
      subject,
      preheader,
      html: evalKeycloakFtl(htmlFtl, { event }),
      text: evalKeycloakFtl(textFtl, { event }),
    }),
  }));
  problems.push(...findLeaksForEnumProp(file, "event", eventRenders));

  return problems;
}

// ---------------------------------------------------------------- Tests

const { templateEnums, keycloakEnums } = extractAllEnumProps();

test("extracts enum-typed props directly from template TypeScript types", () => {
  assert.deepEqual(Object.keys(templateEnums).sort(), Object.keys(templates).sort());
  const securityEventProp = templateEnums["security-alert"].find((p) => p.path.join(".") === "event");
  assert.ok(securityEventProp, "security-alert exposes enum-typed event prop");
  assert.deepEqual(
    [...securityEventProp.values].sort(),
    ["email-changed", "new-sign-in", "passkey-added", "password-changed", "two-step-off"],
  );

  assert.deepEqual(
    [...keycloakEnums.credential_type].sort(),
    ["otp", "password", "recovery-authn-codes", "webauthn", "webauthn-passwordless"],
  );
  assert.ok(keycloakEnums.action.includes("webauthn-register-passwordless"));
  assert.ok(keycloakEnums.action.includes("delete_account"));
  assert.ok(keycloakEnums.event.includes("login_error"));
  assert.ok(keycloakEnums.event.includes("update_credential"));
});

for (const [name, template] of Object.entries(templates)) {
  test(`${name}: renders every enum-typed prop value without leaking raw identifiers`, async () => {
    const problems = await checkReactTemplate(name, template, templateEnums[name]);
    assert.deepEqual(problems, []);
  });
}

test("Keycloak email templates: every credential_type, action and event value renders without leaking raw identifiers", async () => {
  const files = Object.fromEntries((await keycloakEmailTheme()).map((f) => [f.path, f.data]));
  const subjects = Object.fromEntries(
    files["email/messages/messages_en.properties"]
      .split("\n")
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i), l.slice(i + 1)];
      }),
  );

  for (const e of keycloakEmails) {
    const problems = checkKeycloakTemplate(
      e.file,
      {
        subject: subjects[e.subject[0]] ?? "",
        preheader: e.preheader,
        htmlFtl: files[`email/html/${e.file}`],
        textFtl: files[`email/text/${e.file}`],
      },
      keycloakEnums,
    );
    assert.deepEqual(problems, [], e.file);
  }
});

// ---------------------------------------------------------------- Negative fixtures

test("negative fixture: React template interpolating a raw enum identifier fails the copy check", async () => {
  const leakyTemplate = {
    name: "leaky-credential-notice",
    subject: ({ credentialType }) => `Updated ${credentialType}`,
    preheader: () => "A sign-in method changed.",
    Email({ theme, email, credentialType }) {
      return createElement(
        Layout,
        {
          theme,
          subject: `Updated ${credentialType}`,
          preheader: "A sign-in method changed.",
          reason: `You got this email for ${email}.`,
        },
        createElement(Heading, null, "A sign-in method changed"),
        createElement(Text, { className: "mt-4" }, `A ${credentialType} for ${email} was added or changed.`),
      );
    },
    sample: {
      email: "ada@example.com",
      credentialType: "webauthn-passwordless",
    },
  };

  const problems = await checkReactTemplate(leakyTemplate.name, leakyTemplate, [
    { path: ["credentialType"], values: keycloakEnums.credential_type },
    { path: ["credentialType"], values: ["login_error", "update_credential"] },
  ]);

  assert.ok(problems.length > 0, "leaky template must fail");
  for (const raw of ["webauthn-passwordless", "recovery-authn-codes", "otp", "webauthn", "password", "login_error", "update_credential"]) {
    assert.ok(
      problems.some((p) => p.includes(JSON.stringify(raw))),
      `expected leak report for ${raw}, got:\n${problems.join("\n")}`,
    );
  }
});

test("negative fixture: Keycloak FTL interpolating raw credential_type or action fails the copy check", () => {
  const leakyCredHtml =
    '<!DOCTYPE html><html><body><h1>Sign-in method changed</h1>' +
    '<p>A ${event.getDetail("credential_type")!""} for ${user.email} was added or changed.</p>' +
    '<p>Change your password there.</p></body></html>';
  const leakyCredText =
    '<#ftl output_format="plainText">\nSign-in method changed\n\n' +
    'A ${event.getDetail("credential_type")!""} for ${user.email} was added or changed.\n' +
    "Change your password there.\n";

  const credProblems = checkKeycloakTemplate(
    "leaky-event-update_credential.ftl",
    { subject: "A sign-in method changed", htmlFtl: leakyCredHtml, textFtl: leakyCredText },
    keycloakEnums,
  );
  for (const raw of ["webauthn-passwordless", "recovery-authn-codes", "otp", "webauthn", "password"]) {
    assert.ok(
      credProblems.some((p) => p.includes(JSON.stringify(raw))),
      `expected Keycloak leak report for ${raw}, got:\n${credProblems.join("\n")}`,
    );
  }

  const leakyActionText =
    '<#ftl output_format="plainText">\nUpdate your account\n\n' +
    "Required: <#if requiredActions??><#list requiredActions as action>${action}<#sep>, </#sep></#list></#if>.\n";
  const actionProblems = checkKeycloakTemplate(
    "leaky-executeActions.ftl",
    { subject: "Update your account", htmlFtl: `<p>${leakyActionText}</p>`, textFtl: leakyActionText },
    keycloakEnums,
  );
  for (const raw of ["webauthn-register-passwordless", "delete_account", "CONFIGURE_TOTP"]) {
    assert.ok(
      actionProblems.some((p) => p.includes(JSON.stringify(raw))),
      `expected Keycloak action leak report for ${raw}, got:\n${actionProblems.join("\n")}`,
    );
  }
});
