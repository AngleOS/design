// Tests for @angleos/brand/manifest/init and angle-brand-manifest / angle-brand init CLI (design#217).
// All website-extraction tests run against an in-process local node:http fixture server — never the live web.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function runCli(scriptPath, args) {
  try {
    const { stdout, stderr } = await execFileAsync("node", [scriptPath, ...args], { encoding: "utf8" });
    return { status: 0, stdout, stderr };
  } catch (err) {
    return { status: err.code ?? 1, stdout: err.stdout ?? "", stderr: err.stderr ?? "" };
  }
}
import { checkThemeContrast, checkThemeTokens } from "@angleos/ui/checks";
import { designMd } from "@angleos/ui/design-md";
import { createBrand, validateBrandManifest } from "@angleos/brand/manifest";
import {
  USER_AGENT,
  buildBrandTemplate,
  contrastRatio,
  encodePlaceholderEmailPng,
  initBrand,
  openFontMatch,
  parseCssColorToHex,
  permitsRobots,
} from "@angleos/brand/manifest/init";

const root = new URL("..", import.meta.url).pathname;
const manifestCliPath = join(root, "lib/manifest-cli.js");
const brandCliPath = join(root, "lib/cli.js");

const SAMPLE_PNG = encodePlaceholderEmailPng({ width: 180, height: 180, accentHex: "#0E7490", inkHex: "#111111" });

/** Minimal valid JPEG (SOI + SOF0 with 600x200 dims + EOI) for og:image fixture tests. */
function makeMinimalJpeg(width, height) {
  return Buffer.from([
    0xff, 0xd8, // SOI
    0xff, 0xc0, // SOF0
    0x00, 0x11, // length 17
    0x08, // 8-bit precision
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, // 3 components
    0x01, 0x11, 0x00,
    0x02, 0x11, 0x00,
    0x03, 0x11, 0x00,
    0xff, 0xd9, // EOI
  ]);
}

const SAMPLE_JPG = makeMinimalJpeg(600, 200);
const FAKE_WOFF2 = Buffer.from("wOF2\x00\x01\x00\x00fixture-font-bytes");
const CYRILLIC_WOFF2 = Buffer.from("wOF2\x00\x01\x00\x00cyrillic-subset-bytes");
const LATIN_WOFF2 = Buffer.from("wOF2\x00\x01\x00\x00latin-subset-bytes");
const FAKE_OFL = "SIL Open Font License (OFL) Version 1.1\nFixture license text.\n";

const HEADER_LOGO_SVG = `<svg viewBox="0 0 180 40" width="180" height="40"><script>alert(1)</script><rect x="2" y="6" width="28" height="28" fill="#1B6B50" onclick="evil()"/><text x="40" y="27" fill="#111111">Harbor</text></svg>`;
const ICON_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#1B6B50"/></svg>`;

let server;
let baseUrl;
const seenUserAgents = [];
const seenPaths = [];

