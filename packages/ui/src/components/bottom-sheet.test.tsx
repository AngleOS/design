import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  BottomSheet,
  BottomSheetBackRow,
  BottomSheetRow,
  swipeCloseDistancePx,
  useRowFocus,
} from "./bottom-sheet.js";
import { Button } from "./button.js";

describe("BottomSheet", () => {
  it("closes on a downward drag past swipeCloseDistancePx and ignores a short drag", () => {
    const onOpenChange = vi.fn();
    render(
      <BottomSheet open onOpenChange={onOpenChange} title="Actions">
        <BottomSheetRow>Share</BottomSheetRow>
      </BottomSheet>,
    );

    const header = screen.getByRole("heading", { name: "Actions" }).parentElement as HTMLElement;

    // Short, slow drag springs back without closing. jsdom stamps events with Date.now(): pinned, or on a slow runner
    // the pointerUp lands 16-60ms after pointerDown and the 30px read as a flick (>= 0.5 px/ms).
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    try {
      fireEvent.pointerDown(header, { clientY: 100, pointerId: 1 });
      fireEvent.pointerMove(header, { clientY: 130, pointerId: 1 });
      now.mockReturnValue(1_500);
      fireEvent.pointerUp(header, { clientY: 130, pointerId: 1 });
    } finally {
      now.mockRestore();
    }
    expect(onOpenChange).not.toHaveBeenCalled();

    // Drag past threshold closes.
    fireEvent.pointerDown(header, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(header, { clientY: 100 + swipeCloseDistancePx, pointerId: 1 });
    fireEvent.pointerUp(header, { clientY: 100 + swipeCloseDistancePx, pointerId: 1 });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("moves focus between a sheet's main view and sub-view via useRowFocus", async () => {
    const user = userEvent.setup();
    function SubViewSheet() {
      const [open, setOpen] = useState(true);
      const [sub, setSub] = useState(false);
      const { rows, focusRow } = useRowFocus();
      return (
        <BottomSheet
          open={open}
          onOpenChange={setOpen}
          trigger={<Button>Open</Button>}
          title="Options"
        >
          <div ref={rows} className="flex flex-col">
            {sub ? (
              <BottomSheetBackRow
                onClick={() => {
                  focusRow("more");
                  setSub(false);
                }}
              />
            ) : (
              <BottomSheetRow
                data-row="more"
                onClick={() => {
                  focusRow("back");
                  setSub(true);
                }}
              >
                More options
              </BottomSheetRow>
            )}
          </div>
        </BottomSheet>
      );
    }

    render(<SubViewSheet />);
    await user.click(screen.getByRole("button", { name: "More options" }));
    expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "More options" })).toHaveFocus();
  });
});
