"use client";

import { ArrowUp, Square } from "lucide-react";
import {
  type ClipboardEvent,
  type ComponentProps,
  createContext,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { pointerIsCoarse } from "../hooks/use-coarse-pointer.js";
import { useKeyboardEngine } from "../hooks/use-keyboard.js";
import { keyboardSnapshot } from "../lib/keyboard.js";
import { cn } from "../lib/utils.js";
import { Button } from "./button.js";
import { Spinner } from "./spinner.js";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip.js";

/** What a Composer's ref reaches: its text box, and the text in it. */
export type ComposerHandle = {
  focus: () => void;
  /** Writes text at the caret, in place of what is selected, and puts the caret after it. */
  insertText: (text: string) => void;
  setSelection: (start: number, end?: number) => void;
  clear: () => void;
  readonly textarea: HTMLTextAreaElement | null;
};

export type ComposerLayout = "responsive" | "stacked" | "inline";

export type ComposerProps = Omit<ComponentProps<"form">, "onSubmit" | "ref" | "children"> & {
  ref?: Ref<ComposerHandle>;
  /**
   * Told the text when it is sent: by Enter, or ComposerSubmit. Returning nothing empties the box at once; a promise
   * keeps the text, and Submit waiting, until it settles, and empties the box only if it resolves true.
   */
  // biome-ignore lint/suspicious/noConfusingVoidType: a send that answers at once returns nothing
  onSubmit: (text: string) => void | Promise<boolean>;
  value?: string;
  defaultValue?: string;
  onValueChange?: (text: string) => void;
  /** Work the last message started is running: ComposerSubmit turns into Stop, which calls onStop. */
  busy?: boolean;
  onStop?: () => void;
  /** Enter and Send still send while busy, as where a message waits in a queue for the reply to end. */
  submitWhileBusy?: boolean;
  /** Nothing can be sent for now (the browser is offline, say): Enter and Submit wait, and the text stays editable. */
  disabled?: boolean;
  /** Something the message waits for is still on its way, as an attachment uploading: Enter and Submit wait. */
  preparing?: boolean;
  /** The message may be sent with no text, as when an attachment goes alone. */
  allowEmpty?: boolean;
  /**
   * "enter": Enter sends and Shift+Enter starts a new line; on a touch keyboard, where Enter is the only way to a new
   * line, sending is left to the button. "mod-enter": Enter starts a new line and ⌘/Ctrl+Enter sends, as a long
   * comment's box. ⌘/Ctrl+Enter sends under both.
   */
  submitOn?: "enter" | "mod-enter";
  /**
   * "responsive" (a chat's): one row on a phone, the text between the actions, until it wraps; from md the text is a
   * row of its own above them. "stacked" (a comment box): the text above the actions at every width. "inline": one row
   * at every width until the text wraps.
   */
  layout?: ComposerLayout;
  /**
   * Files pasted into the text box or dropped on the composer. Returning false says they weren't taken: a paste then
   * goes in as text.
   */
  // biome-ignore lint/suspicious/noConfusingVoidType: a handler that takes every file returns nothing
  onFiles?: (files: File[]) => boolean | void;
  children: ReactNode;
};

type ComposerContextValue = {
  text: string;
  setText: (text: string) => void;
  textarea: RefObject<HTMLTextAreaElement | null>;
  submit: () => void;
  ready: boolean;
  blank: boolean;
  pending: boolean;
  busy: boolean;
  stop?: () => void;
  submitOn: "enter" | "mod-enter";
  layout: ComposerLayout;
  wrapped: boolean;
  setWrapped: (wrapped: boolean) => void;
  pasteFiles: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
};

const ComposerContext = createContext<ComposerContextValue | null>(null);

/** The composer around the component that calls it: its text, and whether it can be sent. */
export function useComposer() {
  const composer = useContext(ComposerContext);
  if (!composer) throw new Error("useComposer is called inside a Composer.");
  return composer;
}

/**
 * A box to write a message in and the actions around it, sent with Enter or its ComposerSubmit: a chat's composer, a
 * comment box, a one-line reply. Its parts go in this order: ComposerBanner, ComposerAttachments, then
 * ComposerActions side="start", ComposerInput and ComposerActions side="end"; layout lays them out.
 */
export function Composer({
  ref,
  onSubmit,
  value,
  defaultValue = "",
  onValueChange,
  busy = false,
  onStop,
  submitWhileBusy = false,
  disabled = false,
  preparing = false,
  allowEmpty = false,
  submitOn = "enter",
  layout = "responsive",
  onFiles,
  className,
  children,
  ...props
}: ComposerProps) {
  const [ownText, setOwnText] = useState(defaultValue);
  const text = value ?? ownText;
  const [pending, setPending] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const [dragging, setDragging] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);

  function setText(next: string) {
    if (value === undefined) setOwnText(next);
    onValueChange?.(next);
  }

  const blank = text.trim() === "" && !allowEmpty;
  const ready = !disabled && !preparing && !pending && (!busy || submitWhileBusy) && !blank;

  function submit() {
    if (!ready) return;
    const sent = onSubmit(text);
    if (!sent) return setText("");
    setPending(true);
    sent.then(
      (went) => {
        setPending(false);
        if (went) setText("");
      },
      () => setPending(false),
    );
  }

  useImperativeHandle(ref, () => ({
    focus: () => textarea.current?.focus(),
    insertText(insert) {
      const box = textarea.current;
      const start = box?.selectionStart ?? text.length;
      const end = box?.selectionEnd ?? text.length;
      // Rendered before the caret moves, or the old text's end would take it.
      flushSync(() => setText(text.slice(0, start) + insert + text.slice(end)));
      box?.focus();
      box?.setSelectionRange(start + insert.length, start + insert.length);
    },
    setSelection(start, end = start) {
      textarea.current?.focus();
      textarea.current?.setSelectionRange(start, end);
    },
    clear: () => setText(""),
    get textarea() {
      return textarea.current;
    },
  }));

  // A pasted screenshot arrives as a file; its file name would otherwise be pasted as text.
  function pasteFiles(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = [...(event.clipboardData?.files ?? [])];
    if (files.length === 0 || !onFiles) return;
    if (onFiles(files) !== false) event.preventDefault();
  }

  const dropping = (event: DragEvent) => onFiles && event.dataTransfer.types.includes("Files");

  // Where the text takes a row of its own above the actions: always, or (responsive) on a phone once it wraps.
  const stack = layout === "stacked" ? "always" : !wrapped ? undefined : layout === "inline" ? "always" : "phone";

  return (
    <ComposerContext
      value={{
        text,
        setText,
        textarea,
        submit,
        ready,
        blank,
        pending,
        busy,
        stop: onStop,
        submitOn,
        layout,
        wrapped,
        setWrapped,
        pasteFiles,
      }}
    >
      <form
        data-slot="composer"
        data-layout={layout}
        data-stack={stack}
        data-dragging={dragging || undefined}
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          submit();
        }}
        onDragOver={(event) => {
          if (!dropping(event)) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          setDragging(false);
          if (!dropping(event)) return;
          event.preventDefault();
          onFiles?.([...event.dataTransfer.files]);
        }}
        className={cn(
          // A phone's row is one control tall, so its padding is tighter, to keep the composer one short row.
          "group/composer flex flex-wrap items-end gap-1 rounded-2xl border border-border bg-card p-1 text-card-foreground transition-colors focus-within:border-ring/50 data-dragging:border-ring data-dragging:bg-muted md:p-2 md:data-[layout=responsive]:rounded-3xl",
          className,
        )}
        {...props}
      >
        {children}
      </form>
    </ComposerContext>
  );
}