before(async () => {
  server = createServer((req, res) => {
    seenUserAgents.push(req.headers["user-agent"]);
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    seenPaths.push(url.pathname + url.search);

    const send = (status, type, body) => {
      res.writeHead(status, { "content-type": type });
      res.end(body);
    };

    // Robots.txt allows everything except /blocked/
    if (url.pathname === "/robots.txt") {
      return send(200, "text/plain", "User-agent: *\nDisallow: /blocked/\nAllow: /\n");
    }

    // Site A: complete site with header inline SVG, icon SVG, light ground, brand primary CSS var, and hosted open font
    if (url.pathname === "/complete/") {
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html>
        <html>
          <head>
            <title>Home | Harbor Works</title>
            <meta property="og:site_name" content="Harbor Works">
            <link rel="icon" type="image/svg+xml" href="/complete/favicon.svg">
            <link rel="stylesheet" href="/complete/styles.css">
          </head>
          <body>
            <header><a class="brand-logo" href="/">${HEADER_LOGO_SVG}</a></header>
            <main><h1>Harbor Works</h1></main>
          </body>
        </html>`,
      );
    }
    if (url.pathname === "/complete/favicon.svg") return send(200, "image/svg+xml", ICON_LOGO_SVG);
    if (url.pathname === "/complete/styles.css") {
      return send(
        200,
        "text/css",
        `@font-face {
          font-family: "DM Sans";
          font-style: normal;
          font-weight: 400;
          src: url("/complete/fonts/dm-sans-400.woff2") format("woff2");
        }
        @font-face {
          font-family: "DM Sans";
          font-style: normal;
          font-weight: 700;
          src: url("/complete/fonts/dm-sans-700.woff2") format("woff2");
        }
        :root {
          --background: #FAF8F5;
          --brand-primary: #1B6B50;
          --font-sans: "DM Sans", sans-serif;
        }
        .dark {
          --background: #0D1110;
          --brand-primary: #5FD1A5;
        }
        body { background: var(--background); font-family: var(--font-sans); }`,
      );
    }
    if (url.pathname === "/complete/fonts/dm-sans-400.woff2" || url.pathname === "/complete/fonts/dm-sans-700.woff2") {
      return send(200, "font/woff2", FAKE_WOFF2);
    }
    if (url.pathname === "/complete/fonts/OFL.txt") return send(200, "text/plain", FAKE_OFL);

    // Site B: partial site — apple-touch-icon PNG, dark ground, no accent colour, proprietary font
    if (url.pathname === "/partial/") {
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html>
        <html>
          <head>
            <title>Northwind — Cloud Tools</title>
            <link rel="apple-touch-icon" href="/partial/apple-touch-icon.png">
            <style>
              @font-face {
                font-family: "Proxima Nova";
                font-weight: 400;
                src: url("/partial/fonts/proxima.woff2") format("woff2");
              }
              body { background-color: #101418; color: #f5f5f5; font-family: "Proxima Nova", sans-serif; }
            </style>
          </head>
          <body><header><span>Northwind</span></header></body>
        </html>`,
      );
    }
    if (url.pathname === "/partial/apple-touch-icon.png") return send(200, "image/png", SAMPLE_PNG);
    if (url.pathname === "/partial/fonts/proxima.woff2") return send(200, "font/woff2", FAKE_WOFF2);

    // Site C: og:image JPEG fallback + meta theme-color + local Google-Fonts-style css2 link
    if (url.pathname === "/og-site/") {
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html>
        <html>
          <head>
            <title>Ember Studio</title>
            <meta name="theme-color" content="#C2410C">
            <meta property="og:image" content="/og-site/share.jpg">
            <link rel="stylesheet" href="/css2?family=Space+Grotesk:wght@400;700">
          </head>
          <body><h1>Ember</h1></body>
        </html>`,
      );
    }
    if (url.pathname === "/og-site/share.jpg") return send(200, "image/jpeg", SAMPLE_JPG);
    if (url.pathname === "/css2") {
      return send(
        200,
        "text/css",
        `@font-face {
          font-family: 'Space Grotesk';
          font-style: normal;
          font-weight: 400;
          src: url(/gf/space-grotesk-400.woff2) format('woff2');
        }
        @font-face {
          font-family: 'Space Grotesk';
          font-style: normal;
          font-weight: 700;
          src: url(/gf/space-grotesk-700.woff2) format('woff2');
        }`,
      );
    }
    if (url.pathname === "/gf/space-grotesk-400.woff2" || url.pathname === "/gf/space-grotesk-700.woff2") {
      return send(200, "font/woff2", FAKE_WOFF2);
    }

    // Site D: icon-only SVG site (no header SVG) + linked header fallback absent + bright yellow accent (#E3EF26)
    if (url.pathname === "/icon-only/") {
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html>
        <html>
          <head>
            <title>Sunbeam</title>
            <link rel="icon" type="image/svg+xml" href="/icon-only/mark.svg">
            <style>:root { --accent: #E3EF26; --background: #FFFFFF; }</style>
          </head>
          <body><header><span>Sunbeam</span></header></body>
        </html>`,
      );
    }
    if (url.pathname === "/icon-only/mark.svg") return send(200, "image/svg+xml", ICON_LOGO_SVG);

    // Site E: bare page with nothing extractable except title
    if (url.pathname === "/empty/") {
      return send(200, "text/html; charset=utf-8", "<!doctype html><html><head><title>Plain Co</title></head><body>Hi</body></html>");
    }

    // Site E: disallowed by robots.txt
    if (url.pathname === "/blocked/") {
      return send(200, "text/html; charset=utf-8", "<html><head><title>Secret</title></head></html>");
    }

    // Site F: SPA 200-OK HTML fallback containing "ofl" ("autoflow") + proprietary font and unknown font
    if (url.pathname === "/spa/") {
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html>
        <html>
          <head>
            <title>SpaApp</title>
            <style>
              /* autoflow layout */
              @font-face {
                font-family: "Proxima Nova";
                font-weight: 400;
                src: url("/spa/fonts/proxima.woff2") format("woff2");
              }
              @font-face {
                font-family: "Custom Brand Sans";
                font-weight: 400;
                src: url("/spa/fonts/custom.woff2") format("woff2");
              }
              body { font-family: "Proxima Nova", "Custom Brand Sans", sans-serif; }
            </style>
          </head>
          <body><main>SpaApp</main></body>
        </html>`,
      );
    }
    if (url.pathname === "/spa/fonts/proxima.woff2" || url.pathname === "/spa/fonts/custom.woff2") {
      return send(200, "font/woff2", FAKE_WOFF2);
    }
    if (url.pathname.startsWith("/spa/")) {
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html><html><head><script src="/chunks/autoflow-ofl-123.js"></script></head><body>SIL Open Font License mention in SPA 404 shell</body></html>`,
      );
    }

    // Site G: shared /shared-fonts/fonts/ directory with an open font's OFL.txt AND a known proprietary font
    if (url.pathname === "/shared-fonts/") {
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html>
        <html>
          <head>
            <title>Shared Dir Co</title>
            <style>
              @font-face {
                font-family: "DM Sans";
                font-weight: 400;
                src: url("/shared-fonts/fonts/dm-sans-400.woff2") format("woff2");
              }
              @font-face {
                font-family: "Proxima Nova";
                font-weight: 400;
                src: url("/shared-fonts/fonts/proxima-400.woff2") format("woff2");
              }
              body { font-family: "DM Sans", sans-serif; }
            </style>
          </head>
          <body><main>Shared Dir</main></body>
        </html>`,
      );
    }
    if (url.pathname === "/shared-fonts/fonts/dm-sans-400.woff2" || url.pathname === "/shared-fonts/fonts/proxima-400.woff2") {
      return send(200, "font/woff2", FAKE_WOFF2);
    }
    if (url.pathname === "/shared-fonts/fonts/OFL.txt") return send(200, "text/plain", FAKE_OFL);

    // Site H: edge metadata — multiline/control-char/overlong og:site_name + non-ASCII & overlong open font families
    if (url.pathname === "/edge-meta/") {
      const longSuffix = "X".repeat(150);
      const longFamily = `LongFontFamilyName${"A".repeat(130)}`;
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html>
        <html>
          <head>
            <meta property="og:site_name" content="Edge\nBrand\t\u0007 ${longSuffix}">
            <style>
              @font-face {
                font-family: "日本語フォント";
                font-weight: 400;
                src: url("/edge-meta/fonts/cjk-400.woff2") format("woff2");
              }
              @font-face {
                font-family: "${longFamily}";
                font-weight: 400;
                src: url("/edge-meta/fonts/long-400.woff2") format("woff2");
              }
            </style>
          </head>
          <body><main>Edge</main></body>
        </html>`,
      );
    }
    if (url.pathname === "/edge-meta/fonts/cjk-400.woff2" || url.pathname === "/edge-meta/fonts/long-400.woff2") {
      return send(200, "font/woff2", FAKE_WOFF2);
    }
    if (url.pathname === "/edge-meta/fonts/OFL.txt") return send(200, "text/plain", FAKE_OFL);

    // Site I: malformed % sequences + subsetted @font-face rules where cyrillic-ext precedes latin
    if (url.pathname === "/subsets/") {
      return send(
        200,
        "text/html; charset=utf-8",
        `<!doctype html>
        <html>
          <head>
            <title>Subset Studio</title>
            <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%E0%A4%A">
            <link rel="stylesheet" href="/subsets-css2?family=%E0%A4%A&family=Inter:wght@400">
          </head>
          <body><header><img src="data:image/svg+xml,%E0%A4%A" alt="broken logo"></header></body>
        </html>`,
      );
    }
    if (url.pathname === "/subsets-css2") {
      return send(
        200,
        "text/css",
        `/* cyrillic-ext */
        @font-face {
          font-family: 'Inter';
          font-style: normal;
          font-weight: 400;
          src: url(/subsets/inter-cyrillic-400.woff2) format('woff2');
          unicode-range: U+0460-052F, U+1C80-1C88;
        }
        /* latin */
        @font-face {
          font-family: 'Inter';
          font-style: normal;
          font-weight: 400;
          src: url(/subsets/inter-latin-400.woff2) format('woff2');
          unicode-range: U+0000-00FF, U+0131, U+0152-0153;
        }`,
      );
    }
    if (url.pathname === "/subsets/inter-cyrillic-400.woff2") return send(200, "font/woff2", CYRILLIC_WOFF2);
    if (url.pathname === "/subsets/inter-latin-400.woff2") return send(200, "font/woff2", LATIN_WOFF2);

    return send(404, "text/plain", "Not found");
  });

  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolveClose) => server.close(resolveClose));
});

