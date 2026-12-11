import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DictateButton } from "./dictate-button.js";

describe("DictateButton", () => {
  it("starts, stops, and waits as one button", async () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    const { rerender } = render(<DictateButton state="idle" onStart={onStart} onStop={onStop} />);
    const button = screen.getByRole("button", { name: "Dictate" });
    await userEvent.click(button);
    expect(onStart).toHaveBeenCalledTimes(1);

    rerender(<DictateButton state="recording" onStart={onStart} onStop={onStop} />);
    await userEvent.click(screen.getByRole("button", { name: "Stop dictating" }));
    expect(onStop).toHaveBeenCalledTimes(1);

    rerender(<DictateButton state="transcribing" onStart={onStart} onStop={onStop} />);
    const waiting = screen.getByRole("button", { name: "Transcribing" });
    expect(waiting).toBe(button);
    expect(waiting).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(waiting);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
