import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { isLongPaste, PastedTextChips, pasteLabel, pasteSize } from "./pasted-text.js";

describe("pasted text", () => {
  it("is long past its characters or lines", () => {
    expect(isLongPaste("x".repeat(2000))).toBe(false);
    expect(isLongPaste("x".repeat(2001))).toBe(true);
    expect(isLongPaste("a\n".repeat(40))).toBe(true);
    expect(isLongPaste("a\nb\nc", { lines: 2 })).toBe(true);
    expect(isLongPaste("abc", { chars: 3 })).toBe(false);
  });

  it("names and sizes each paste", () => {
    expect(pasteLabel(0)).toBe("Pasted text");
    expect(pasteLabel(1)).toBe("Pasted text 2");
    expect(pasteSize("a\nb")).toBe("2 lines");
    expect(pasteSize("x".repeat(1200))).toBe("1,200 characters");
  });

  it("drops a paste emptied in its dialog", async () => {
    const onRemove = vi.fn();
    const pastes = [{ key: 7, text: "" }];
    render(<PastedTextChips pastes={pastes} onChange={vi.fn()} onRemove={onRemove} onInsert={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Open Pasted text" }));
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onRemove).toHaveBeenCalledWith(7);
  });
});