async function withTempDirAsync(fn) {
  const dir = mkdtempSync(join(tmpdir(), "brand-init-test-"));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("pure helpers: robots.txt rules, CSS colour parsing, and open font matching", () => {
  assert.equal(permitsRobots("User-agent: *\nDisallow: /private/\nAllow: /private/brand\n", "/private/secret"), false);
  assert.equal(permitsRobots("User-agent: *\nDisallow: /private/\nAllow: /private/brand\n", "/private/brand"), true);
  assert.equal(permitsRobots("User-agent: *\nDisallow: /\nUser-agent: angle-brand\nAllow: /\n", "/"), true);

  assert.equal(parseCssColorToHex("#0bf"), "#00BBFF");
  assert.equal(parseCssColorToHex("rgb(27, 107, 80)"), "#1B6B50");
  assert.equal(parseCssColorToHex("hsl(160 60% 26%)"), "#1B6A50");
  assert.equal(parseCssColorToHex("oklch(0.62 0.14 40)"), "#CB6440");
  assert.equal(parseCssColorToHex("var(--accent)", { "--accent": "#2563EB" }), "#2563EB");
  assert.equal(parseCssColorToHex("transparent"), undefined);

  assert.equal(openFontMatch("Proxima Nova"), "Montserrat");
  assert.equal(openFontMatch("Helvetica Neue"), "Inter");
  assert.equal(openFontMatch("Completely Unknown Display"), undefined);
});

test("template mode (CLI and programmatic) writes a commented brand/ folder that validates and passes createBrand()", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "brand");
    const first = await runCli(manifestCliPath, ["brand", "init", outDir, "--name", "Acme Corp"]);
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /Created brand template for Acme Corp \(acme-corp\)/);

    for (const rel of [
      "brand.json",
      "theme.css",
      "logo/acme-corp-horizontal.svg",
      "email/acme-corp-email-light.png",
      "fonts/README.md",
      "README.md",
    ]) {
      assert.ok(existsSync(join(outDir, rel)), `expected ${rel}`);
    }

    const manifest = JSON.parse(readFileSync(join(outDir, "brand.json"), "utf8"));
    assert.deepEqual(validateBrandManifest(manifest), { valid: true, errors: [] });

    const brand = createBrand(manifest, { baseDir: outDir });
    const ui = brand.toUiTheme();
    assert.match(ui.themeCss, /\/\*[\s\S]*Replace/i);
    assert.deepEqual(checkThemeTokens(ui.themeCss, { file: "brand/theme.css" }), []);
    assert.deepEqual(checkThemeContrast(ui.themeCss, { file: "brand/theme.css" }), []);

    const email = brand.toEmailTheme();
    assert.equal(email.logo.src, "https://cdn.anglehq.net/brands/acme-corp/email/acme-corp-email-light.png");
    assert.ok(contrastRatio(email.light.foreground, email.light.background) >= 4.5);
    assert.ok(contrastRatio(email.light.caution, email.light.background) >= 4.5);
    assert.ok(contrastRatio(email.dark.foreground, email.dark.background) >= 4.5);

    const md = designMd({ theme: ui.themeCss, brand: brand.toDesignBrand(), themeImport: ui.themeImport });
    assert.match(md, /# DESIGN\.md: Acme Corp/);

    const print = brand.toPrint();
    assert.match(print.logoSvg({ lockup: "horizontal", colourway: "light" }), /<svg\b/);

    // Refuses to overwrite without --force
    const second = await runCli(manifestCliPath, ["init", outDir]);
    assert.notEqual(second.status, 0);
    assert.match(second.stderr, /Refusing to overwrite/);

    // Succeeds with --force via `angle-brand init`
    const forced = await runCli(brandCliPath, ["init", outDir, "--name", "Acme Two", "--force", "--json"]);
    assert.equal(forced.status, 0, forced.stderr);
    const parsed = JSON.parse(forced.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.slug, "acme-two");

    // Programmatic buildBrandTemplate() for pj new --client reuse
    const tpl = buildBrandTemplate({ name: "Oak & Pine", slug: "oak-pine" });
    assert.deepEqual(validateBrandManifest(tpl.manifest), { valid: true, errors: [] });
    assert.ok(tpl.files.has("brand.json") && tpl.files.has("theme.css") && tpl.files.has("fonts/README.md"));
  });
});

