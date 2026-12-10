import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from "./alert-dialog.js";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "./dialog.js";
import { Input } from "./input.js";

const fitsTheVisibleHeight =
  "max-h-[calc(var(--visible-height,100dvh)_-_var(--safe-top)_-_var(--safe-bottom)_-_2rem)]";

const centredInWhatIsVisible = [
  "top-[var(--visible-top,0px)]",
  "translate-y-[calc(var(--visible-height,100dvh)/2-50%)]",
];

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
    expect(dialog).toHaveClass(...centredInWhatIsVisible, "keyboard-follow");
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
    expect(dialog).toHaveClass(...centredInWhatIsVisible, "keyboard-follow");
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

  // The engine is shared: a dialog closing over a page with a text field on it leaves the field's use running.
  it("leave the visible height published as one closes over a page that still uses it", () => {
    vi.stubGlobal(
      "visualViewport",
      Object.assign(new EventTarget(), { height: 460, offsetTop: 0, scale: 1 }),
    );
    const page = render(<Input aria-label="Search" />);
    const dialog = render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Edit key</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    dialog.unmount();

    expect(document.documentElement.style.getPropertyValue("--visible-height")).toBe("460px");
    page.unmount();
    expect(document.documentElement.style.getPropertyValue("--visible-height")).toBe("");
  });
});
