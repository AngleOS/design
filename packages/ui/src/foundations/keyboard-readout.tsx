"use client";

// The keyboard test pages' readout (Foundations/Keyboard, Components/KeyboardFrame): what the browser reports and what
// the keyboard engine publishes, live, for checking the engine on a real phone. Not exported from the package.
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useKeyboard } from "../hooks/use-keyboard.js";
import { keyboardSnapshot, subscribeKeyboard } from "../lib/keyboard.js";
import { cn } from "../lib/utils.js";

// What the engine needs of the page's viewport (README, "Phones and the keyboard"). Storybook's iframe declares
// neither, so a test page adds them while it is open.
const KEYBOARD_VIEWPORT = "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content";

export function useKeyboardViewport() {
  // Before the page paints, and before a story's play reads it.
  useLayoutEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const before = meta?.content;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "viewport";
      document.head.append(meta);
    }
    meta.content = KEYBOARD_VIEWPORT;
    return () => {
      if (before === undefined) meta?.remove();
      else if (meta) meta.content = before;
    };
  }, []);
}

type Viewport = { height: number; offsetTop: number; scale: number; innerHeight: number };

function readViewport(): Viewport {
  const v = window.visualViewport;
  return {
    height: Math.round(v?.height ?? window.innerHeight),
    offsetTop: Math.round(v?.offsetTop ?? 0),
    scale: Math.round((v?.scale ?? 1) * 100) / 100,
    innerHeight: window.innerHeight,
  };
}

function useViewport(): Viewport {
  const [viewport, setViewport] = useState(readViewport);
  useEffect(() => {
    const update = () => setViewport(readViewport());
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return viewport;
}

type LayoutShift = PerformanceEntry & { value: number; hadRecentInput: boolean };

// The page's layout shift since it opened, as Chromium reports it (Cumulative Layout Shift without the session
// windows); undefined where the browser doesn't report it (Safari, Firefox).
function useLayoutShift(): number | undefined {
  const supported =
    typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("layout-shift");
  const [total, setTotal] = useState(0);
  useEffect(() => {
    if (!supported) return;
    const observer = new PerformanceObserver((list) => {
      const shift = (list.getEntries() as LayoutShift[])
        .filter((entry) => !entry.hadRecentInput)
        .reduce((sum, entry) => sum + entry.value, 0);
      if (shift > 0) setTotal((t) => t + shift);
    });
    observer.observe({ type: "layout-shift", buffered: true });
    return () => observer.disconnect();
  }, [supported]);
  return supported ? total : undefined;
}

// Samples a pinned element (such as KeyboardFrameFooter) per painted frame whenever the engine publishes or the
// element resizes while the keyboard is open, counting any frame where its bottom edge sits under the keyboard.
function useUnderKeyboard(target: RefObject<HTMLElement | null> | undefined, open: boolean) {
  const [overlap, setOverlap] = useState({ frames: 0, maxPx: 0 });
  const stats = useRef({ frames: 0, maxPx: 0 });
  useEffect(() => {
    if (!target || !open) return;
    let raf = 0;
    let until = 0;
    const measure = () => {
      const node = target.current;
      const v = window.visualViewport;
      const snap = keyboardSnapshot();
      // Skip a rAF callback that ran earlier in the same frame than the keyboard engine's publish() (before paint).
      if (!node || !v || Math.round(v.offsetTop) !== snap.visibleTop || Math.round(v.height) !== snap.visibleHeight) {
        return;
      }
      const visibleBottom = v.offsetTop + v.height;
      const under = Math.round(node.getBoundingClientRect().bottom - visibleBottom);
      if (under > 1) {
        stats.current = {
          frames: stats.current.frames + 1,
          maxPx: Math.max(stats.current.maxPx, under),
        };
        setOverlap(stats.current);
      }
    };
    const sample = (now: number) => {
      raf = 0;
      measure();
      if (now < until) raf = window.requestAnimationFrame(sample);
    };
    const watch = () => {
      until = performance.now() + 400;
      if (raf === 0) raf = window.requestAnimationFrame(sample);
    };
    const onPublish = () => {
      measure();
      watch();
    };
    watch();
    const unsubscribe = subscribeKeyboard(onPublish);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(watch) : undefined;
    if (target.current) observer?.observe(target.current);
    return () => {
      unsubscribe();
      observer?.disconnect();
      if (raf !== 0) window.cancelAnimationFrame(raf);
    };
  }, [target, open]);
  return overlap;
}

function Reading({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="truncate text-muted-foreground">{name}</dt>
      <dd className="font-mono text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

export function KeyboardReadout({
  className,
  target,
}: {
  className?: string;
  /** Pinned element (such as KeyboardFrameFooter) to sample per frame against the keyboard's top edge. */
  target?: RefObject<HTMLElement | null>;
}) {
  const keyboard = useKeyboard();
  const viewport = useViewport();
  const shift = useLayoutShift();
  const under = useUnderKeyboard(target, keyboard.open);
  return (
    <section
      aria-label="Keyboard readout"
      data-under-keyboard-frames={target ? under.frames : undefined}
      data-under-keyboard-max={target ? under.maxPx : undefined}
      className={cn("border-b bg-muted px-4 py-2 text-xs", className)}
    >
      <dl className="grid grid-cols-3 gap-x-3 gap-y-1">
        <Reading name="Keyboard" value={keyboard.open ? "open" : "closed"} />
        <Reading name="--keyboard-inset" value={`${keyboard.inset}px`} />
        <Reading name="--visible-top" value={`${keyboard.visibleTop}px`} />
        <Reading name="--visible-height" value={`${keyboard.visibleHeight}px`} />
        <Reading name="innerHeight" value={`${viewport.innerHeight}px`} />
        <Reading name="viewport height" value={`${viewport.height}px`} />
        <Reading name="offsetTop" value={`${viewport.offsetTop}px`} />
        <Reading name="scale" value={`${viewport.scale}`} />
        <Reading name="Layout shift" value={shift === undefined ? "not reported here" : shift.toFixed(3)} />
        {target && (
          <Reading
            name="Under keyboard"
            value={under.frames === 0 ? "0px" : `${under.maxPx}px (${under.frames}f)`}
          />
        )}
      </dl>
    </section>
  );
}
