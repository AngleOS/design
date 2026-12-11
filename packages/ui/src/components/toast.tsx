"use client";

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import {
  type CSSProperties,
  isValidElement,
  useCallback,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "../lib/utils.js";
import { Button } from "./button.js";
import { announce } from "./use-copy.js";

// Toasts on the Popover API (design#174, from design#147's prototype): one popover="manual" region in the top layer,
// shown again for each new toast so it sits above a dialog or menu that opened after it. Each toast enters with
// @starting-style and leaves on a transition. The layout is plain CSS in styles.css ("Toaster"), which the app's own
// stylesheet carries, so nothing writes a <style> element and a CSP without 'unsafe-inline' styles leaves it styled.
// toast() keeps sonner's call signature: toast("Saved"), toast.error(…, { description }), toast.promise(…).

export type ToastType = "default" | "success" | "error" | "info" | "warning" | "loading";
type Content = ReactNode | (() => ReactNode);

export type ToastAction = {
  label: ReactNode;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
};

export type ToastOptions = {
  /** A toast shown with the id of one still on screen updates it in place, and its timer starts again. */
  id?: string | number;
  description?: Content;
  /** A button after the text: it runs, then the toast leaves. */
  action?: ToastAction;
  /** A quieter button before the action: it runs, then the toast leaves. */
  cancel?: ToastAction;
  /** Milliseconds on screen, the Toaster's `duration` by default. `Infinity` stays until dismissed. */
  duration?: number;
  /** In place of the type's icon. */
  icon?: ReactNode;
  /** `false`: no swipe and no close button; only the timer or `toast.dismiss` takes it away. */
  dismissible?: boolean;
  closeButton?: boolean;
  /** When it leaves for any reason but its timer: a swipe, its close button, an action, or `toast.dismiss`. */
  onDismiss?: (toast: Toast) => void;
  /** When its timer takes it away. */
  onAutoClose?: (toast: Toast) => void;
  className?: string;
};

type Leaving = "fade" | "swipe";

export type Toast = ToastOptions & {
  id: string | number;
  type: ToastType;
  title: Content;
  /** Goes up on every update, which restarts the timer and the announcement. */
  version: number;
  leaving?: Leaving;
};

type Store = { toasts: Toast[] };

let store: Store = { toasts: [] };
let lastId = 0;
let lastVersion = 0;
const listeners = new Set<() => void>();
const serverStore: Store = { toasts: [] };

function update(toasts: Toast[]) {
  store = { toasts };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function show(type: ToastType, title: Content, options: ToastOptions = {}): string | number {
  const id = options.id ?? ++lastId;
  const version = ++lastVersion;
  const current = store.toasts.find((toast) => toast.id === id && !toast.leaving);
  if (current) {
    update(store.toasts.map((toast) => (toast === current ? { ...current, ...options, id, type, title, version } : toast)));
  } else {
    // One leaving under the same id makes way for the new one.
    update([...store.toasts.filter((toast) => toast.id !== id), { ...options, id, type, title, version }]);
  }
  return id;
}

function leave(id: string | number, leaving: Leaving, reason: "dismiss" | "timer") {
  const gone = store.toasts.find((toast) => toast.id === id && !toast.leaving);
  if (!gone) return;
  // With no Toaster to play its exit, it goes at once.
  if (listeners.size === 0) update(store.toasts.filter((toast) => toast !== gone));
  else update(store.toasts.map((toast) => (toast === gone ? { ...toast, leaving } : toast)));
  if (reason === "timer") gone.onAutoClose?.(gone);
  else gone.onDismiss?.(gone);
}

function remove(id: string | number) {
  if (!store.toasts.some((toast) => toast.id === id && toast.leaving)) return;
  update(store.toasts.filter((toast) => !(toast.id === id && toast.leaving)));
}

type PromiseMessage<Data> =
  | ReactNode
  | ((data: Data) => ReactNode | (ToastOptions & { message: ReactNode }) | Promise<ReactNode | (ToastOptions & { message: ReactNode })>)
  | (ToastOptions & { message: ReactNode });

export type ToastPromiseOptions<Data = unknown> = Omit<ToastOptions, "description"> & {
  loading?: ReactNode;
  success?: PromiseMessage<Data>;
  error?: PromiseMessage<unknown>;
  description?: ReactNode | ((data: unknown) => ReactNode | Promise<ReactNode>);
  finally?: () => void | Promise<void>;
};

function isMessage(value: unknown): value is ToastOptions & { message: ReactNode } {
  return typeof value === "object" && value !== null && !isValidElement(value) && "message" in value;
}

async function settle<Data>(
  type: "success" | "error",
  spec: PromiseMessage<Data> | undefined,
  data: Data,
  description: ToastPromiseOptions["description"],
  options: ToastOptions,
): Promise<boolean> {
  if (spec === undefined) return false;
  const message = typeof spec === "function" ? await spec(data) : spec;
  const details: ToastOptions = { ...options };
  if (description !== undefined) {
    details.description = typeof description === "function" ? await description(data) : description;
  }
  if (isMessage(message)) {
    const { message: title, ...rest } = message;
    show(type, title, { ...details, ...rest });
  } else show(type, message, details);
  return true;
}

function promise<Data>(work: Promise<Data> | (() => Promise<Data>), data: ToastPromiseOptions<Data> = {}) {
  const { loading, success, error, description, finally: done, ...options } = data;
  let id = options.id;
  if (loading !== undefined) {
    id = show("loading", loading, {
      ...options,
      description: typeof description === "function" ? undefined : description,
    });
  }
  const running = typeof work === "function" ? work() : work;
  // Resolves either way, so a caller that never unwraps leaves no unhandled rejection.
  const outcome = running.then(
    async (value) => {
      const shown = await settle("success", success, value, description, { ...options, id });
      return { ok: true as const, value, shown };
    },
    async (reason: unknown) => {
      const shown = await settle("error", error, reason, description, { ...options, id });
      return { ok: false as const, reason, shown };
    },
  );
  outcome.then(async (result) => {
    // Neither message given: the loading toast has nothing to turn into.
    if (!result.shown && id !== undefined) toast.dismiss(id);
    await done?.();
  });
  return {
    id,
    unwrap: () => outcome.then((result) => (result.ok ? result.value : Promise.reject(result.reason))),
  };
}

const typed = (type: ToastType) => (message: Content, options?: ToastOptions) => show(type, message, options);

/** Shows a toast, sonner's way: `toast("Saved")`, `toast.error("Couldn't save", { description })`. Returns its id. */
export const toast = Object.assign((message: Content, options?: ToastOptions) => show("default", message, options), {
  message: typed("default"),
  success: typed("success"),
  error: typed("error"),
  info: typed("info"),
  warning: typed("warning"),
  loading: typed("loading"),
  /** A loading toast that becomes the success or error message when the promise settles. */
  promise,
  /** Dismisses one toast, or every toast when no id is given. */
  dismiss(id?: string | number) {
    if (id !== undefined) leave(id, "fade", "dismiss");
    else for (const each of store.toasts) leave(each.id, "fade", "dismiss");
    return id;
  },
  /** The toasts on screen, newest last. */
  getToasts: () => store.toasts.filter((each) => !each.leaving),
});

export type ToasterProps = {
  /** Milliseconds a toast stays on screen. */
  duration?: number;
  /** How many show at once; the rest wait behind them. */
  visibleToasts?: number;
  /** Always show the toasts one above another, not as a deck. */
  expand?: boolean;
  /** A close button on every toast. One that stays until dismissed (`duration: Infinity`) always has one. */
  closeButton?: boolean;
  /** The keys that move focus to the toasts: KeyboardEvent properties (`altKey`) or codes (`KeyT`). */
  hotkey?: string[];
  /** The region's name. */
  containerAriaLabel?: string;
  className?: string;
};

const keyNames: Record<string, string> = { altKey: "Alt", ctrlKey: "Control", metaKey: "Meta", shiftKey: "Shift" };
const keyLabel = (key: string) => keyNames[key] ?? key.replace(/^(Key|Digit)/, "");

/**
 * The toasts, once in the root layout: at the bottom right, or at the top of a phone below a 4rem top bar (a page sets
 * `--toaster-top` for another height). They stack in a deck that opens on hover or focus, pause while it is open or
 * the page is hidden, and swipe away sideways or toward the edge. Alt+T moves focus to them and Escape back.
 */
export function Toaster({
  duration = 4000,
  visibleToasts = 3,
  expand = false,
  closeButton = false,
  hotkey = ["altKey", "KeyT"],
  containerAriaLabel = "Notifications",
  className,
}: ToasterProps) {
  const { toasts } = useSyncExternalStore(subscribe, () => store, () => serverStore);
  const region = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [heights, setHeights] = useState<ReadonlyMap<string | number, number>>(new Map());
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [swiping, setSwiping] = useState(false);
  const hidden = useSyncExternalStore(subscribeToVisibility, () => document.hidden, () => false);
  // Where focus was before it came into the toasts: Escape, or the last toast leaving, returns it there.
  const returnTo = useRef<HTMLElement | null>(null);
  // Whether the last press was the pointer's: a click on a toast focuses the list, which isn't the keyboard arriving.
  const pointerPressed = useRef(false);
  // Open while someone is reading or using the toasts, and then their timers wait; `expand` only lays them out open.
  const engaged = hovered || focused || swiping;
  const expanded = expand || engaged;

  const live = toasts.filter((each) => !each.leaving);
  const newest = live.at(-1)?.id;
  const open = toasts.length > 0;

  // Shown again for every new toast: a popover shown last is on top of the top layer, above a dialog or menu that
  // opened after the toaster did. Not while focus is in it, which hiding would drop. Without the Popover API the
  // region is a fixed box and this does nothing.
  useLayoutEffect(() => {
    const el = region.current;
    if (!el?.showPopover || newest === undefined) return;
    if (el.matches(":popover-open")) {
      if (el.contains(document.activeElement)) return;
      el.hidePopover();
    }
    el.showPopover();
  }, [newest]);
  useLayoutEffect(() => {
    const el = region.current;
    if (open || !el) return;
    if (el.contains(document.activeElement)) restoreFocus(returnTo);
    if (el.matches?.(":popover-open")) el.hidePopover();
    setHovered(false);
    setFocused(false);
  }, [open]);

  // Unmounted, it can't finish the exits under way.
  useEffect(() => () => update(store.toasts.filter((each) => !each.leaving)), []);

  const keys = hotkey.join(" ");
  useEffect(() => {
    const hotkey = keys.split(" ");
    function onKeyDown(event: KeyboardEvent) {
      pointerPressed.current = false;
      const pressed = hotkey.every((key) => (event as unknown as Record<string, unknown>)[key] === true || event.code === key);
      if (!pressed || !list.current || store.toasts.length === 0) return;
      event.preventDefault();
      list.current.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [keys]);

  // A tap opens the deck; a tap anywhere else closes it again.
  useEffect(() => {
    if (!hovered) return;
    function onPointerDown(event: globalThis.PointerEvent) {
      if (!region.current?.contains(event.target as Node)) setHovered(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [hovered]);

  const measured = useCallback(
    (id: string | number, height: number) =>
      setHeights((current) => (current.get(id) === height ? current : new Map(current).set(id, height))),
    [],
  );
  useEffect(() => {
    setHeights((current) => {
      const ids = new Set(toasts.map((each) => each.id));
      return [...current.keys()].every((id) => ids.has(id))
        ? current
        : new Map([...current].filter(([id]) => ids.has(id)));
    });
  }, [toasts]);

  // Newest first: index 0 is the front of the deck. A leaving toast keeps its place among the rest until it's gone.
  const ordered = [...toasts].reverse();
  const front = heights.get(live.at(-1)?.id ?? "") ?? 0;
  let before = 0;
  let liveIndex = 0;
  // A loop, not a map: the React Compiler can't take a counter a callback updates.
  const placed: { toast: Toast; index: number; before: number }[] = [];
  for (const each of ordered) {
    const index = each.leaving ? Math.max(0, liveIndex - 1) : liveIndex++;
    placed.push({ toast: each, index, before });
    if (!each.leaving) before += heights.get(each.id) ?? 0;
  }
  const shown = Math.min(live.length, visibleToasts);
  const total = placed.filter((each) => !each.toast.leaving && each.index < shown).reduce((sum, each) => sum + (heights.get(each.toast.id) ?? 0), 0);

  return (
    <section
      ref={region}
      data-slot="toaster"
      // Hidden until the first toast: a manual popover never closes on its own, so Escape or a click elsewhere
      // leaves the toasts showing.
      popover="manual"
      aria-label={containerAriaLabel}
      aria-keyshortcuts={hotkey.map(keyLabel).join("+")}
      data-expanded={expanded ? "" : undefined}
      className={className}
      onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setHovered(false)}
      onPointerDown={(event) => event.pointerType !== "mouse" && setHovered(true)}
      onPointerDownCapture={() => {
        pointerPressed.current = true;
      }}
      onFocus={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          returnTo.current = event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null;
        }
        // Keyboard focus holds the deck open until it leaves; a click holds it only while the pointer is over it.
        setFocused(!pointerPressed.current);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        restoreFocus(returnTo);
      }}
    >
      <ol
        ref={list}
        tabIndex={-1}
        // Set only with a toast showing, so the server's markup has no style attribute for a strict CSP to block.
        style={
          open
            ? ({
                "--toaster-front": `${front}px`,
                "--toaster-total": `${total}px`,
                "--toaster-count": shown,
              } as CSSProperties)
            : undefined
        }
      >
        {placed.map(({ toast: each, index, before }) => (
          <ToastItem
            key={each.id}
            toast={each}
            // Past the deck's first few, each waits behind the last one shown.
            index={Math.min(index, visibleToasts - 1)}
            before={before}
            height={heights.get(each.id)}
            front={index === 0 && !each.leaving}
            beyond={index >= visibleToasts}
            paused={engaged || hidden}
            duration={each.duration ?? duration}
            closeButton={each.closeButton ?? closeButton}
            onHeight={measured}
            onSwipe={setSwiping}
            onLeave={() => {
              // Focus on a toast that's leaving would drop to the page: it goes to the list while others remain.
              if (!list.current?.contains(document.activeElement)) return;
              if (store.toasts.some((other) => !other.leaving)) list.current.focus();
              else restoreFocus(returnTo);
            }}
          />
        ))}
      </ol>
    </section>
  );
}

function restoreFocus(returnTo: { current: HTMLElement | null }) {
  const target = returnTo.current;
  returnTo.current = null;
  if (target?.isConnected) target.focus();
  else (document.activeElement as HTMLElement | null)?.blur?.();
}

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

const icons: Record<ToastType, ReactNode> = {
  default: null,
  success: <CircleCheckIcon aria-hidden className="text-success" />,
  error: <OctagonXIcon aria-hidden className="text-destructive" />,
  info: <InfoIcon aria-hidden className="text-muted-foreground" />,
  warning: <TriangleAlertIcon aria-hidden className="text-caution" />,
  loading: <Loader2Icon aria-hidden className="animate-spin text-muted-foreground" />,
};

// A swipe this far, or a flick this fast, dismisses; anything less springs back.
export const swipeDismissPx = 45;
const flickPxPerMs = 0.11;

const render = (content: Content) => (typeof content === "function" ? content() : content);

type ToastItemProps = {
  toast: Toast;
  index: number;
  before: number;
  height: number | undefined;
  front: boolean;
  beyond: boolean;
  paused: boolean;
  duration: number;
  closeButton: boolean;
  onHeight: (id: string | number, height: number) => void;
  onSwipe: (swiping: boolean) => void;
  onLeave: () => void;
};

function ToastItem({
  toast: item,
  index,
  before,
  height,
  front,
  beyond,
  paused,
  duration,
  closeButton,
  onHeight,
  onSwipe,
  onLeave,
}: ToastItemProps) {
  const ref = useRef<HTMLLIElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const remaining = useRef(duration);
  const swipe = useRef<{ x: number; y: number; at: number; axis?: "x" | "y"; moved: boolean } | null>(null);
  const swiped = useRef(false);
  const dismissible = item.dismissible !== false;
  const { id, version, leaving } = item;

  // Its own height, measured from its content: the deck shows one behind another at the front toast's height.
  useLayoutEffect(() => {
    const li = ref.current;
    const content = body.current;
    if (!li || !content) return;
    const measure = () => onHeight(id, content.offsetHeight + li.offsetHeight - li.clientHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [id, onHeight]);

  // Said once in a polite status beside whatever has focus (inside an open dialog, which hides the rest of the page
  // from a screen reader), and again when the toast changes, as a promise's does.
  const announced = useRef(0);
  useEffect(() => {
    const text = body.current?.querySelector("[data-slot=toast-text]")?.textContent;
    if (!text || announced.current === version) return;
    announced.current = version;
    announce(text);
  }, [version]);

  useEffect(() => {
    remaining.current = duration;
  }, [version, duration]);

  // Counts down only while it's in the deck's first few and the deck is closed and the page is showing.
  useEffect(() => {
    if (leaving || beyond || paused || item.type === "loading" || !Number.isFinite(duration)) return;
    const started = Date.now();
    const timer = window.setTimeout(() => leave(id, "fade", "timer"), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current -= Date.now() - started;
    };
  }, [id, version, leaving, beyond, paused, item.type, duration]);

  // A transition that never runs (the region hidden, transitions off) sends no transitionend.
  useEffect(() => {
    if (!leaving) return;
    onLeave();
    const fallback = window.setTimeout(() => remove(id), 400);
    return () => window.clearTimeout(fallback);
  }, [leaving, id]); // eslint-disable-line react-hooks/exhaustive-deps

  function dismiss() {
    leave(id, "fade", "dismiss");
  }

  function onPointerDown(event: PointerEvent<HTMLLIElement>) {
    if (!dismissible || leaving || event.button !== 0) return;
    if ((event.target as Element).closest("button, a, input, textarea, select")) return;
    swipe.current = { x: event.clientX, y: event.clientY, at: event.timeStamp, moved: false };
    swiped.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A synthetic pointer (a test's) has nothing to capture.
    }
  }

  function onPointerMove(event: PointerEvent<HTMLLIElement>) {
    const start = swipe.current;
    const li = ref.current;
    if (!start || !li) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      start.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      li.dataset.swiping = "";
      onSwipe(true);
    }
    start.moved = true;
    if (start.axis === "x") li.style.setProperty("--swipe-x", `${dx}px`);
    else li.style.setProperty("--swipe-y", `${towardEdge(li, dy) ? dy : resist(dy)}px`);
  }

  function onPointerUp(event: PointerEvent<HTMLLIElement>) {
    const start = swipe.current;
    const li = ref.current;
    swipe.current = null;
    if (!start?.axis || !li) return;
    swiped.current = start.moved;
    onSwipe(false);
    delete li.dataset.swiping;
    const distance = start.axis === "x" ? event.clientX - start.x : event.clientY - start.y;
    const speed = Math.abs(distance) / Math.max(event.timeStamp - start.at, 1);
    const allowed = start.axis === "x" || towardEdge(li, distance);
    if (allowed && (Math.abs(distance) >= swipeDismissPx || (speed > flickPxPerMs && Math.abs(distance) > 10))) {
      // On out the way it was going, a toast's width or height further.
      const sign = Math.sign(distance);
      li.style.setProperty(start.axis === "x" ? "--swipe-x" : "--swipe-y", `calc(${distance}px + ${sign * 100}%)`);
      leave(id, "swipe", "dismiss");
    } else {
      li.style.removeProperty("--swipe-x");
      li.style.removeProperty("--swipe-y");
    }
  }

  function onPointerCancel() {
    const li = ref.current;
    swipe.current = null;
    onSwipe(false);
    if (!li) return;
    delete li.dataset.swiping;
    li.style.removeProperty("--swipe-x");
    li.style.removeProperty("--swipe-y");
  }

  const icon = item.icon ?? icons[item.type];
  const description = render(item.description);
  const showClose = dismissible && item.type !== "loading" && (closeButton || item.duration === Infinity);

  return (
    <li
      ref={ref}
      data-slot="toast"
      data-type={item.type}
      data-front={front ? "" : undefined}
      data-beyond={beyond ? "" : undefined}
      data-leaving={leaving}
      // Out of sight past the deck's first few: nothing in it takes focus or the pointer.
      inert={beyond || undefined}
      className={cn(
        "rounded-lg border bg-popover text-popover-foreground shadow-lg",
        item.type === "error" && "border-destructive/50",
        item.className,
      )}
      style={
        {
          "--toast-index": index,
          "--toast-before": `${before}px`,
          "--toast-height": height === undefined ? undefined : `${height}px`,
        } as CSSProperties
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClickCapture={(event) => {
        // The click that ends a swipe isn't a click on what's under it.
        if (!swiped.current) return;
        swiped.current = false;
        event.stopPropagation();
        event.preventDefault();
      }}
      onTransitionEnd={(event) => {
        if (leaving && event.target === event.currentTarget && event.propertyName === "opacity") remove(id);
      }}
    >
      <div ref={body} data-slot="toast-body" className="flex items-center gap-3 py-3 pr-3 pl-4 text-sm">
        {icon ? <span className="flex shrink-0 self-start py-0.5 [&>svg]:size-4">{icon}</span> : null}
        <div data-slot="toast-text" className="min-w-0 flex-1 py-0.5">
          <p className="font-medium">{render(item.title)}</p>
          {description ? <p className="text-muted-foreground">{description}</p> : null}
        </div>
        {item.cancel ? (
          <Button
            variant="ghost"
            onClick={(event) => {
              item.cancel?.onClick(event);
              dismiss();
            }}
          >
            {item.cancel.label}
          </Button>
        ) : null}
        {item.action ? (
          // The default size is the --control height: 44 px on a touch screen.
          <Button
            onClick={(event) => {
              item.action?.onClick(event);
              if (!event.defaultPrevented) dismiss();
            }}
          >
            {item.action.label}
          </Button>
        ) : null}
        {showClose ? (
          <Button variant="ghost" size="icon" aria-label="Close" className="-my-1" onClick={dismiss}>
            <XIcon aria-hidden />
          </Button>
        ) : null}
      </div>
    </li>
  );
}

// Whether a vertical swipe goes toward the screen edge the toasts sit at: down at the bottom, up at the top.
function towardEdge(li: HTMLElement, dy: number) {
  const atTop = getComputedStyle(li).getPropertyValue("--toast-dir").trim() === "1";
  return atTop ? dy < 0 : dy > 0;
}

// The other way it gives a little and springs back.
const resist = (d: number) => d / (1.5 + Math.abs(d) / 20);
