// The email signature: the renderer's HTML and text (against a snapshot), its colours and size, the clipboard payload,
// the installer config, the built page (CSP, no network but the logo), the logo chip, and the CDN upload plan (the
// fonts' own checks are in fonts.test.mjs).
// Fake data only: 555 numbers and example.com addresses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import vm from "node:vm";
import { contrast, palette } from "../lib/brand.js";
import {
  SIGNATURE, SIGNATURE_INK, clipboardPayload, decodeSignatureConfig, encodeSignatureConfig, escapeHtml, macInstallCommand,
  normalizeSignature, renderSignature, signatureHtml, signatureProblems, signatureText, telHref,
} from "@angleos/brand/signature";
import { emailChip } from "../src/compose.mjs";
import { pngSize } from "../src/formats.mjs";
import { CACHE, CDN_BASE_URL, CDN_SCHEMAS_URL, PUBLIC, PUBLIC_FILES, cacheControl, cdnIndex, cdnLlmsTxt, cdnPlan, cdnSchemasPlan, contentType, distFiles, isPublic } from "../src/cdn.mjs";
import { installerScript, rendererSource, signaturePage } from "../src/signature.mjs";

const root = new URL("..", import.meta.url).pathname;
const FAKE = { name: "Avery Example", title: "Principal Engineer", email: "Avery@Example.com",
  phones: ["Work: (555) 010-0100", { label: "Cell", number: "(555) 010-0199" }, { label: "Fax", number: "  " }] };

test("the HTML and text match the snapshot (UPDATE_SNAPSHOTS=1 rewrites it)", () => {
  const file = join(root, "tests/fixtures/signature.snapshot.json");
  const got = { ...renderSignature(FAKE), minimal: signatureHtml({ name: "Sam Example", email: "sam@example.com" }) };
  if (process.env.UPDATE_SNAPSHOTS) writeFileSync(file, JSON.stringify(got, null, 2) + "\n");
  assert.deepEqual(got, JSON.parse(readFileSync(file, "utf8")));
});