export type ComposerInputProps = Omit<ComponentProps<"textarea">, "value" | "defaultValue"> & {
  /** Rows it grows to before it scrolls. By default 40% of what a phone's keyboard leaves visible, and 24rem from md. */
  maxRows?: number;
};

/**
 * The composer's text box: one line that grows with the text. Its onKeyDown runs before the composer's own keys, and
 * one that calls preventDefault keeps Enter from sending, as a list open over the composer does.
 */
export function ComposerInput({
  ref,
  maxRows,
  className,
  style,
  onChange,
  onKeyDown,
  onPaste,
  "aria-label": label = "Message",
  ...props
}: ComposerInputProps) {
  // As Textarea: the keyboard engine keeps the box in view above a phone's keyboard (design#131).
  useKeyboardEngine();
  const composer = useComposer();
  const { text, layout, wrapped, setWrapped, textarea } = composer;
  // The composer keeps its own ref to the box (its handle, wrap detection), and a caller's ref reaches it too.
  const setBox = useCallback(
    (box: HTMLTextAreaElement | null) => {
      textarea.current = box;
      if (typeof ref === "function") ref(box);
      else if (ref) ref.current = box;
    },
    [ref, textarea],
  );

  // Once the text wraps it takes a row of its own, and keeps it until it is emptied: measured at full width it may fit
  // one line again, and collapsing then would flip the layout back and forth while typing. Skipping wraps() once
  // wrapped (or in a stacked layout, which always takes its own row) avoids a synchronous layout read on every key.
  useLayoutEffect(() => {
    if (text === "") setWrapped(false);
    else if (!wrapped && layout !== "stacked" && (text.includes("\n") || wraps(textarea.current))) setWrapped(true);
  }, [text, layout, wrapped, setWrapped, textarea]);

  // Auto-growth fallback where the browser lacks CSS `field-sizing: content`, plus caret visibility as the box grows.
  // Coalesced into a single animation frame rather than reading layout synchronously during input.
  const resizeFrame = useRef(0);
  const scheduleSync = useCallback(() => {
    if (resizeFrame.current !== 0) return;
    resizeFrame.current = window.requestAnimationFrame(() => {
      resizeFrame.current = 0;
      const box = textarea.current;
      if (!box) return;
      if (!supportsFieldSizing()) sizeToContent(box);
      keepCaretVisible(box);
    });
  }, [textarea]);

  useEffect(() => {
    if (!textarea.current) return;
    scheduleSync();
    return () => {
      if (resizeFrame.current !== 0) {
        window.cancelAnimationFrame(resizeFrame.current);
        resizeFrame.current = 0;
      }
    };
  }, [text, maxRows, wrapped, textarea, scheduleSync]);

  // Width changes (switching from one row to stacked, or rotating a phone) change how lines wrap where the browser
  // lacks `field-sizing: content`; ignore height changes from sizeToContent itself so resizing never loops.
  useEffect(() => {
    const box = textarea.current;
    if (!box || supportsFieldSizing() || typeof ResizeObserver === "undefined") return;
    let lastWidth = box.clientWidth;
    const observer = new ResizeObserver(() => {
      const width = box.clientWidth;
      if (width === lastWidth) return;
      lastWidth = width;
      scheduleSync();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [textarea, scheduleSync]);

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== "Enter") return;
    // A key that picks a word in an input method's list ends composing: it is no Enter.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const mod = event.metaKey || event.ctrlKey;
    const sends = mod || (composer.submitOn === "enter" && !event.shiftKey && !event.altKey && !pointerIsCoarse());
    if (!sends) return;
    event.preventDefault();
    composer.submit();
  }

  return (
    <textarea
      ref={setBox}
      data-slot="composer-input"
      aria-label={label}
      dir="auto"
      rows={1}
      // On a touch keyboard Enter inserts a newline and Send is tapped on the button; callers may override.
      enterKeyHint="enter"
      value={text}
      onChange={(event) => {
        onChange?.(event);
        composer.setText(event.target.value);
      }}
      onKeyDown={keyDown}
      onPaste={(event) => {
        onPaste?.(event);
        if (!event.defaultPrevented) composer.pasteFiles(event);
      }}
      style={maxRows ? { maxHeight: `calc(${maxRows - 1}lh + var(--control))`, ...style } : style}
      className={cn(
        // One line is exactly one control tall, so it shares a centre line with the buttons beside it. Its width of 0
        // keeps field-sizing from widening the composer to a long placeholder; flex-1 grows it to the row.
        "field-sizing-content min-h-(--control) scroll-my-4 w-0 min-w-14 flex-1 resize-none bg-transparent px-2 py-[calc((var(--control)-1lh)/2)] text-base outline-none placeholder:truncate placeholder:text-muted-foreground md:pointer-fine:text-sm",
        !maxRows && "max-h-[calc(var(--visible-height,100dvh)*0.4)] md:max-h-96",
        // On a row of its own, first, above the actions.
        "group-data-[stack=always]/composer:order-[-1] group-data-[stack=always]/composer:basis-full",
        "max-md:group-data-[stack=phone]/composer:order-[-1] max-md:group-data-[stack=phone]/composer:basis-full",
        "md:group-data-[layout=responsive]/composer:order-[-1] md:group-data-[layout=responsive]/composer:basis-full",
        "group-data-[layout=stacked]/composer:min-h-16",
        className,
      )}
      {...props}
    />
  );
}

/** A group of the composer's controls: side="start" before the text, side="end" after it, at the row's far end. */
export function ComposerActions({
  side = "start",
  className,
  ...props
}: ComponentProps<"div"> & { side?: "start" | "end" }) {
  return (
    <div
      data-slot="composer-actions"
      data-side={side}
      className={cn(
        "flex min-w-0 items-end gap-1",
        side === "start" &&
          "md:group-data-[layout=responsive]/composer:flex-1 md:group-data-[layout=responsive]/composer:items-center",
        side === "end" && "ms-auto md:group-data-[layout=responsive]/composer:items-center",
        className,
      )}
      {...props}
    />
  );
}

export type ComposerSubmitProps = Omit<ComponentProps<typeof Button>, "type"> & {
  /** Its name while it sends, and while it stops the composer's busy work. Children show a word in place of the icon. */
  label?: string;
  stopLabel?: string;
  icon?: ReactNode;
  /** What it does instead while the box is empty, as a phone's voice mode: one button, so focus stays on it. */
  whenEmpty?: { label: string; icon: ReactNode; onClick: () => void; onPrepare?: () => void };
};

/**
 * The composer's send button, which turns into Stop while it is busy. One button throughout, aria-disabled while it
 * can't send: a button that is swapped for another or turns disabled drops the focus.
 */
export function ComposerSubmit({
  label = "Send",
  stopLabel = "Stop",
  icon = <ArrowUp />,
  whenEmpty,
  className,
  onClick,
  onFocus,
  onMouseDown,
  onPointerEnter,
  children,
  ...props
}: ComposerSubmitProps) {
  const { busy, stop, ready, blank, pending, textarea } = useComposer();
  const stopping = busy && stop !== undefined;
  const idle = !stopping && blank && whenEmpty !== undefined;
  const name = stopping ? stopLabel : idle ? whenEmpty.label : label;
  const worded = children !== undefined && !stopping && !idle;
  const button = (
    <Button
      data-slot="composer-submit"
      type={stopping || idle ? "button" : "submit"}
      size={worded ? "default" : "icon"}
      aria-label={worded ? undefined : name}
      aria-disabled={(!stopping && !idle && !ready) || undefined}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        if (idle) whenEmpty.onPrepare?.();
      }}
      onFocus={(event) => {
        onFocus?.(event);
        if (idle) whenEmpty.onPrepare?.();
      }}
      onMouseDown={(event) => {
        onMouseDown?.(event);
        // Keeps a phone's software keyboard up when Send is tapped while typing in the box.
        if (!event.defaultPrevented && !stopping && !idle && document.activeElement === textarea.current) {
          event.preventDefault();
        }
      }}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (stopping) stop();
        else if (idle) whenEmpty.onClick();
        else if (!ready) event.preventDefault();
      }}
      className={cn("aria-disabled:opacity-50", !worded && "rounded-full", className)}
      {...props}
    >
      {worded ? (
        <>
          {pending && <Spinner aria-hidden role={undefined} aria-label={undefined} />}
          {children}
        </>
      ) : pending ? (
        <Spinner aria-hidden role={undefined} aria-label={undefined} />
      ) : stopping ? (
        <Square className="fill-current" />
      ) : idle ? (
        whenEmpty.icon
      ) : (
        icon
      )}
    </Button>
  );
  // An icon alone names itself in a tooltip, as IconAction does. The tree stays the same either way, so the button
  // keeps the focus as it turns from Send to Stop.
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        {!worded && <TooltipContent>{name}</TooltipContent>}
      </Tooltip>
    </TooltipProvider>
  );
}

