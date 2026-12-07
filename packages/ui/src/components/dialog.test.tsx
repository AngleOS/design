import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from "./alert-dialog.js";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "./dialog.js";

const fitsTheVisibleHeight =
  "max-h-[calc(var(--visible-height,100dvh)_-_var(--safe-top)_-_var(--safe-bottom)_-_2rem)]";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("dialogs on a small screen", () => {
  it("cap a Dialog to the visible height, scroll inside it and keep its footer in view", () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Edit key</DialogTitle>
          <DialogFooter>Save</DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveClass(fitsTheVisibleHeight, "overflow-y-auto", "overscroll-contain");
    expect(dialog).toHaveClass("top-[calc(var(--visible-height,100dvh)/2)]");
    expect(screen.getByText("Save")).toHaveClass("sticky", "-bottom-4");
  });

  it("cap an AlertDialog the same way", () => {
    render(
      <AlertDialog open>
        <AlertDialogContent aria-describedby={undefined}>
          <AlertDialogTitle>Delete item?</AlertDialogTitle>
          <AlertDialogFooter>Delete</AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveClass(fitsTheVisibleHeight, "overflow-y-auto", "overscroll-contain");
    expect(dialog).toHaveClass("top-[calc(var(--visible-height,100dvh)/2)]");
    expect(screen.getByText("Delete")).toHaveClass("sticky", "-bottom-4");
  });

  it("publish the visible height while open, for the iOS keyboard", () => {
    vi.stubGlobal(
      "visualViewport",
      Object.assign(new EventTarget(), { height: 460, offsetTop: 0, scale: 1 }),
    );
    const { unmount } = render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Edit key</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    expect(document.documentElement.style.getPropertyValue("--visible-height")).toBe("460px");

    unmount();

    expect(document.documentElement.style.getPropertyValue("--visible-height")).toBe("");
  });
});