test("brand init --from-url on a complete local fixture extracts SVG logo, icon, accent, ground, and open fonts", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "harbor-brand");
    const run = await runCli(manifestCliPath, ["init", outDir, "--from-url", `${baseUrl}/complete/`]);
    assert.equal(run.status, 0, run.stderr);
    const stdout = run.stdout;

    assert.match(stdout, /Drafted Harbor Works \(harbor-works\)/);
    assert.match(stdout, /logo: SVG from header SVG/);
    assert.match(stdout, /accent: #1B6B50/);
    assert.match(stdout, /ground: light \(#FAF8F5\)/);
    assert.match(stdout, /DM Sans/);
    assert.doesNotMatch(stdout, /^Missing:/m);
    assert.ok(seenUserAgents.includes(USER_AGENT), "expected polite User-Agent header");

    const manifest = JSON.parse(readFileSync(join(outDir, "brand.json"), "utf8"));
    assert.deepEqual(validateBrandManifest(manifest), { valid: true, errors: [] });
    assert.equal(manifest.url, undefined, "local http:// URL must not violate https:// schema pattern");
    assert.equal(manifest.logos.horizontal, "logo/harbor-works-horizontal.svg");
    assert.equal(manifest.logos.icon, "logo/harbor-works-icon.svg");
    assert.deepEqual(manifest.fonts[0].files, ["fonts/DMSans-400.woff2", "fonts/DMSans-700.woff2"]);
    assert.equal(manifest.fonts[0].license, "OFL-1.1");
    assert.ok(existsSync(join(outDir, "fonts/DMSans-OFL.txt")), "sibling OFL.txt copied");

    // Extracted SVG is sanitized (no <script> or onclick) and standalone (xmlns added)
    const horizontalSvg = readFileSync(join(outDir, manifest.logos.horizontal), "utf8");
    assert.match(horizontalSvg, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(horizontalSvg, /<script|onclick/i);

    // Passes createBrand() and all UI/email/DESIGN.md checks
    const brand = createBrand(manifest, { baseDir: outDir });
    const ui = brand.toUiTheme();
    assert.deepEqual(checkThemeTokens(ui.themeCss, { file: "harbor/theme.css" }), []);
    assert.deepEqual(checkThemeContrast(ui.themeCss, { file: "harbor/theme.css" }), []);
    assert.match(ui.themeCss, /@font-face[\s\S]*DM Sans/);
    assert.match(ui.themeCss, /--background:\s*#FAF8F5/);
    const md = designMd({ theme: ui.themeCss, brand: brand.toDesignBrand(), themeImport: ui.themeImport });
    assert.match(md, /# DESIGN\.md: Harbor Works/);
  });
});

test("brand init --from-url handles apple-touch-icon PNG, dark ground, proprietary font refusal, and missing list", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "northwind");
    const run = await runCli(manifestCliPath, ["init", outDir, "--from-url", `${baseUrl}/partial/`]);
    assert.equal(run.status, 0, run.stderr);
    const stdout = run.stdout;

    assert.match(stdout, /Drafted Northwind \(northwind\)/);
    assert.match(stdout, /logo: PNG from apple-touch-icon/);
    assert.match(stdout, /ground: dark \(#101418\)/);
    assert.match(stdout, /Missing:/);
    assert.match(stdout, /vector SVG logo/);
    assert.match(stdout, /accent colour/);
    assert.match(stdout, /Proxima Nova \(open match: Montserrat\)/);

    const manifest = JSON.parse(readFileSync(join(outDir, "brand.json"), "utf8"));
    assert.deepEqual(validateBrandManifest(manifest), { valid: true, errors: [] });
    assert.ok(!existsSync(join(outDir, "fonts/ProximaNova-400.woff2")), "must never copy proprietary font files");
    assert.equal(manifest.logos.email.light, "email/northwind-email-light.png");
    assert.equal(manifest.logos.email.width, 56);
    assert.equal(manifest.logos.email.height, 56);

    const brand = createBrand(manifest, { baseDir: outDir });
    const ui = brand.toUiTheme();
    assert.deepEqual(checkThemeTokens(ui.themeCss, { file: "northwind/theme.css" }), []);
    assert.deepEqual(checkThemeContrast(ui.themeCss, { file: "northwind/theme.css" }), []);
    assert.match(ui.themeCss, /\.dark\s*\{[\s\S]*--background:\s*#101418/);
  });
});

test("brand init --from-url handles og:image JPEG fallback, meta theme-color, and css2 open fonts", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "ember");
    const res = await initBrand({ outDir, fromUrl: `${baseUrl}/og-site/` });

    assert.deepEqual(validateBrandManifest(res.manifest), { valid: true, errors: [] });
    assert.equal(res.found.accent, "#C2410C");
    assert.equal(res.found.logo, "JPEG from og:image");
    assert.equal(res.manifest.logos.email.light, "email/ember-studio-email-light.jpg");
    assert.equal(res.manifest.logos.email.width, 168);
    assert.equal(res.manifest.logos.email.height, 56);
    assert.deepEqual(res.manifest.fonts[0].files, ["fonts/SpaceGrotesk-400.woff2", "fonts/SpaceGrotesk-700.woff2"]);
    assert.ok(res.missing.some((m) => m.includes("ground colour")));
    assert.ok(res.missing.some((m) => m.includes("vector SVG logo")));

    const brand = createBrand(res.manifest, { baseDir: outDir });
    assert.deepEqual(checkThemeTokens(brand.toUiTheme().themeCss), []);
    assert.deepEqual(checkThemeContrast(brand.toUiTheme().themeCss), []);
  });
});