/** The files going with the message, as chips in a row above the text that scrolls sideways when it is full. */
export function ComposerAttachments({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="composer-attachments"
      className={cn(
        "no-scrollbar order-[-2] flex basis-full gap-2 overflow-x-auto p-1 empty:hidden",
        className,
      )}
      {...props}
    />
  );
}

/** A notice at the top of the composer about what is sent from it: why images wait, or that it is offline. */
export function ComposerBanner({
  tone = "muted",
  className,
  ...props
}: ComponentProps<"div"> & { tone?: "muted" | "destructive" }) {
  return (
    <div
      data-slot="composer-banner"
      role={tone === "destructive" ? "alert" : "status"}
      className={cn(
        "order-[-3] basis-full px-2 pt-1 text-sm empty:hidden",
        tone === "destructive" ? "text-destructive" : "text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

// More than one line: taller than its one-line minimum height. Its content's height is measured whether the textarea
// sizes to it (field-sizing) or keeps its height and scrolls, where the browser lacks field-sizing.
function wraps(box: HTMLTextAreaElement | null): boolean {
  if (!box) return false;
  const oneLine = Number.parseFloat(getComputedStyle(box).minHeight);
  return box.scrollHeight > oneLine + 1;
}

function supportsFieldSizing(): boolean {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("field-sizing", "content");
}

// Fallback auto-growth where the browser lacks CSS `field-sizing: content`: measures natural height and lets CSS
// `max-height` clamp it to 40% of `--visible-height` (or `maxRows` / `24rem`), keeping the reader's scroll position.
function sizeToContent(box: HTMLTextAreaElement) {
  if (box.value === "") {
    box.style.height = "";
    return;
  }
  const previousScrollTop = box.scrollTop;
  box.style.height = "auto";
  box.style.height = `${box.scrollHeight}px`;
  box.scrollTop = previousScrollTop;
}

// Keeps the caret in view as the box grows: scrolls inside the textarea once it hits its max height (when typing at
// the end), and reveals a page-level composer whose growing bottom reaches the software keyboard.
function keepCaretVisible(box: HTMLTextAreaElement) {
  if (
    box.scrollHeight > box.clientHeight &&
    box.selectionStart === box.value.length &&
    box.selectionEnd === box.value.length
  ) {
    box.scrollTop = box.scrollHeight;
  }
  if (document.activeElement !== box) return;
  const { open, visibleTop, visibleHeight } = keyboardSnapshot();
  if (!open || visibleHeight <= 0 || box.closest('[data-slot="keyboard-frame"]')) return;
  if (box.getBoundingClientRect().bottom > visibleTop + visibleHeight - 16) {
    box.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}
