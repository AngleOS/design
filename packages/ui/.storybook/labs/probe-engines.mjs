// design#147: the Labs/CSS-first overlays stories in Chromium, Firefox and WebKit, where vitest runs Chromium alone.
// Each story's play function runs as Storybook loads it; this reads whether it passed, then presses Escape for real
// (a hint popover's light dismiss ignores userEvent's untrusted key), scrolls a trigger out of view and taps a trigger
// on a touch screen.
//   npm run build-storybook -- -o /tmp/sb && node .storybook/labs/probe-engines.mjs /tmp/sb
// PROBE_WEBKIT=<path to pw_run.sh> points at a WebKit build whose libraries this host lacks.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium, firefox, webkit } from "playwright";

const dir = process.argv[2];
if (!dir) throw new Error("usage: probe-engines.mjs <storybook-static dir>");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try {
    const body = await readFile(join(dir, path === "/" ? "index.html" : path));
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

const stories = ["findings", "tooltip", "tooltip-edges", "tooltip-in-top-layer", "toasts", "toast-over-top-layer"];
const story = (id) => `${base}/iframe.html?id=labs-css-first-overlays--${id}&viewMode=story`;

// Storybook's preview reports a play function's end on its channel; the interactions addon's status is the simplest
// thing to read from outside: the error display shows when a play throws.
async function play(page, id) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(story(id));
  const outcome = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const channel = window.__STORYBOOK_ADDONS_CHANNEL__;
        const done = (result) => resolve(result);
        channel.on("storyRendered", () => done("pass"));
        channel.on("playFunctionThrewException", (e) => done(`fail: ${e?.message ?? e}`));
        channel.on("storyThrewException", (e) => done(`fail: ${e?.message ?? e}`));
        channel.on("storyErrored", (e) => done(`fail: ${e?.title ?? e}`));
        setTimeout(() => done("timeout"), 20_000);
      }),
  );
  return errors.length ? `${outcome} (page errors: ${errors.join("; ")})` : outcome;
}

// `manual` is Safari before 27.3's path, where popover="hint" reads back as "manual" and the tooltip handles Escape.
async function escapeCloses(browser, manual) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  if (manual) {
    await context.addInitScript(() => {
      const set = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (name, value) {
        return set.call(this, name, name === "popover" && value === "hint" ? "manual" : value);
      };
    });
  }
  const page = await context.newPage();
  await page.goto(story("tooltip"));
  await page.waitForFunction(() => document.querySelector(".lab-tooltip"));
  await page.keyboard.press("Tab");
  const opened = await page.waitForFunction(() => document.querySelector(".lab-tooltip:popover-open"), null, { timeout: 3000 }).then(() => true, () => false);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const result = await page.evaluate(
    (opened) => {
      const tip = document.querySelector(".lab-tooltip");
      return { mode: tip.popover, openedOnTab: opened, closedOnEscape: !tip.matches(":popover-open"), focusStays: document.activeElement?.textContent === "CSS tooltip" };
    },
    opened,
  );
  await context.close();
  return result;
}

// The trigger scrolled out of its scrolling box: is the tooltip still painted? Compares a screenshot of its box with
// one after hiding it, since WebKit's hit testing still finds an element it doesn't paint.
// The play opens that tooltip and scrolls the box itself, so this waits for the play to end first.
async function scrolledOut(page) {
  const outcome = await play(page, "tooltip-edges");
  const tip = page.locator(".lab-tooltip", { hasText: "Follows its trigger" });
  const scroller = page.getByTestId("scroller");
  await scroller.evaluate((el) => (el.scrollTop = 400));
  await page.waitForTimeout(300);
  const open = await tip.evaluate((el) => el.matches(":popover-open"));
  const box = await tip.boundingBox();
  const triggerOut = await page.evaluate(() => {
    const trigger = [...document.querySelectorAll("button")].find((b) => b.textContent === "In a scroller");
    const scroller = document.querySelector("[data-testid=scroller]");
    return trigger.getBoundingClientRect().bottom < scroller.getBoundingClientRect().top;
  });
  if (!box?.width || box.y + box.height <= 0) return { play: outcome, triggerOut, open, stillPainted: false, box };
  const shown = await page.screenshot({ clip: box });
  await tip.evaluate((el) => el.hidePopover());
  await page.waitForTimeout(300);
  return { play: outcome, triggerOut, open, box, stillPainted: !shown.equals(await page.screenshot({ clip: box })) };
}

// A tap on a phone: no tooltip (as Radix), and the toast region sits at the top, below a 4rem bar.
async function touch(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browser.browserType().name() !== "firefox" });
  const page = await context.newPage();
  await page.goto(story("toasts"));
  await page.waitForSelector("text=CSS toast with Undo");
  await page.tap("text=CSS toast with Undo");
  await page.waitForSelector(".lab-toast");
  const toastTop = await page.evaluate(() => Math.round(document.querySelector(".lab-toast").getBoundingClientRect().top));
  await page.goto(story("tooltip"));
  await page.waitForSelector("text=CSS tooltip");
  await page.tap("text=CSS tooltip");
  await page.waitForTimeout(300);
  const tooltipOnTap = await page.evaluate(() => !!document.querySelector(".lab-tooltip:popover-open"));
  await context.close();
  return { toastTop, tooltipOnTap };
}

const engines = [
  [chromium, {}],
  [firefox, {}],
  [webkit, process.env.PROBE_WEBKIT ? { executablePath: process.env.PROBE_WEBKIT } : {}],
];
for (const [type, options] of engines) {
  const browser = await type.launch(options);
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const results = {};
  for (const id of stories) results[id] = await play(page, id);
  const row = { engine: `${type.name()} ${browser.version()}`, plays: results, escape: await escapeCloses(browser, false), escapeManual: await escapeCloses(browser, true), scrolledOut: await scrolledOut(page), touch: await touch(browser) };
  console.log(JSON.stringify(row, null, 2));
  await browser.close();
}
server.close();
