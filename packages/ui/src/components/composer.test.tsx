import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Composer,
  ComposerActions,
  type ComposerHandle,
  ComposerInput,
  type ComposerProps,
  ComposerSubmit,
} from "./composer.js";
import { KeyboardFrame, KeyboardFrameFooter } from "./keyboard-frame.js";

function composer(props: Partial<ComposerProps> = {}) {
  const onSubmit = props.onSubmit ?? vi.fn();
  render(
    <Composer onSubmit={onSubmit} {...props}>
      <ComposerInput />
      <ComposerActions side="end">
        <ComposerSubmit />
      </ComposerActions>
    </Composer>,
  );
  return { onSubmit, box: screen.getByRole("textbox", { name: "Message" }) };
}

function withCoarsePointer(coarse: boolean) {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) =>
    query === "(pointer: coarse)" ? { ...matchMedia(query), matches: coarse } : matchMedia(query),
  );
}

function stubAnimationFrames() {
  let nextId = 1;
  const queued = new Map<number, FrameRequestCallback>();
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
    const id = nextId++;
    queued.set(id, cb);
    return id;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    queued.delete(id);
  });
  return {
    pending: () => queued.size,
    flush() {
      const batch = [...queued.values()];
      queued.clear();
      for (const cb of batch) cb(performance.now());
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Composer", () => {
  it("renders on the sunken surface token", () => {
    composer();
    const form = document.querySelector('[data-slot="composer"]');
    expect(form).toHaveClass("bg-sunken", "text-foreground");
  });

  it("sends the text with Enter and empties the box", async () => {
    const { onSubmit, box } = composer();

    await userEvent.type(box, "Hello{Enter}");

    expect(onSubmit).toHaveBeenCalledWith("Hello");
    expect(box).toHaveValue("");
  });

  it("starts a new line with Shift+Enter", async () => {
    const { onSubmit, box } = composer();

    await userEvent.type(box, "One{Shift>}{Enter}{/Shift}two");

    expect(onSubmit).not.toHaveBeenCalled();
    expect(box).toHaveValue("One\ntwo");
  });

  it("doesn't send the Enter that ends an input method's word", () => {
    const { onSubmit, box } = composer({ defaultValue: "日本" });

    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    fireEvent.keyDown(box, { key: "Enter", keyCode: 229 });

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("leaves Enter to start a new line on a touch keyboard, and sends with the button", async () => {
    withCoarsePointer(true);
    const { onSubmit, box } = composer();

    await userEvent.type(box, "One{Enter}two");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box).toHaveValue("One\ntwo");

    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledWith("One\ntwo");
    vi.restoreAllMocks();
  });

  it("sends with ⌘/Ctrl+Enter alone under submitOn mod-enter", async () => {
    const { onSubmit, box } = composer({ submitOn: "mod-enter" });

    await userEvent.type(box, "One{Enter}two");
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(box, "{Control>}{Enter}{/Control}");
    expect(onSubmit).toHaveBeenCalledWith("One\ntwo");
  });

  it("sends nothing while the box is blank", async () => {
    const { onSubmit, box } = composer();

    await userEvent.type(box, "   {Enter}");

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send" })).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the text when a send resolves false, and waits for it", async () => {
    let settle: (went: boolean) => void = () => {};
    const onSubmit = vi.fn(() => new Promise<boolean>((resolve) => (settle = resolve)));
    const { box } = composer({ onSubmit });

    await userEvent.type(box, "Draft{Enter}");
    expect(screen.getByRole("button", { name: "Send" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(box, "{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);

    await act(async () => settle(false));
    expect(box).toHaveValue("Draft");

    await userEvent.type(box, "{Enter}");
    await act(async () => settle(true));
    expect(box).toHaveValue("");
  });

  it("turns Send into Stop while busy, and keeps Enter from sending", async () => {
    const onStop = vi.fn();
    const { onSubmit, box } = composer({ busy: true, onStop });

    await userEvent.type(box, "Next{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(onStop).toHaveBeenCalled();
    expect(box).toHaveValue("Next");
  });

  it("waits while disabled, the text still editable", async () => {
    const { onSubmit, box } = composer({ disabled: true });

    await userEvent.type(box, "Later{Enter}");

    expect(box).toHaveValue("Later");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("lets the input's own keys go first", async () => {
    const onSubmit = vi.fn();
    render(
      <Composer onSubmit={onSubmit}>
        <ComposerInput onKeyDown={(event) => event.key === "Enter" && event.preventDefault()} />
      </Composer>,
    );

    await userEvent.type(screen.getByRole("textbox"), "Pick{Enter}");

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("runs the keyboard engine while the box is mounted", () => {
    vi.stubGlobal("visualViewport", Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 }));
    vi.stubGlobal("innerHeight", 800);
    const published = (property: string) => document.documentElement.style.getPropertyValue(property);
    try {
      composer();
      expect(published("--visible-height")).toBe("800px");
      expect(published("--keyboard-inset")).toBe("0px");
      cleanup();
      expect(published("--visible-height")).toBe("");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("gives a ref on ComposerInput the box, and keeps its own", () => {
    const box = createRef<HTMLTextAreaElement>();
    const handle = createRef<ComposerHandle>();
    render(
      <Composer ref={handle} onSubmit={vi.fn()}>
        <ComposerInput ref={box} />
      </Composer>,
    );
    expect(box.current).toBe(screen.getByRole("textbox"));
    expect(handle.current?.textarea).toBe(box.current);
  });

  it("writes at the caret through its ref", async () => {
    const ref = createRef<ComposerHandle>();
    render(
      <Composer ref={ref} onSubmit={vi.fn()} defaultValue="Hello world">
        <ComposerInput />
      </Composer>,
    );

    act(() => ref.current?.setSelection(5));
    act(() => ref.current?.insertText(","));

    expect(screen.getByRole("textbox")).toHaveValue("Hello, world");
    expect(ref.current?.textarea?.selectionStart).toBe(6);
    act(() => ref.current?.clear());
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("hands pasted files to onFiles in place of their names", () => {
    const onFiles = vi.fn();
    const { box } = composer({ onFiles });
    const file = new File(["x"], "shot.png", { type: "image/png" });

    const pasted = fireEvent.paste(box, { clipboardData: { files: [file] } });

    expect(onFiles).toHaveBeenCalledWith([file]);
    expect(pasted).toBe(false);
  });

  it("runs the empty box's own action in Send's place and calls onPrepare while empty", async () => {
    const voice = vi.fn();
    const onPrepare = vi.fn();
    render(
      <Composer onSubmit={vi.fn()}>
        <ComposerActions side="start">
          <button type="button">Add</button>
        </ComposerActions>
        <ComposerInput />
        <ComposerActions side="end">
          <ComposerSubmit whenEmpty={{ label: "Voice mode", icon: null, onClick: voice, onPrepare }} />
        </ComposerActions>
      </Composer>,
    );

    const start = screen.getByRole("button", { name: "Add" }).closest("[data-side=start]") as HTMLElement;
    expect(start.className).toContain("md:group-data-[layout=responsive]/composer:flex-1");

    const button = screen.getByRole("button", { name: "Voice mode" });
    await userEvent.hover(button);
    expect(onPrepare).toHaveBeenCalledTimes(1);
    await userEvent.click(button);
    expect(voice).toHaveBeenCalled();

    onPrepare.mockClear();
    await userEvent.type(screen.getByRole("textbox"), "Hi");
    const send = screen.getByRole("button", { name: "Send" });
    await userEvent.hover(send);
    expect(onPrepare).not.toHaveBeenCalled();
  });

  it("sets enterKeyHint to enter by default (matching touch Enter) and allows overriding it", () => {
    const { box } = composer();
    expect(box).toHaveAttribute("enterkeyhint", "enter");
    cleanup();
    render(
      <Composer onSubmit={vi.fn()}>
        <ComposerInput enterKeyHint="send" />
      </Composer>,
    );
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveAttribute("enterkeyhint", "send");
  });

  it("keeps focus in the text box when Send is clicked while typing, so a phone's keyboard stays up", async () => {
    const { onSubmit, box } = composer();
    await userEvent.type(box, "Still typing");
    expect(box).toHaveFocus();

    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledWith("Still typing");
    expect(box).toHaveFocus();
  });

  it("resizes in an animation frame when CSS field-sizing is unavailable, and clears height when emptied", async () => {
    const frames = stubAnimationFrames();
    vi.stubGlobal("CSS", { supports: () => false });
    const { box } = composer();
    const textarea = box as HTMLTextAreaElement;
    let scrollHeight = 44;
    Object.defineProperty(textarea, "scrollHeight", { get: () => scrollHeight, configurable: true });
    Object.defineProperty(textarea, "clientHeight", { get: () => 44, configurable: true });

    frames.flush();
    expect(textarea.style.height).toBe("");

    scrollHeight = 112;
    fireEvent.change(textarea, { target: { value: "Line 1\nLine 2\nLine 3" } });
    // Resizes in a frame, not synchronously inside the change handler.
    expect(textarea.style.height).toBe("");
    frames.flush();
    expect(textarea.style.height).toBe("112px");

    fireEvent.change(textarea, { target: { value: "" } });
    frames.flush();
    expect(textarea.style.height).toBe("");
  });

  it("re-measures the field-sizing fallback on width changes without looping on height changes", () => {
    const frames = stubAnimationFrames();
    vi.stubGlobal("CSS", { supports: () => false });
    let onResize: ResizeObserverCallback | undefined;
    class FakeResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        onResize = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);

    const { box } = composer({ defaultValue: "Wrapped line" });
    const textarea = box as HTMLTextAreaElement;
    let width = 300;
    let scrollHeight = 88;
    Object.defineProperty(textarea, "clientWidth", { get: () => width, configurable: true });
    Object.defineProperty(textarea, "scrollHeight", { get: () => scrollHeight, configurable: true });
    frames.flush();
    expect(textarea.style.height).toBe("88px");

    // First observer tick sees the 300px layout width (up from jsdom's initial 0), then a height-only tick at the
    // same width must not schedule another resize frame.
    onResize?.([], {} as ResizeObserver);
    frames.flush();
    onResize?.([], {} as ResizeObserver);
    expect(frames.pending()).toBe(0);

    // Width change (e.g. phone rotation or switching row) schedules a single resize frame.
    width = 200;
    scrollHeight = 132;
    onResize?.([], {} as ResizeObserver);
    expect(frames.pending()).toBe(1);
    frames.flush();
    expect(textarea.style.height).toBe("132px");
  });

  it("preserves scrollTop when editing mid-text in the fallback, and scrolls to keep the caret at the end visible", () => {
    const frames = stubAnimationFrames();
    vi.stubGlobal("CSS", { supports: () => false });
    const { box } = composer({ defaultValue: "1\n2\n3\n4\n5\n6\n7\n8" });
    const textarea = box as HTMLTextAreaElement;
    Object.defineProperty(textarea, "scrollHeight", { get: () => 260, configurable: true });
    Object.defineProperty(textarea, "clientHeight", { get: () => 160, configurable: true });

    // Caret in the middle: keep the reader's scrollTop rather than jumping to the end.
    textarea.scrollTop = 32;
    textarea.setSelectionRange(2, 2);
    frames.flush();
    expect(textarea.scrollTop).toBe(32);

    // Caret at the end: scroll so the newest line stays visible inside max-height.
    const next = "1\n2\n3\n4\n5\n6\n7\n8\n9";
    fireEvent.change(textarea, { target: { value: next } });
    textarea.setSelectionRange(next.length, next.length);
    frames.flush();
    expect(textarea.scrollTop).toBe(260);
  });

  it("leaves inline height alone when CSS field-sizing is supported, and reveals a page-level composer under the keyboard", () => {
    const frames = stubAnimationFrames();
    vi.stubGlobal("CSS", { supports: (prop: string, val: string) => prop === "field-sizing" && val === "content" });
    const viewport = Object.assign(new EventTarget(), { height: 500, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    vi.stubGlobal("innerHeight", 800);

    const { box } = composer();
    const textarea = box as HTMLTextAreaElement;
    const scrollIntoView = vi.spyOn(textarea, "scrollIntoView").mockImplementation(() => {});
    vi.spyOn(textarea, "getBoundingClientRect").mockReturnValue({
      top: 420,
      bottom: 510,
      left: 0,
      right: 300,
      width: 300,
      height: 90,
      x: 0,
      y: 420,
      toJSON: () => ({}),
    });

    textarea.focus();
    viewport.dispatchEvent(new Event("resize"));
    frames.flush();

    fireEvent.change(textarea, { target: { value: "Line 1\nLine 2\nLine 3" } });
    frames.flush();
    expect(textarea.style.height).toBe("");
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });

    // Inside KeyboardFrame, the frame itself pins the footer above the keyboard, so no outer scrollIntoView runs.
    cleanup();
    const { container } = render(
      <KeyboardFrame>
        <KeyboardFrameFooter>
          <Composer onSubmit={vi.fn()}>
            <ComposerInput />
          </Composer>
        </KeyboardFrameFooter>
      </KeyboardFrame>,
    );
    const framed = container.querySelector("textarea") as HTMLTextAreaElement;
    const framedScroll = vi.spyOn(framed, "scrollIntoView").mockImplementation(() => {});
    vi.spyOn(framed, "getBoundingClientRect").mockReturnValue({
      top: 420,
      bottom: 510,
      left: 0,
      right: 300,
      width: 300,
      height: 90,
      x: 0,
      y: 420,
      toJSON: () => ({}),
    });
    framed.focus();
    viewport.dispatchEvent(new Event("resize"));
    frames.flush();
    fireEvent.change(framed, { target: { value: "Line 1\nLine 2" } });
    frames.flush();
    expect(framedScroll).not.toHaveBeenCalled();
  });
});
