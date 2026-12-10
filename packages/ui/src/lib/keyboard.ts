// The keyboard engine: the one place that measures a phone's software keyboard and publishes it to CSS, for every
// component that sits above it (dialogs, sheets, the command box, a pinned composer) and every text field it covers.
//
// Each component that needs it starts it (`startKeyboard()`, or the `useKeyboardEngine` hook); the first start
// attaches one set of listeners and the last stop removes them. While it runs it writes, once per animation frame and
// only what changed, on `<html>`:
//
//   --visible-height     the visual viewport's height: what the keyboard and the browser's bars leave of the screen
//   --visible-top        how far the browser has panned the visual viewport down the layout viewport (iOS Safari
//                        pans to show the caret rather than shrinking the page)
//   --keyboard-inset     how far the keyboard reaches up from the layout viewport's bottom, 0 when there is none
//   --sheet-safe-bottom  the home indicator's inset, or 0 while the keyboard covers it
//   data-keyboard="open" while a keyboard is up
//
// iOS Safari (a tab or an installed web app) keeps the layout viewport, `position: fixed` and `100dvh` at full height
// when the keyboard opens, and only the visual viewport shrinks. Android Chrome with `interactive-widget=
// resizes-content` (README, "Phones and the keyboard") shrinks the layout viewport itself, so the inset there is 0 and
// the page reflows on its own. A Chromium app that opted into `navigator.virtualKeyboard.overlaysContent` gets the
// keyboard's own rectangle, which is exact and early.

/** What the engine publishes, in whole CSS pixels. */
export type KeyboardState = {
  /** A software keyboard covers part of the page. */
  open: boolean;
  /** How far the keyboard reaches up from the layout viewport's bottom. */
  inset: number;
  /** The visual viewport's height. */
  visibleHeight: number;
  /** How far the visual viewport is panned down the layout viewport. */
  visibleTop: number;
};

// Less than this between the layout and the visual viewport is rounding, not a keyboard. It only counts while a text
// field has focus, so a browser's toolbar collapsing or a desktop scrollbar never reads as one, and a keyboard with a
// small footprint (an iPad's shortcut bar over a hardware keyboard, about 55 px) still does.
export const KEYBOARD_SLACK_PX = 8;

/**
 * What the engine publishes for a layout viewport `layoutHeight` tall and the visual viewport inside it, while a text
 * field has focus (`editing`) or not. `overlay` is the keyboard's height when the browser reports it directly (the
 * VirtualKeyboard API). Returns `undefined` while the page is pinch-zoomed, when the layout should stay as it is.
 */
export function keyboardLayout({
  layoutHeight,
  viewport,
  editing,
  overlay,
}: {
  layoutHeight: number;
  viewport: Pick<VisualViewport, "height" | "offsetTop" | "scale">;
  editing: boolean;
  overlay?: number;
}): KeyboardState | undefined {
  if (Math.abs(viewport.scale - 1) > 0.01) return undefined;
  const visibleHeight = Math.round(viewport.height);
  const visibleTop = Math.max(0, Math.round(viewport.offsetTop));
  const covered =
    overlay !== undefined
      ? Math.round(overlay)
      : Math.round(layoutHeight - viewport.height - viewport.offsetTop);
  const inset =
    overlay !== undefined ? Math.max(0, covered) : editing && covered >= KEYBOARD_SLACK_PX ? covered : 0;
  return { open: inset > 0, inset, visibleHeight, visibleTop };
}

const NOT_TYPED = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** Whether `element` takes typing, and so raises a software keyboard when it has focus. */
export function isTextEntry(element: Element | null | undefined): element is HTMLElement {
  if (!element || !(element instanceof HTMLElement)) return false;
  if (element instanceof HTMLInputElement) {
    return !NOT_TYPED.has(element.type) && !element.readOnly && !element.disabled;
  }
  if (element instanceof HTMLTextAreaElement) return !element.readOnly && !element.disabled;
  // jsdom has no isContentEditable: the attribute, inherited, says the same.
  return (
    element.isContentEditable ??
    element.closest('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]') !== null
  );
}

type VirtualKeyboard = EventTarget & { overlaysContent: boolean; boundingRect: DOMRectReadOnly };

const PROPERTIES = ["--visible-height", "--visible-top", "--keyboard-inset", "--sheet-safe-bottom"] as const;
const HOME_INDICATOR = "var(--safe-bottom, env(safe-area-inset-bottom, 0px))";
// How long a focused field waits for the keyboard to change the viewport before it is revealed anyway: a hardware
// keyboard, or a field the keyboard was already up for, changes nothing.
export const REVEAL_FALLBACK_MS = 600;

const closed: KeyboardState = { open: false, inset: 0, visibleHeight: 0, visibleTop: 0 };
let state: KeyboardState = closed;
let users = 0;
let frame = 0;
let written: Partial<Record<(typeof PROPERTIES)[number], string>> = {};
const listeners = new Set<() => void>();
let detach: (() => void) | undefined;

// The field to bring into view once the keyboard has settled, and how to call that off.
let reveal: { target: HTMLElement; timer: ReturnType<typeof setTimeout> } | undefined;

