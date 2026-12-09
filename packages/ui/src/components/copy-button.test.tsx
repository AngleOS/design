// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopyButton } from "./copy-button.js";

const execCommand = document.execCommand;

// What a copy shows lasts one or two seconds, and its status is filled and removed on timers: the tests that look at
// them fake the timers, so a loaded runner's late tasks can't outlast them (design#93).
function stubClipboard() {
  const writeText = vi.fn(async (_text: string) => {});
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  return writeText;
}

// Focused first, as a click leaves it, so the status goes beside the button and leaves with the test's render.
async function click(name: string) {
  const button = screen.getByRole("button", { name });
  button.focus();
  await act(async () => fireEvent.click(button));
}

afterEach(() => {
  document.execCommand = execCommand;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CopyButton", () => {
  it("copies its text, keeping the icon's name, and calls back", async () => {
    const user = userEvent.setup();
    const onCopied = vi.fn();
    render(<CopyButton label="Copy link" text="https://example.test/a/1" onCopied={onCopied} />);

    await user.click(screen.getByRole("button", { name: "Copy link" }));

    expect(await navigator.clipboard.readText()).toBe("https://example.test/a/1");
    expect(onCopied).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Copy link" })).toHaveFocus();
  });

  it("reads Copy, then Copied, in the labelled variant", async () => {
    vi.useFakeTimers();
    const writeText = stubClipboard();
    render(<CopyButton variant="labelled" label="Copy as code" text={() => "curl"} />);

    await click("Copy as code");

    expect(writeText).toHaveBeenCalledWith("curl");
    expect(screen.getByRole("button", { name: "Copied" })).toHaveTextContent("Copied");
  });

  it("says Copied to a screen reader", async () => {
    vi.useFakeTimers();
    stubClipboard();
    render(<CopyButton label="Copy key" text="sk-1" />);

    await click("Copy key");
    act(() => vi.advanceTimersByTime(100));

    expect(screen.getByRole("status")).toHaveTextContent("Copied");
  });

  it("copies without the Clipboard API, as on a self-hosted plain-HTTP origin", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    const execCommand = vi.fn(() => true);
    document.execCommand = execCommand;
    render(<CopyButton variant="labelled" label="Copy" text="x" />);

    await click("Copy");

    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(execCommand).toHaveBeenCalledWith("copy");
  });

  it("says so in the button and a status when even the copy command fails, then calls back", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    document.execCommand = vi.fn(() => false);
    const onFailed = vi.fn();
    render(<CopyButton variant="labelled" label="Copy" text="x" onFailed={onFailed} />);

    await click("Copy");
    act(() => vi.advanceTimersByTime(100));

    expect(screen.getByRole("button", { name: "Couldn't copy" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Couldn't copy");
    expect(onFailed).toHaveBeenCalledOnce();
  });

  it("keeps the icon's name when it can't copy, and turns back after two seconds", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    document.execCommand = vi.fn(() => false);
    const { container } = render(<CopyButton label="Copy key" text="x" />);

    await click("Copy key");
    expect(container.querySelector(".lucide-circle-alert")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(2000));
    expect(container.querySelector(".lucide-circle-alert")).not.toBeInTheDocument();
    expect(container.querySelector(".lucide-copy")).toBeInTheDocument();
  });

  it("turns back into Copy after a second", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    document.execCommand = vi.fn(() => true);
    render(<CopyButton variant="labelled" label="Copy" text="x" />);

    await click("Copy");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
  });
});
