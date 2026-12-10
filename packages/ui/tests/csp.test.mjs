// Toasts under a strict Content-Security-Policy (design#174): no 'unsafe-inline' styles or scripts. A small app is
// built the way a consumer's Vite build makes one (Tailwind, styles.css, a theme, the package's dist), served with the
// policy in its header, and opened in Chromium. Runs against dist/, so after `npm run build`; Chromium comes from
// `npx playwright install --only-shell chromium`, as the story tests' does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { chromium } from "playwright";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const policy = "default-src 'self'; style-src 'self'; script-src 'self'";

const html = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>CSP</title><script type="module" src="./main.js"></script></head>
  <body><div id="root"></div></body>
</html>`;

const main = `import "./app.css";
import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { Button, Toaster, toast } from "@angleos/ui";

createRoot(document.getElementById("root")).render(
  h("main", null,
    h(Button, { onClick: () => toast.success("Saved Q3 report.pdf", { action: { label: "Undo", onClick() {} } }) }, "Save"),
    h(Toaster, { duration: 60000 }),
  ),
);`;

const css = `@import "tailwindcss";
@import "@angleos/ui/styles.css";
@import "@angleos/ui/themes/neutral.css";`;

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

test("a toast renders, styled, under a CSP without 'unsafe-inline' styles", { timeout: 120_000 }, async () => {
  // Under the repo's node_modules, so the app resolves react and @angleos/ui as a consumer's would.
  const cache = join(root, "../../node_modules/.cache");
  mkdirSync(cache, { recursive: true });
  const app = mkdtempSync(join(cache, "ui-csp-"));
  const out = join(app, "dist");
  let server;
  let browser;
  try {
    writeFileSync(join(app, "index.html"), html);
    writeFileSync(join(app, "main.js"), main);
    writeFileSync(join(app, "app.css"), css);
    await build({
      configFile: false,
      logLevel: "silent",
      root: app,
      base: "./",
      plugins: [tailwindcss()],
      build: { outDir: out, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
    });

    server = createServer((request, response) => {
      const path = new URL(request.url, "http://localhost").pathname;
      const file = join(out, path === "/" ? "index.html" : path);
      try {
        const body = readFileSync(file);
        response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "content-security-policy": policy });
        response.end(body);
      } catch {
        response.writeHead(404).end();
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();

    browser = await chromium.launch();
    const page = await browser.newPage();
    const blocked = [];
    page.on("console", (message) => {
      if (/Content Security Policy/i.test(message.text())) blocked.push(message.text());
    });
    await page.addInitScript(() => {
      window.__violations = [];
      document.addEventListener("securitypolicyviolation", (event) =>
        window.__violations.push(`${event.violatedDirective} ${event.blockedURI}`),
      );
    });
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole("button", { name: "Save" }).click();

    const shown = page.locator("[data-slot=toast]", { hasText: "Saved Q3 report.pdf" });
    await shown.waitFor({ state: "visible" });
    await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-slot=toast]")).opacity === "1");
    const style = await page.evaluate(() => {
      const region = document.querySelector("[data-slot=toaster]");
      const li = region.querySelector("[data-slot=toast]");
      const probe = document.createElement("div");
      probe.className = "bg-popover";
      document.body.append(probe);
      const popover = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const box = li.getBoundingClientRect();
      return {
        open: region.matches(":popover-open"),
        regionPosition: getComputedStyle(region).position,
        position: getComputedStyle(li).position,
        background: getComputedStyle(li).backgroundColor,
        popover,
        radius: getComputedStyle(li).borderTopLeftRadius,
        right: innerWidth - box.right,
        bottom: innerHeight - box.bottom,
        styleElements: document.querySelectorAll("style").length,
        violations: window.__violations,
      };
    });

    assert.deepEqual(style.violations, []);
    assert.deepEqual(blocked, []);
    assert.equal(style.styleElements, 0, "something wrote a <style> element");
    assert.equal(style.open, true);
    assert.equal(style.regionPosition, "fixed");
    assert.equal(style.position, "absolute");
    assert.notEqual(style.popover, "rgba(0, 0, 0, 0)");
    assert.equal(style.background, style.popover);
    assert.notEqual(style.radius, "0px");
    // Bottom right, 1.5rem in.
    assert.equal(Math.round(style.right), 24);
    assert.equal(Math.round(style.bottom), 24);
  } finally {
    await browser?.close();
    server?.close();
    rmSync(app, { recursive: true, force: true });
  }
});
