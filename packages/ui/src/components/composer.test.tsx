import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Composer,
  ComposerActions,
  type ComposerHandle,
  ComposerInput,
  type ComposerProps,
  ComposerSubmit,
} from "./composer.js";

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

describe("Composer", () => {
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

  it("runs the empty box's own action in Send's place", async () => {
    const voice = vi.fn();
    render(
      <Composer onSubmit={vi.fn()}>
        <ComposerInput />
        <ComposerSubmit whenEmpty={{ label: "Voice mode", icon: null, onClick: voice }} />
      </Composer>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Voice mode" }));
    expect(voice).toHaveBeenCalled();

    await userEvent.type(screen.getByRole("textbox"), "Hi");
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
  });
});