test("brand init --from-url on a bare page reports all missing items and still writes a valid draft", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "plain");
    const run = await runCli(manifestCliPath, ["init", outDir, "--from-url", `${baseUrl}/empty/`]);
    assert.equal(run.status, 0, run.stderr);
    const stdout = run.stdout;

    assert.match(stdout, /Missing:/);
    assert.match(stdout, /logo/);
    assert.match(stdout, /accent colour/);
    assert.match(stdout, /ground colour/);
    assert.match(stdout, /open-licensed font/);

    const manifest = JSON.parse(readFileSync(join(outDir, "brand.json"), "utf8"));
    assert.deepEqual(validateBrandManifest(manifest), { valid: true, errors: [] });
    const brand = createBrand(manifest, { baseDir: outDir });
    assert.deepEqual(checkThemeTokens(brand.toUiTheme().themeCss), []);
    assert.deepEqual(checkThemeContrast(brand.toUiTheme().themeCss), []);
  });
});

test("brand init --from-url falls back to a valid pure-JS email PNG when SVG rasterizer is unavailable", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "no-resvg");
    const res = await initBrand({ outDir, fromUrl: `${baseUrl}/complete/`, rasterizeSvg: false });
    assert.ok(res.missing.some((m) => /email PNG logo/i.test(m)));
    const pngBytes = readFileSync(join(outDir, res.manifest.logos.email.light));
    assert.equal(pngBytes[0], 0x89);
    assert.equal(pngBytes[1], 0x50);
    assert.equal(pngBytes[2], 0x4e);
    assert.equal(pngBytes[3], 0x47);
    assert.doesNotThrow(() => createBrand(res.manifest, { baseDir: outDir }));
  });
});

