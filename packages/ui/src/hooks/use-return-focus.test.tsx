import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useEffect, useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
} from "../components/alert-dialog.js";
import { ConfirmDialog } from "../components/confirm-dialog.js";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "../components/dialog.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/dropdown-menu.js";

function Picker() {
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus(), []);
  return <input ref={search} type="search" aria-label="Search options" />;
}

function RowMenu({ keepFocus = false }: { keepFocus?: boolean }) {
  const [dialog, setDialog] = useState<"edit" | "close">();
  const [picking, setPicking] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger>Row actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => setDialog("edit")}>Edit</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("close")}>Close</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={dialog === "edit"} onOpenChange={(open) => !open && setDialog(undefined)}>
        <DialogContent
          aria-describedby={undefined}
          onCloseAutoFocus={keepFocus ? (event) => event.preventDefault() : undefined}
        >
          <DialogTitle>Edit</DialogTitle>
          <button
            type="button"
            onClick={() => {
              setDialog(undefined);
              setPicking(true);
            }}
          >
            Switch option
          </button>
        </DialogContent>
      </Dialog>
      <AlertDialog open={dialog === "close"} onOpenChange={(open) => !open && setDialog(undefined)}>
        <AlertDialogContent aria-describedby={undefined}>
          <AlertDialogTitle>Close?</AlertDialogTitle>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
        </AlertDialogContent>
      </AlertDialog>
      {picking && <Picker />}
    </>
  );
}

function SheetMenu({ confirm = false }: { confirm?: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger>More actions</DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          data-animation-name={open ? "sheet-in" : "sheet-out"}
        >
          <DialogTitle>Session</DialogTitle>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setConfirming(true);
            }}
          >
            Close session
          </button>
        </DialogContent>
      </Dialog>
      {confirm ? (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="Close this session?"
          description="It stops."
          confirm="Close session"
          confirming="Closing…"
          onConfirm={async () => {}}
        />
      ) : (
        <AlertDialog open={confirming} onOpenChange={setConfirming}>
          <AlertDialogContent aria-describedby={undefined}>
            <AlertDialogTitle>Close this session?</AlertDialogTitle>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

async function openFromMenu(item: string) {
  const trigger = screen.getByRole("button", { name: "Row actions" });
  trigger.focus();
  await userEvent.keyboard("{Enter}");
  const menuItem = await screen.findByRole("menuitem", { name: item });
  await waitFor(() => expect(screen.getAllByRole("menuitem")[0]).toHaveFocus());
  while (document.activeElement !== menuItem) await userEvent.keyboard("{ArrowDown}");
  await userEvent.keyboard("{Enter}");
  return trigger;
}

describe("useReturnFocus", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["a dialog", "Edit"],
    ["an alert dialog", "Close"],
  ])("gives focus back to the menu's button when %s its item opened closes", async (_, item) => {
    render(<RowMenu />);
    const trigger = await openFromMenu(item);
    await screen.findByRole(item === "Edit" ? "dialog" : "alertdialog");

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(trigger).toHaveFocus());
  });

  // The sheet's button no longer names the sheet once it closes, and the row's sheet closes as the alert dialog opens.
  it.each([
    ["an alert dialog", false],
    ["a confirm dialog", true],
  ])("gives focus back to the sheet's button when %s its row opened closes after the sheet has gone", async (_, confirm) => {
    // jsdom 29's cssstyle drops animationName from inline styles, so expose the test's animationName via getComputedStyle
    // to exercise Radix Presence keeping the exiting sheet mounted until animationend.
    const realGetComputedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = realGetComputedStyle(el, pseudo);
      if (!(el instanceof Element)) return style;
      return new Proxy(style, {
        get: (t, p) =>
          p === "animationName"
            ? (el.getAttribute("data-animation-name") ?? "none")
            : Reflect.get(t, p),
      });
    });

    render(<SheetMenu confirm={confirm} />);
    const trigger = screen.getByRole("button", { name: "More actions" });
    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole("button", { name: "Close session" }));
    await screen.findByRole("alertdialog");
    const sheet = screen.getByRole("dialog", { hidden: true });
    // jsdom's events don't carry animationName.
    const animationEnd = new Event("animationend");
    Object.defineProperty(animationEnd, "animationName", { value: "sheet-out" });
    fireEvent(sheet, animationEnd);
    await waitFor(() => expect(sheet).not.toBeInTheDocument());

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("leaves focus be where the dialog says to", async () => {
    render(<RowMenu keepFocus />);
    const trigger = await openFromMenu("Edit");
    await screen.findByRole("dialog");

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger).not.toHaveFocus();
  });

  it("leaves focus on what the dialog's action opened as it closed", async () => {
    render(<RowMenu />);
    await openFromMenu("Edit");
    await screen.findByRole("dialog");

    await userEvent.click(screen.getByRole("button", { name: "Switch option" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(screen.getByRole("searchbox", { name: "Search options" })).toHaveFocus();
  });

  // Safari doesn't focus a button as it's clicked, so the dialog opens with focus on the page.
  it("gives focus back to a trigger Safari didn't focus, not to what had focus before it", async () => {
    render(
      <>
        <input aria-label="Message" />
        <Dialog>
          <DialogTrigger>Share</DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Share</DialogTitle>
          </DialogContent>
        </Dialog>
      </>,
    );
    const trigger = screen.getByRole("button", { name: "Share" });
    const openUnfocused = async () => {
      const message = screen.getByRole("textbox", { name: "Message" });
      message.focus();
      message.blur();
      fireEvent.click(trigger);
      await screen.findByRole("dialog");
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    };

    await openUnfocused();
    await openUnfocused();

    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