function virtualKeyboard(): VirtualKeyboard | undefined {
  return (navigator as Navigator & { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard;
}

function finePointer() {
  return typeof window.matchMedia === "function" && window.matchMedia("(pointer: fine)").matches;
}

function measure(): KeyboardState | undefined {
  const viewport = window.visualViewport ?? { height: window.innerHeight, offsetTop: 0, scale: 1 };
  // With a mouse, a horizontal scrollbar takes height from innerHeight that the visual viewport doesn't count.
  const client = document.documentElement.clientHeight;
  const layoutHeight = finePointer() && client > 0 ? Math.min(window.innerHeight, client) : window.innerHeight;
  const keyboard = virtualKeyboard();
  return keyboardLayout({
    layoutHeight,
    viewport,
    editing: isTextEntry(document.activeElement),
    overlay: keyboard?.overlaysContent ? keyboard.boundingRect.height : undefined,
  });
}

function write(name: (typeof PROPERTIES)[number], value: string) {
  if (written[name] === value) return;
  document.documentElement.style.setProperty(name, value);
  written[name] = value;
}

function publish() {
  frame = 0;
  const next = measure();
  // Pinch zoom: keep what was published, so nothing moves under the fingers.
  if (!next) return;
  write("--visible-height", `${next.visibleHeight}px`);
  write("--visible-top", `${next.visibleTop}px`);
  write("--keyboard-inset", `${next.inset}px`);
  write("--sheet-safe-bottom", next.open ? "0px" : HOME_INDICATOR);
  const root = document.documentElement;
  if (next.open) root.dataset.keyboard = "open";
  else delete root.dataset.keyboard;
  const previous = state;
  if (
    previous.open === next.open &&
    previous.inset === next.inset &&
    previous.visibleHeight === next.visibleHeight &&
    previous.visibleTop === next.visibleTop
  ) {
    return;
  }
  state = next;
  // The viewport settled on its new size: the field that took focus can be brought into view now.
  if (reveal && (previous.inset !== next.inset || previous.visibleHeight !== next.visibleHeight)) {
    revealNow();
  }
  for (const listener of listeners) listener();
}

function schedule() {
  if (frame !== 0) return;
  frame = window.requestAnimationFrame(publish);
}

function cancelReveal() {
  if (!reveal) return;
  clearTimeout(reveal.timer);
  reveal = undefined;
}

// One scroll per focus, in a frame, and only if the field is still the one with focus: scrollIntoView's "nearest"
// moves nothing that is already in view, so it never fights a scroll the browser or the reader already made. Each
// scroller's scroll-padding (the document's is the keyboard inset) and the field's scroll-margin keep it 16 px clear.
function revealNow() {
  const pending = reveal;
  cancelReveal();
  if (!pending) return;
  window.requestAnimationFrame(() => {
    if (document.activeElement !== pending.target) return;
    const reduce =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    pending.target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
  });
}

function onFocusIn(event: FocusEvent) {
  schedule();
  const target = event.target as Element | null;
  cancelReveal();
  // A mouse and a hardware keyboard: the browser's own focus scrolling is right, and there is no keyboard to clear.
  if (!isTextEntry(target) || finePointer()) return;
  reveal = { target, timer: setTimeout(revealNow, REVEAL_FALLBACK_MS) };
  // The keyboard is already up (focus moved from one field to the next): nothing will resize, reveal it now.
  if (state.open) revealNow();
}

function onFocusOut() {
  schedule();
}

function attach(): () => void {
  const viewport = window.visualViewport;
  const keyboard = virtualKeyboard();
  const passive = { passive: true, capture: true } as const;
  viewport?.addEventListener("resize", schedule);
  viewport?.addEventListener("scroll", schedule);
  keyboard?.addEventListener("geometrychange", schedule);
  window.addEventListener("resize", schedule);
  document.addEventListener("focusin", onFocusIn);
  document.addEventListener("focusout", onFocusOut);
  // The reader scrolling is the reader's: a reveal still waiting for the keyboard is called off.
  document.addEventListener("touchstart", cancelReveal, passive);
  document.addEventListener("wheel", cancelReveal, passive);
  publish();
  return () => {
    viewport?.removeEventListener("resize", schedule);
    viewport?.removeEventListener("scroll", schedule);
    keyboard?.removeEventListener("geometrychange", schedule);
    window.removeEventListener("resize", schedule);
    document.removeEventListener("focusin", onFocusIn);
    document.removeEventListener("focusout", onFocusOut);
    document.removeEventListener("touchstart", cancelReveal, passive);
    document.removeEventListener("wheel", cancelReveal, passive);
    if (frame !== 0) window.cancelAnimationFrame(frame);
    frame = 0;
    cancelReveal();
    const root = document.documentElement;
    for (const name of PROPERTIES) root.style.removeProperty(name);
    delete root.dataset.keyboard;
    written = {};
    state = closed;
  };
}

/**
 * Starts the keyboard engine, or counts one more user of it, and returns the function that stops this use. The
 * engine runs while anything uses it; the last stop removes what it published. Does nothing on the server.
 */
export function startKeyboard(): () => void {
  if (typeof window === "undefined") return () => {};
  users += 1;
  if (users === 1) detach = attach();
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    users -= 1;
    if (users === 0) {
      detach?.();
      detach = undefined;
    }
  };
}

/** Calls `listener` whenever what the engine publishes changes; returns the unsubscribe. */
export function subscribeKeyboard(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** What the engine last published (all zero while it isn't running). */
export function keyboardSnapshot(): KeyboardState {
  return state;
}

export const serverKeyboardSnapshot = (): KeyboardState => closed;