test("brand init --from-url extracts <link rel=icon> SVG and keeps WCAG AA contrast even for bright yellow accents", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "sunbeam");
    const res = await initBrand({ outDir, fromUrl: `${baseUrl}/icon-only/` });
    assert.deepEqual(validateBrandManifest(res.manifest), { valid: true, errors: [] });
    assert.equal(res.found.logo, "SVG from icon");
    assert.equal(res.found.accent, "#E3EF26");
    const brand = createBrand(res.manifest, { baseDir: outDir });
    const ui = brand.toUiTheme();
    assert.deepEqual(checkThemeTokens(ui.themeCss, { file: "sunbeam/theme.css" }), []);
    assert.deepEqual(checkThemeContrast(ui.themeCss, { file: "sunbeam/theme.css" }), []);
  });
});

test("brand init rejects invalid slugs without writing files", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "bad-slug");
    const run = await runCli(manifestCliPath, ["init", outDir, "--slug", "Bad_Slug!"]);
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /Invalid brand slug/);
    assert.ok(!existsSync(join(outDir, "brand.json")));
  });
});

test("brand init --from-url respects robots.txt and refuses disallowed URLs without fetching the page", async () => {
  await withTempDirAsync(async (tmp) => {
    const beforeLen = seenPaths.length;
    const outDir = join(tmp, "blocked");
    const run = await runCli(manifestCliPath, ["init", outDir, "--from-url", `${baseUrl}/blocked/`]);
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /robots\.txt disallows/i);
    assert.ok(!existsSync(join(outDir, "brand.json")));
    const fetchedAfter = seenPaths.slice(beforeLen);
    assert.ok(!fetchedAfter.includes("/blocked/"), "must not fetch a path disallowed by robots.txt");
  });
});