test("the HTML is email-safe: one table, inline styles, the system font stack, no classes or script, ASCII", () => {
  const html = signatureHtml(FAKE);
  assert.match(html, /^<table role="presentation"[^>]*>.*<\/table>$/s);
  for (const bad of [/<style/i, /class=/i, /<script/i, /<div/i, /\bid=/i, /<link/i]) assert.doesNotMatch(html, bad);
  assert.match(html, /font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif/);
  assert.match(html, /^[\x20-\x7E]*$/);
  assert.ok(html.length < 4096, `${html.length} bytes`);
  // Links carry their own colour and no underline, so clients don't paint them blue.
  for (const a of html.match(/<a [^>]*>/g)) assert.match(a, /text-decoration:none/);
  for (const a of html.match(/<a href="(?:tel|mailto):[^>]*>/g)) assert.match(a, new RegExp(`color:${SIGNATURE_INK.text}`));
  assert.match(html, /href="tel:\+15550100100"/);
  assert.match(html, /href="mailto:avery@example\.com"/);
  assert.match(html, /href="https:\/\/anglehq\.net"/);
  assert.doesNotMatch(html, /Fax/, "an empty phone line is dropped");
});

test("the logo is the CDN's chip by default, at its display size with alt text, and the options are the other plates", () => {
  const img = signatureHtml(FAKE).match(/<img [^>]*>/)[0];
  assert.match(img, /src="https:\/\/cdn\.anglehq\.net\/brand\/email\/angle-email-logo-chip\.png"/);
  assert.match(img, /width="192" height="46" alt="Angle"/);
  assert.match(signatureHtml({ ...FAKE, logo: "light" }), /angle-email-logo-light\.png" width="200" height="28"/);
  assert.equal(normalizeSignature({ logo: "toString" }).logo, "chip");
  for (const { file } of Object.values(SIGNATURE.logos)) assert.ok(existsSync(join(root, "dist", file)), file);
});

test("the logo files are at least 2x their display size", () => {
  for (const { file, width, height } of Object.values(SIGNATURE.logos)) {
    const { w, h } = pngSize(readFileSync(join(root, "dist", file)));
    assert.ok(w >= 2 * width && h >= 2 * height, `${file}: ${w}x${h} for ${width}x${height}`);
    assert.ok(Math.abs(w / h - width / height) < 0.02, `${file} aspect`);
  }
});

test("the chip: the night lockup on a rounded Night tile with clear space, transparent corners", () => {
  const svg = emailChip();
  assert.match(svg, new RegExp(`<rect width="192" height="46" rx="8" fill="${palette.night.hex}"/>`));
  assert.match(svg, new RegExp(`fill="${palette.pear.hex}".*fill="${palette.white.hex}"`, "s"));
  // The lockup is 160 wide (93.6484 x 11.3633 units): 16 px each side, ~13 px above and below its 19.4 px height.
  const lockupH = (160 * 11.3633) / 93.6484;
  assert.ok((46 - lockupH) / 2 >= 12, "vertical clear space");
  const png = readFileSync(join(root, "dist/email/angle-email-logo-chip.png"));
  assert.deepEqual(pngSize(png), { w: 384, h: 92 });
  assert.equal(png[25], 6, "RGBA");
  // The first pixel of the first row is stored as is under every PNG filter: its alpha must be 0.
  let at = 8, idat = [];
  while (at < png.length) {
    const len = png.readUInt32BE(at), type = png.toString("latin1", at + 4, at + 8);
    if (type === "IDAT") idat.push(png.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  assert.equal(raw[1 + 3], 0, "top-left corner is transparent");
});

test("colours: the client's own ink for the name, a mid-tone that reads on white and dark for the rest, Silver for the rule", () => {
  // iOS Mail keeps a pasted colour as it is in dark mode (macOS Mail re-tints it), so a dark name went black on black:
  // the name carries no colour and takes the client's text colour, black in light mode and white in dark.
  assert.equal(SIGNATURE_INK.name, undefined);
  assert.match(signatureHtml(FAKE), /font-size:15px;line-height:20px;font-weight:700;">/, "the name's style sets no colour");
  assert.equal(SIGNATURE_INK.rule, palette.silver.hex);
  assert.ok(contrast(SIGNATURE_INK.text, "#FFFFFF") >= 4.5, "mid-tone on white (WCAG AA)");
  // Left as sent on a dark message (Gmail's #121212, Apple's #1C1C1E), the mid-tone stays readable.
  for (const dark of ["#121212", "#1C1C1E"]) assert.ok(contrast(SIGNATURE_INK.text, dark) >= 3, `mid-tone on ${dark}`);
  const html = signatureHtml(FAKE);
  const colours = new Set(html.match(/color:#[0-9A-F]{6}/g).map((c) => c.slice(6)));
  assert.deepEqual([...colours].sort(), Object.values(SIGNATURE_INK).sort());
  assert.doesNotMatch(html, /background/, "no background colour for dark modes to fight");
});

test("text: one line per field, then the site and tagline", () => {
  assert.equal(signatureText(FAKE), "Avery Example\nPrincipal Engineer\nWork: (555) 010-0100 • Cell: (555) 010-0199\n" +
    "avery@example.com\nanglehq.net\n\nSoftware Engineering • Systems Integration • Advanced Technologies\n");
});

test("escaping: markup in fields stays text, quotes can't leave attributes, non-ASCII becomes entities", () => {
  assert.equal(escapeHtml(`<b>"x"&'y'</b>`), "&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;");
  const html = signatureHtml({ name: "Zoë <script>", email: `a"b@example.com`, phones: ["Work: 555\"><img"] });
  assert.doesNotMatch(html, /<script/);
  assert.equal(html.match(/<img/g).length, 1, "only the logo");
  assert.match(html, /Zo&#235; &lt;script&gt;/);
  assert.match(html, /href="mailto:a&quot;b@example\.com"/);
});

test("telHref: North American numbers get +1, international ones keep their +", () => {
  assert.equal(telHref("(555) 010-0100"), "tel:+15550100100");
  assert.equal(telHref("1-555-010-0100"), "tel:+15550100100");
  assert.equal(telHref("+44 20 7946 0000"), "tel:+442079460000");
  assert.equal(telHref("010 0100"), "tel:0100100");
});

test("problems: a name and a valid email are required; phone lines need digits", () => {
  assert.deepEqual(signatureProblems(FAKE), []);
  assert.deepEqual(signatureProblems({}), ["Enter a name.", "Enter an email address."]);
  assert.deepEqual(signatureProblems({ name: "A", email: "nope", phones: ["Work: call me"] }),
    ["Enter a valid email address.", `"call me" isn't a phone number.`]);
});

test("the clipboard payload has the HTML (with a charset) and the text, by MIME type", () => {
  const p = clipboardPayload(FAKE);
  assert.deepEqual(Object.keys(p).sort(), ["text/html", "text/plain"]);
  assert.equal(p["text/html"], `<meta charset="utf-8">${signatureHtml(FAKE)}`);
  assert.equal(p["text/plain"], signatureText(FAKE));
});

test("the installer config carries only the fields, round-trips, and is URL- and shell-safe", () => {
  const cfg = encodeSignatureConfig({ ...FAKE, name: "Zoë Example" });
  assert.match(cfg, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodeSignatureConfig(cfg), { v: 1, name: "Zoë Example", title: "Principal Engineer", email: "avery@example.com",
    phones: [{ label: "Work", number: "(555) 010-0100" }, { label: "Cell", number: "(555) 010-0199" }] });
  assert.equal(decodeSignatureConfig(encodeSignatureConfig({ ...FAKE, logo: "night" })).logo, "night");
  assert.equal(macInstallCommand(FAKE), `curl -fsSL https://cdn.anglehq.net/brand/signature/install-mac.sh | bash -s -- ${encodeSignatureConfig(FAKE)}`);
});

test("the CLI renders the same signature, its config and the install command", () => {
  const cli = (...a) => execFileSync("node", [join(root, "lib/cli.js"), "signature", "--name", "Avery Example",
    "--title", "Principal Engineer", "--email", "avery@example.com", "--phone", "Work: (555) 010-0100", "--phone",
    "Cell: (555) 010-0199", ...a], { encoding: "utf8" });
  assert.equal(cli().trim(), signatureHtml(FAKE));
  assert.equal(cli("--text"), signatureText(FAKE));
  assert.deepEqual(JSON.parse(cli("--json")), renderSignature(FAKE));
  assert.equal(cli("--config").trim(), encodeSignatureConfig(FAKE));
  assert.equal(cli("--command").trim(), macInstallCommand(FAKE));
  assert.throws(() => execFileSync("node", [join(root, "lib/cli.js"), "signature", "--name", "A"], { stdio: "pipe" }), /Enter an email/);
});

test("the inlined renderer (page and installer) renders exactly what the module does", () => {
  const ctx = vm.createContext({ TextEncoder, TextDecoder, btoa, atob });
  vm.runInContext(rendererSource(), ctx);
  assert.deepEqual(JSON.parse(vm.runInContext(`JSON.stringify(renderSignature(${JSON.stringify(FAKE)}))`, ctx)), renderSignature(FAKE));
  assert.match(readFileSync(join(root, "lib/signature.js"), "utf8"), /^[\x00-\x7F]*$/, "ASCII, for JavaScript for Automation");
});

test("the page is built, self-contained, and its CSP allows only its own script and the CDN's images", () => {
  const page = readFileSync(join(root, "dist/signature/index.html"), "utf8");
  assert.equal(page, signaturePage(), "dist/signature/index.html is current");
  const csp = page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /img-src https:\/\/cdn\.anglehq\.net data:;/);
  assert.match(csp, /form-action 'none'/);
  assert.doesNotMatch(csp, /connect-src|unsafe-eval/);
  // cdn.anglehq.net's zone runs Cloudflare Rocket Loader, which retypes inline scripts and loads them through its own
  // /cdn-cgi/ script: one this CSP blocks, so the page would run nothing. data-cfasync="false" opts the script out.
  assert.equal([...page.matchAll(/<script\b/g)].length, 1);
  const scripts = [...page.matchAll(/<script data-cfasync="false">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  assert.match(csp, new RegExp(`script-src 'sha256-${createHash("sha256").update(scripts[0]).digest("base64").replace(/[+/]/g, "\\$&")}'`));
  assert.doesNotMatch(page, /<script [^>]*src=|<link [^>]*stylesheet|@import|fetch\(|XMLHttpRequest|sendBeacon|analytics|gtag/i);
  // The only URLs a browser would load are the CDN's logos; the rest are text (the commands) or links.
  for (const [, url] of page.matchAll(/(?:src|href)=["'](https?:[^"']+)/g)) assert.match(url, /^https:\/\/(cdn\.)?anglehq\.net/);
  for (const step of ["Settings &rsaquo; Apps &rsaquo; Mail &rsaquo; Signature", "Undo Change Attributes", "Full Disk Access", "ClipboardItem", "execCommand(\"copy\")"]) {
    assert.ok(page.includes(step), step);
  }
});

test("the installer is built with the store logic and the renderer inside", () => {
  const sh = readFileSync(join(root, "dist/signature/install-mac.sh"), "utf8");
  assert.equal(sh, installerScript(), "dist/signature/install-mac.sh is current");
  assert.doesNotMatch(sh, /@@[A-Z_]+@@/);
  assert.match(sh, /^#!\/bin\/bash\n/);
  assert.match(sh, /\nmain "\$@"\n$/);
  assert.ok(sh.includes("function signatureHtml("));
  assert.ok(sh.includes("def install(config_path, rendered_path):"));
});

test("CDN plan: short cache for the page and installer, immutable for versioned names, a day for the rest", () => {
  assert.equal(cacheControl("signature/index.html"), CACHE.short);
  assert.equal(cacheControl("signature/install-mac.sh"), CACHE.short);
  assert.equal(cacheControl("email/angle-email-logo-chip.png"), "public, max-age=86400");
  assert.equal(cacheControl("email/angle-email-logo-chip-v2.png"), CACHE.immutable);
  assert.equal(cacheControl("tokens/angle.3f9a1c2e.css"), CACHE.immutable);
  assert.equal(cacheControl("photography/angle-hq-1.jpg"), "public, max-age=86400");
  assert.equal(contentType("signature/install-mac.sh"), "text/plain; charset=utf-8");
  assert.equal(contentType("email/angle-email-logo-chip.png"), "image/png");
  assert.equal(contentType("fonts/geist/Geist-Regular-latin.14954b4a.woff2"), "font/woff2");
  assert.equal(cacheControl("fonts/geist/Geist-Regular-latin.14954b4a.woff2"), CACHE.immutable);
  assert.throws(() => contentType("x/unknown.bin"), /no Content-Type/);
  const files = distFiles(join(root, "dist"));
  assert.ok(!files.some((f) => f.split("/").some((p) => p.startsWith("."))), "no dotfiles");
  const plan = cdnPlan(files);
  const published = plan.flatMap((g) => g.files);
  assert.deepEqual(published.slice().sort(), files.filter(isPublic), "every public file is in exactly one group");
  assert.deepEqual(plan.find((g) => g.files.includes("signature/install-mac.sh")),
    { cacheControl: CACHE.short, contentType: "text/plain; charset=utf-8", files: ["llms.txt", "signature/install-mac.sh"] });
});

test("CDN allow-list: only email/, fonts/, logo/, schemas/, signature/ and root index files are published; the rest of dist/ stays off the CDN", () => {
  // Changing these lists publishes (or withdraws) files on https://cdn.anglehq.net/brand/: decide it, then update here.
  // fonts/: Geist and Geist Mono for emails' @font-face (design#127).
  // schemas/: versioned JSON Schemas such as brand-manifest-v1.json (design#215).
  // PUBLIC_FILES: index.json and llms.txt so agents and tools can discover /brand/ assets (design#234).
  assert.deepEqual(PUBLIC, ["email/", "fonts/", "logo/", "schemas/", "signature/"]);
  assert.deepEqual(PUBLIC_FILES, ["index.json", "llms.txt"]);
  const allDist = distFiles(join(root, "dist"));
  const published = cdnPlan(allDist).flatMap((g) => g.files);
  const dirs = [...new Set(published.filter((f) => f.includes("/")).map((f) => f.split("/")[0] + "/"))].sort();
  const rootFiles = published.filter((f) => !f.includes("/")).sort();
  assert.deepEqual(dirs, PUBLIC);
  assert.deepEqual(rootFiles, PUBLIC_FILES);
  for (const f of ["email/angle-email-logo-chip.png", "email/angle-email-logo-night.png", "email/angle-email-logo-light.png",
    "signature/index.html", "signature/install-mac.sh", "fonts/fonts.css", "fonts/geist/OFL.txt", "schemas/brand-manifest-v1.json", "index.json", "llms.txt"]) {
    assert.ok(published.includes(f), f);
  }
  const schemasPlan = cdnSchemasPlan(allDist);
  assert.deepEqual(schemasPlan, [
    { cacheControl: CACHE.immutable, contentType: "application/json; charset=utf-8", files: ["brand-manifest-v1.json"] },
  ]);
  for (const kept of ["DESIGN.md", "manifest.json", "manifest/", "index.html", "photography/", "tokens/", "app-icon/", "wallpaper/", "social/"]) {
    assert.ok(!published.some((f) => f === kept || f.startsWith(kept)), `${kept} must not be published`);
  }
  assert.ok(!isPublic("email/../DESIGN.md") && !isPublic("email/.DS_Store") && !isPublic("emails/x.png"));
});

test("CDN index.json and llms.txt list only PUBLIC assets, are current, and get short cache headers", () => {
  assert.equal(cacheControl("index.json"), CACHE.short);
  assert.equal(cacheControl("llms.txt"), CACHE.short);
  assert.equal(contentType("index.json"), "application/json; charset=utf-8");
  assert.equal(contentType("llms.txt"), "text/plain; charset=utf-8");

  const manifest = JSON.parse(readFileSync(join(root, "dist/manifest.json"), "utf8")).files;
  const expectedIndex = cdnIndex(manifest);
  const indexRaw = readFileSync(join(root, "dist/index.json"), "utf8");
  const indexData = JSON.parse(indexRaw);
  assert.deepEqual(indexData, expectedIndex, "dist/index.json is stale: npm run build");
  assert.equal(indexData.baseUrl, CDN_BASE_URL);
  assert.equal(indexData.count, indexData.assets.length);
  assert.ok(indexData.assets.length > 0);
  // Every PUBLIC directory file is indexed, and no private dist/ file leaks.
  const publicDirFiles = distFiles(join(root, "dist")).filter((f) => PUBLIC.some((d) => f.startsWith(d))).sort();
  assert.deepEqual(indexData.assets.map((a) => a.path), publicDirFiles);
  for (const asset of indexData.assets) {
    assert.equal(asset.url, `${CDN_BASE_URL}${asset.path}`);
    assert.equal(asset.contentType, contentType(asset.path));
    assert.equal(asset.cacheControl, cacheControl(asset.path));
    assert.equal(asset.bytes, undefined, "omit OS-dependent PNG byte counts from index.json");
  }
  const llms = readFileSync(join(root, "dist/llms.txt"), "utf8");
  assert.equal(llms, cdnLlmsTxt(expectedIndex), "dist/llms.txt is stale: npm run build");
  assert.ok(llms.includes(`${CDN_BASE_URL}index.json`));
  assert.ok(llms.includes(`${CDN_BASE_URL}fonts/fonts.css`));
  assert.ok(llms.includes(`${CDN_BASE_URL}signature/index.html`));
  assert.ok(llms.includes(`${CDN_SCHEMAS_URL}brand-manifest-v1.json`));
  for (const kept of ["DESIGN.md", "manifest.json", "manifest/", "photography/", "wallpaper/", "keycloak/"]) {
    assert.ok(!llms.includes(kept) && !indexRaw.includes(kept), `${kept} must not appear in CDN index`);
  }
});
