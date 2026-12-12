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
const PAGE_COMPOSER = ["foundations-keyboard--composer", "Comment", "Line one\nLine two"];
const COMPOSER = ["components-keyboardframe--composer", "Message", ""];

describe("on a phone", () => {
  test("every text field and composer is at least 16 px, so Safari doesn't zoom into it", async () => {
    for (const device of [iPhone, pixel]) {
      for (const story of [FIELDS, PAGE_COMPOSER, COMPOSER]) {
        const page = await open(device, ...story);
        const sizes = await page.$$eval("input, textarea", (fields) =>
          fields.map((f) => [f.id || f.getAttribute("aria-label"), parseFloat(getComputedStyle(f).fontSize)]),
        );
        assert.ok(sizes.length >= 1, `${story[0]}: ${sizes.length} fields`);
        for (const [field, size] of sizes) assert.ok(size >= 16, `${story[0]} ${field}: ${size}px`);
        await page.context().close();
      }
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
      // On a touch screen Composer leaves Enter to insert a newline and sends from the Send button.
      await page.getByRole("button", { name: "Send" }).tap();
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

  test("Composer stays above the keyboard on every frame while Safari pans and while growing up to 40% of --visible-height", async () => {
    const page = await open(iPhone, ...COMPOSER);
    const message = page.getByRole("textbox", { name: "Message" });
    assert.equal(await message.getAttribute("enterkeyhint"), "enter");

    // Open the keyboard and let its initial glide finish.
    const keyboard = await safariKeyboard(page, 0);
    const visibleHeight = keyboard.bottom - keyboard.top;
    const readout = page.locator("[aria-label='Keyboard readout']");
    const underBefore = Number(await readout.getAttribute("data-under-keyboard-frames"));

    // Sample the composer footer's bottom edge against visualViewport.offsetTop + visualViewport.height on every
    // painted frame (queued from resize/scroll after the keyboard engine's own listener, so each frame is sampled
    // after publish() writes CSS variables and right before paint) while Safari pans and while the composer grows.
    await page.evaluate(() => {
      const footer = document.querySelector("[data-slot=keyboard-frame-footer]");
      window.__samples = [];
      let raf = 0;
      const sample = () => {
        raf = 0;
        const v = window.visualViewport;
        window.__samples.push(footer.getBoundingClientRect().bottom - (v.offsetTop + v.height));
      };
      const onChange = () => {
        if (raf === 0) raf = requestAnimationFrame(sample);
      };
      window.__sampleNow = onChange;
      window.visualViewport.addEventListener("resize", onChange);
      window.visualViewport.addEventListener("scroll", onChange);
      const observer = new ResizeObserver(onChange);
      observer.observe(footer);
      window.__stopSampling = () => {
        window.visualViewport.removeEventListener("resize", onChange);
        window.visualViewport.removeEventListener("scroll", onChange);
        observer.disconnect();
        if (raf !== 0) cancelAnimationFrame(raf);
      };
    });

    // Pan down and back up: KeyboardFrameFooter's combined translate keeps it invariant with zero frames under.
    // Wait two real animation frames per step so headless Chromium always samples every step even under CPU load.
    const twoFrames = () =>
      page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    for (const offsetTop of [40, 80, 120, 60, 0]) {
      await page.evaluate(
        ([height, top]) => window.__keyboard({ height, offsetTop: top }),
        [visibleHeight, offsetTop],
      );
      await twoFrames();
    }

    const beforeHeight = await message.evaluate((el) => el.getBoundingClientRect().height);
    const manyLines = Array.from({ length: 14 }, (_, i) => `Line ${i + 1} of the reply`).join("\n");
    await message.fill(manyLines);
    await message.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length));
    await twoFrames();

    const { samples, maxOverlap } = await page.evaluate(() => {
      window.__stopSampling();
      const max = Math.max(-Infinity, ...window.__samples);
      return { samples: window.__samples.length, maxOverlap: max };
    });
    assert.ok(samples >= 6, `expected >= 6 painted-frame samples across pans and growth, got ${samples}`);
    assert.ok(maxOverlap <= 2, `composer dipped ${maxOverlap.toFixed(1)}px under the keyboard`);
    // The on-screen readout also records no new under-keyboard frames during panning and growth.
    assert.equal(
      Number(await readout.getAttribute("data-under-keyboard-frames")),
      underBefore,
      "readout recorded under-keyboard frames during panning or growth",
    );

    const metrics = await message.evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
      scrollTop: el.scrollTop,
    }));
    assert.ok(metrics.height > beforeHeight + 40, `composer didn't grow: ${beforeHeight} -> ${metrics.height}`);
    assert.ok(
      metrics.height <= visibleHeight * 0.4 + 2,
      `composer exceeded 40% of visibleHeight (${visibleHeight * 0.4}): ${metrics.height}`,
    );
    assert.ok(metrics.scrollHeight > metrics.clientHeight, "expected 14 lines to overflow max-height");
    assert.ok(
      metrics.scrollTop + metrics.clientHeight >= metrics.scrollHeight - 2,
      `caret at end not visible: scrollTop=${metrics.scrollTop}, clientHeight=${metrics.clientHeight}, scrollHeight=${metrics.scrollHeight}`,
    );

    // Reader at the end stays above the grown composer; a reader who scrolled back keeps their place.
    const log = page.getByRole("log", { name: "Messages" });
    await page.waitForFunction(() => {
      const l = document.querySelector("[role=log]");
      return l.scrollHeight - l.scrollTop - l.clientHeight <= 1;
    });
    const footer = await box(page.locator("[data-slot=keyboard-frame-footer]"));
    const lastMessage = log.locator("li").last();
    assert.ok((await box(lastMessage)).bottom <= footer.top + 1, "latest message went under the grown composer");

    await log.evaluate((l) => l.scrollTo({ top: 0 }));
    await page.waitForTimeout(100);
    await message.fill(`${manyLines}\nOne more line`);
    await page.waitForTimeout(200);
    assert.equal(await log.evaluate((l) => l.scrollTop), 0, "growing composer moved a reader who scrolled back");

    await page.context().close();
  });

  test("Composer grows via its JS fallback when the browser lacks CSS field-sizing: content", async () => {
    const context = await browser.newContext(iPhone);
    await context.addInitScript(fakeSafariKeyboard);
    await context.addInitScript(() => {
      const orig = CSS.supports.bind(CSS);
      CSS.supports = (...args) => {
        if (String(args[0]).includes("field-sizing")) return false;
        return orig(...args);
      };
    });
    const page = await context.newPage();
    await page.goto(`${base}/iframe.html?id=${COMPOSER[0]}&viewMode=story`);
    await page.addStyleTag({ content: "textarea { field-sizing: fixed !important; }" });
    const message = page.getByRole("textbox", { name: "Message" });
    await message.waitFor();
    await page.waitForFunction(
      ([el]) => el.value === "" && document.activeElement === el,
      [await message.elementHandle()],
    );

    const keyboard = await safariKeyboard(page, 0);
    const visibleHeight = keyboard.bottom - keyboard.top;
    const oneLine = await message.evaluate((el) => el.getBoundingClientRect().height);
    const lines = Array.from({ length: 10 }, (_, i) => `Fallback line ${i + 1}`).join("\n");
    await message.fill(lines);
    await page.waitForTimeout(150);

    const grown = await message.evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      inlineHeight: el.style.height,
    }));
    assert.ok(grown.inlineHeight.endsWith("px"), `expected inline fallback height, got "${grown.inlineHeight}"`);
    assert.ok(grown.height > oneLine + 40, `fallback didn't grow: ${oneLine} -> ${grown.height}`);
    assert.ok(grown.height <= visibleHeight * 0.4 + 2, `fallback exceeded 40% cap: ${grown.height}`);

    await page.getByRole("button", { name: "Send" }).tap();
    await page.waitForTimeout(150);
    assert.equal(await message.evaluate((el) => el.style.height), "", "fallback height wasn't cleared on send");
    await context.close();
  });

  test("a page-level Composer stays above the keyboard as it grows", async () => {
    const page = await open(iPhone, ...PAGE_COMPOSER);
    const comment = page.getByRole("textbox", { name: "Comment" });
    await comment.blur();
    await page.evaluate(() => scrollTo(0, 0));
    const reply = page.getByRole("textbox", { name: "Reply" });
    await reply.tap();
    const keyboard = await safariKeyboard(page, 0);
    await reply.fill(Array.from({ length: 8 }, (_, i) => `Reply line ${i + 1}`).join("\n"));
    await page.waitForTimeout(200);
    assert.ok((await box(reply)).bottom <= keyboard.bottom + 1, "growing page composer went under the keyboard");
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

  test("KeyboardFrame with Composer sits on the shrunk window, grows up to 40% and keeps the caret visible", async () => {
    const page = await open(pixel, ...COMPOSER);
    const { width, height } = pixel.viewport;
    const shrunk = height - KEYBOARD_PX;
    await page.setViewportSize({ width, height: shrunk });
    await page.waitForTimeout(SETTLE_MS);
    assert.equal(await published(page, "--keyboard-inset"), "0px");
    near((await box(page.locator("[data-slot=keyboard-frame-footer]"))).bottom, shrunk, "the footer's foot");

    const message = page.getByRole("textbox", { name: "Message" });
    const lines = Array.from({ length: 14 }, (_, i) => `Android line ${i + 1}`).join("\n");
    await message.fill(lines);
    await message.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length));
    await page.waitForTimeout(200);

    const metrics = await message.evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
      scrollTop: el.scrollTop,
    }));
    assert.ok(metrics.height <= shrunk * 0.4 + 2, `Android composer exceeded 40% cap: ${metrics.height}`);
    assert.ok(metrics.scrollTop + metrics.clientHeight >= metrics.scrollHeight - 2, "Android caret not visible");
    near((await box(page.locator("[data-slot=keyboard-frame-footer]"))).bottom, shrunk, "grown footer's foot");
    await page.context().close();
  });
});