test("angle-brand-manifest CLI runs when invoked through a symlink (as installed in node_modules/.bin)", async () => {
  await withTempDirAsync(async (tmp) => {
    const binLink = join(tmp, "angle-brand-manifest");
    symlinkSync(manifestCliPath, binLink);

    const outDir = join(tmp, "symlink-brand");
    const viaNode = await runCli(binLink, ["init", outDir, "--name", "Symlink Co"]);
    assert.equal(viaNode.status, 0, viaNode.stderr);
    assert.match(viaNode.stdout, /Created brand template for Symlink Co \(symlink-co\)/);
    assert.ok(existsSync(join(outDir, "brand.json")), "must write brand.json when invoked via symlink");

    const outDir2 = join(tmp, "symlink-exec");
    const { stdout } = await execFileAsync(binLink, ["init", outDir2, "--name", "Exec Link"], { encoding: "utf8" });
    assert.match(stdout, /Created brand template for Exec Link \(exec-link\)/);
    assert.ok(existsSync(join(outDir2, "brand.json")), "must write brand.json when executed directly via symlink");
  });
});

test("brand init --from-url rejects SPA 200-OK HTML fallbacks and shared-dir sibling licenses for proprietary fonts", async () => {
  await withTempDirAsync(async (tmp) => {
    const spaDir = join(tmp, "spa");
    const spaRes = await initBrand({ outDir: spaDir, fromUrl: `${baseUrl}/spa/` });
    assert.deepEqual(validateBrandManifest(spaRes.manifest), { valid: true, errors: [] });
    assert.deepEqual(spaRes.found.fonts, []);
    assert.ok(!existsSync(join(spaDir, "fonts/ProximaNova-400.woff2")), "must not copy proprietary font on SPA fallback");
    assert.ok(!existsSync(join(spaDir, "fonts/ProximaNova-OFL.txt")), "must not write SPA HTML as OFL.txt");
    assert.ok(!existsSync(join(spaDir, "fonts/CustomBrandSans-400.woff2")), "must not treat SPA HTML as open license");
    assert.ok(!existsSync(join(spaDir, "fonts/CustomBrandSans-OFL.txt")), "must not write SPA HTML as license file");
    assert.ok(spaRes.missing.some((m) => m.includes("Proxima Nova (open match: Montserrat)")));

    const sharedDir = join(tmp, "shared");
    const sharedRes = await initBrand({ outDir: sharedDir, fromUrl: `${baseUrl}/shared-fonts/` });
    assert.deepEqual(validateBrandManifest(sharedRes.manifest), { valid: true, errors: [] });
    assert.deepEqual(sharedRes.found.fonts, ["DM Sans (sans, OFL-1.1)"]);
    assert.ok(existsSync(join(sharedDir, "fonts/DMSans-400.woff2")), "open font copied");
    assert.ok(existsSync(join(sharedDir, "fonts/DMSans-OFL.txt")), "open font OFL copied");
    assert.ok(!existsSync(join(sharedDir, "fonts/ProximaNova-400.woff2")), "must not infer open license for proprietary font from shared dir");
    assert.ok(!existsSync(join(sharedDir, "fonts/ProximaNova-OFL.txt")));
  });
});

