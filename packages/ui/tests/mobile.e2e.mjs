// The keyboard engine on an emulated iPhone and Pixel, in headless Chromium against the built Storybook
// (`npm run build-storybook`, then `npm run test:mobile`; CI's ui job runs both). Chromium can't open a software
// keyboard, so each test opens one as the browser would: on the iPhone a stand-in visualViewport shrinks and pans
// while the layout viewport stays full height (iOS Safari), and on the Pixel the window itself shrinks (Android
// Chrome with interactive-widget=resizes-content). Storybook plays each story's play function as it opens, so a test
// starts from where the play left the page. The real-device check is the owner's (design#131).
import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";

const root = fileURLToPath(new URL("../storybook-static/", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png" };

// iOS Safari's keyboard: the visual viewport shrinks and pans, the layout viewport (innerHeight) doesn't move.
// window.__keyboard({ height, offsetTop }) opens or pans it; window.__keyboard(null) closes it.
function fakeSafariKeyboard() {
  const real = window.visualViewport;
  const fake = new EventTarget();
  let keyboard = null;
  for (const key of ["width", "height", "offsetLeft", "offsetTop", "pageLeft", "pageTop", "scale"])
    Object.defineProperty(fake, key, { get: () => (keyboard && key in keyboard ? keyboard[key] : real[key]) });
  for (const type of ["resize", "scroll"]) real.addEventListener(type, () => fake.dispatchEvent(new Event(type)));
  Object.defineProperty(window, "visualViewport", { get: () => fake, configurable: true });
  window.__keyboard = (next) => {
    keyboard = next;
    fake.dispatchEvent(new Event("resize"));
  };
}

const iPhone = { ...devices["iPhone 15"], defaultBrowserType: undefined };
const pixel = devices["Pixel 7"];
const KEYBOARD_PX = 300;
// The sheet's and the dialog's glide (keyboard-follow, 250 ms) and their open animation, with room to spare.
const SETTLE_MS = 600;

let server;
let base;
let browser;

before(async () => {
  assert.ok(existsSync(join(root, "iframe.html")), "build Storybook first: npm run build-storybook");
  server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    let file = join(root, path);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  server?.close();
});

// The story once its play has finished, which is when `field` has `value` and focus.
async function open(device, story, field, value) {
  const context = await browser.newContext(device);
  if (device === iPhone) await context.addInitScript(fakeSafariKeyboard);
  const page = await context.newPage();
  await page.goto(`${base}/iframe.html?id=${story}&viewMode=story`);
  const played = page.getByLabel(field, { exact: true });
  await played.waitFor();
  await page.waitForFunction(
    ([element, v]) => element.value === v && document.activeElement === element,
    [await played.elementHandle(), value],
  );
  return page;
}

// Closes the dialog or sheet a play left open.
async function close(page) {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
}

const published = (page, property) =>
  page.evaluate((p) => document.documentElement.style.getPropertyValue(p), property);
const box = async (locator) => {
  const b = await locator.boundingBox();
  assert.ok(b, "not on the page");
  return { top: b.y, bottom: b.y + b.height, middle: b.y + b.height / 2 };
};
const near = (actual, expected, what) =>
  assert.ok(Math.abs(actual - expected) <= 2, `${what}: ${actual.toFixed(1)}, expected ${expected}`);

async function safariKeyboard(page, offsetTop = 0) {
  const layout = await page.evaluate(() => innerHeight);
  const height = layout - KEYBOARD_PX;
  await page.evaluate((k) => window.__keyboard(k), { height, offsetTop });
  await page.waitForTimeout(SETTLE_MS);
  return { top: offsetTop, bottom: offsetTop + height };
}

const FIELDS = ["foundations-keyboard--fields", "Delivery note", "Leave by the door"];
const SHEETS = ["foundations-keyboard--dialogs-and-sheets", "Comment", "Looks good"];
const COMPOSER = ["components-keyboardframe--composer", "Message", ""];

describe("on a phone", () => {
  test("every text field is at least 16 px, so Safari doesn't zoom into it", async () => {
    for (const device of [iPhone, pixel]) {
      const page = await open(device, ...FIELDS);
      const sizes = await page.$$eval("input, textarea", (fields) =>
        fields.map((f) => [f.id || f.getAttribute("aria-label"), parseFloat(getComputedStyle(f).fontSize)]),
      );
      assert.ok(sizes.length >= 5, `${sizes.length} fields`);
      for (const [field, size] of sizes) assert.ok(size >= 16, `${field}: ${size}px`);
      await page.context().close();
    }
  });
});

describe("iOS Safari's keyboard (emulated)", () => {
  test("reveals a field the keyboard would cover, and never scrolls the page back", async () => {
    const page = await open(iPhone, ...FIELDS);
    await page.getByLabel("Delivery note").blur();
    await page.evaluate(() => scrollTo(0, 0));
    // Notes has page below it to scroll: a field at the page's very foot is Safari's to pan into view.
    const notes = page.getByLabel("Notes");
    await notes.tap();
    const covered = (await page.evaluate(() => innerHeight)) - KEYBOARD_PX;
    assert.ok((await box(notes)).bottom > covered, "Notes isn't under the keyboard to begin with");
    const keyboard = await safariKeyboard(page);
    assert.equal(await published(page, "--keyboard-inset"), `${KEYBOARD_PX}px`);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.keyboard), "open");
    // A smooth scroll, which can outlast SETTLE_MS. Chromium ignores a textarea's scroll-margin (it is a scroll
    // container itself), so Notes lands on the keyboard's edge here rather than 16 px above it.
    await page
      .waitForFunction(([field, bottom]) => field.getBoundingClientRect().bottom <= bottom + 1, [await notes.elementHandle(), keyboard.bottom], { timeout: 3000 })
      .catch(async () => assert.fail(`Notes' foot ${(await box(notes)).bottom} is under the keyboard (${keyboard.bottom})`));
    assert.ok((await page.evaluate(() => scrollY)) > 0, "the page scrolled back to the top");
    await page.context().close();
  });

  test("a bottom sheet rides on the keyboard as Safari pans the page", async () => {
    const page = await open(iPhone, ...SHEETS);
    const sheet = page.getByRole("dialog", { name: "Add a comment" });
    for (const offsetTop of [0, 120]) {
      const keyboard = await safariKeyboard(page, offsetTop);
      near((await box(sheet)).bottom, keyboard.bottom, `the sheet's foot, panned ${offsetTop}px`);
    }
    await page.context().close();
  });

  test("a dialog stays centred in what the keyboard leaves", async () => {
    const page = await open(iPhone, ...SHEETS);
    await close(page);
    await page.getByRole("button", { name: "Edit address" }).tap();
    const dialog = page.getByRole("dialog", { name: "Edit address" });
    await page.getByLabel("Street").tap();
    for (const offsetTop of [0, 120]) {
      const keyboard = await safariKeyboard(page, offsetTop);
      near((await box(dialog)).middle, (keyboard.top + keyboard.bottom) / 2, `the dialog's middle, panned ${offsetTop}px`);
    }
    await page.context().close();
  });

  test("KeyboardFrame keeps its header in view, its footer on the keyboard and the latest message above it", async () => {
    const page = await open(iPhone, ...COMPOSER);
    const keyboard = await safariKeyboard(page, 120);
    near((await box(page.locator("[data-slot=keyboard-frame]"))).top, keyboard.top, "the frame's top");
    near((await box(page.locator("[data-slot=keyboard-frame-footer]"))).bottom, keyboard.bottom, "the footer's foot");
    // The body glides to its end (a smooth scroll).
    await page.waitForFunction(() => {
      const log = document.querySelector("[role=log]");
      return log.scrollHeight - log.scrollTop - log.clientHeight <= 1;
    });
    await page.context().close();
  });

  test("KeyboardFrame follows a new message to the end, and leaves a reader who scrolled back where they are", async () => {
    const page = await open(iPhone, ...COMPOSER);
    await safariKeyboard(page, 120);
    const log = page.getByRole("log", { name: "Messages" });
    const atEnd = () =>
      page.waitForFunction(() => {
        const l = document.querySelector("[role=log]");
        return l.scrollHeight - l.scrollTop - l.clientHeight <= 1;
      });
    const message = page.getByRole("textbox", { name: "Message" });
    const send = async (text) => {
      await message.fill(text);
      await message.press("Enter");
      await log.getByText(text).waitFor();
    };
    await atEnd();

    await send("The printer confirmed Thursday.");
    await atEnd();
    const footer = await box(page.locator("[data-slot=keyboard-frame-footer]"));
    assert.ok((await box(log.getByText("The printer confirmed Thursday."))).bottom <= footer.top, "the new message is under the footer");

    await log.evaluate((l) => l.scrollTo({ top: 0 }));
    await page.waitForTimeout(100);
    await send("Proofs are back on Friday.");
    await page.waitForTimeout(SETTLE_MS);
    assert.equal(await log.evaluate((l) => l.scrollTop), 0, "the reader who scrolled back was moved");
    await page.context().close();
  });
});

describe("Android Chrome's keyboard (emulated: the window shrinks)", () => {
  test("a sheet stays a sheet, sits on the keyboard and isn't lifted twice", async () => {
    const page = await open(pixel, ...SHEETS);
    await close(page);
    await page.getByRole("button", { name: "Rename project" }).tap();
    await page.getByLabel("Project name").tap();
    const { width, height } = pixel.viewport;
    await page.setViewportSize({ width, height: height - KEYBOARD_PX });
    await page.waitForTimeout(SETTLE_MS);
    const sheet = page.locator("[data-slot=sheet-content]");
    assert.equal(await sheet.count(), 1, "it became a centred dialog");
    assert.equal(await published(page, "--keyboard-inset"), "0px");
    near((await box(sheet)).bottom, height - KEYBOARD_PX, "the sheet's foot");
    await page.context().close();
  });
});
