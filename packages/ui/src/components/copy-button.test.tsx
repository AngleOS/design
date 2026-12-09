// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopyButton } from "./copy-button.js";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const execCommand = document.execCommand;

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
    const user = userEvent.setup();
    render(<CopyButton variant="labelled" label="Copy as code" text={() => "curl"} />);

    await user.click(screen.getByRole("button", { name: "Copy as code" }));

    // First: it reads Copied for only a second, which reading the clipboard can outlast on a loaded runner.
    expect(await screen.findByRole("button", { name: "Copied" })).toHaveTextContent("Copied");
    expect(await navigator.clipboard.readText()).toBe("curl");
  });

  it("says Copied to a screen reader", async () => {
    const user = userEvent.setup();
    render(<CopyButton label="Copy key" text="sk-1" />);

    await user.click(screen.getByRole("button", { name: "Copy key" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Copied"));
  });

  it("copies without the Clipboard API, as on a self-hosted plain-HTTP origin", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    const execCommand = vi.fn(() => true);
    document.execCommand = execCommand;
    render(<CopyButton variant="labelled" label="Copy" text="x" />);

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(execCommand).toHaveBeenCalledWith("copy");
  });

  it("says so when even the copy command fails", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    document.execCommand = vi.fn(() => false);
    render(<CopyButton variant="labelled" label="Copy" text="x" />);

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't copy"));
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
  });

  it("turns back into Copy after a second", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    document.execCommand = vi.fn(() => true);
    render(<CopyButton variant="labelled" label="Copy" text="x" />);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy" })));
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
  });
});