test("brand init normalizes multiline/overlong site names, caps manifest.url at 256 chars, and sanitizes non-ASCII/long font families", async () => {
  await withTempDirAsync(async (tmp) => {
    const edgeDir = join(tmp, "edge-meta");
    const edgeRes = await initBrand({ outDir: edgeDir, fromUrl: `${baseUrl}/edge-meta/` });
    assert.deepEqual(validateBrandManifest(edgeRes.manifest), { valid: true, errors: [] });
    assert.ok(edgeRes.manifest.name.length <= 120);
    assert.doesNotMatch(edgeRes.manifest.name, /[\r\n\u0000-\u001f\u007f]/);
    assert.ok(edgeRes.manifest.logos.email.alt.length <= 120);
    assert.ok(edgeRes.manifest.fonts.every((f) => f.family.length <= 120));
    const cjkFont = edgeRes.manifest.fonts.find((f) => f.family === "日本語フォント");
    assert.ok(cjkFont, "expected non-ASCII open font family");
    assert.deepEqual(cjkFont.files, ["fonts/font-400.woff2"]);
    assert.ok(existsSync(join(edgeDir, "fonts/font-400.woff2")));
    assert.doesNotThrow(() => createBrand(edgeRes.manifest, { baseDir: edgeDir }));

    const longHttpsUrl = `https://example.com/${"a".repeat(260)}`;
    const tpl = buildBrandTemplate({ name: `Line1\nLine2\u0007 ${"Z".repeat(150)}`, url: longHttpsUrl });
    assert.deepEqual(validateBrandManifest(tpl.manifest), { valid: true, errors: [] });
    assert.equal(tpl.manifest.url, undefined, "buildBrandTemplate must omit URLs longer than 256 chars");
    assert.ok(tpl.manifest.name.length <= 120);
    assert.doesNotMatch(tpl.manifest.name, /[\r\n\u0000-\u001f\u007f]/);

    const longUrlDir = join(tmp, "long-url");
    const mockFetch = async (url) => {
      if (String(url).endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /\n", { status: 200 });
      return new Response("<!doctype html><html><head><title>Long URL Co</title></head><body>Hi</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    };
    const longRes = await initBrand({ outDir: longUrlDir, fromUrl: longHttpsUrl, fetch: mockFetch });
    assert.deepEqual(validateBrandManifest(longRes.manifest), { valid: true, errors: [] });
    assert.equal(longRes.manifest.url, undefined, "initBrand must omit URLs longer than 256 chars");
  });
});

test("brand init --from-url skips malformed percent-encodings and prefers Latin unicode-range font subsets", async () => {
  await withTempDirAsync(async (tmp) => {
    const outDir = join(tmp, "subsets");
    const res = await initBrand({ outDir, fromUrl: `${baseUrl}/subsets/` });
    assert.deepEqual(validateBrandManifest(res.manifest), { valid: true, errors: [] });
    assert.equal(res.manifest.fonts[0].family, "Inter");
    assert.deepEqual(res.manifest.fonts[0].files, ["fonts/Inter-400.woff2"]);
    const downloaded = readFileSync(join(outDir, "fonts/Inter-400.woff2"));
    assert.deepEqual(downloaded, LATIN_WOFF2, "must download latin unicode-range subset rather than cyrillic-ext");
  });
});
