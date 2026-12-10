import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overlayIds } from "../lib/page-history.js";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogTrigger } from "./alert-dialog.js";
import { BottomSheet } from "./bottom-sheet.js";
import { Button } from "./button.js";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./dialog.js";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "./sheet.js";
import { Sidebar, SidebarProvider, SidebarTrigger } from "./sidebar.js";

const entries = () => overlayIds(window.history.state);
// Each history step is taken a few tasks on, which a loaded runner can run late (design#93): wait for it, not a time.
const settled = (count: number) => vi.waitFor(() => expect(entries()).toHaveLength(count));
const tasks = () => new Promise((resolve) => setTimeout(resolve, 50));
const dialog = (name: string) => screen.queryByRole("dialog", { name });
const alertDialog = (name: string) => screen.queryByRole("alertdialog", { name });

beforeEach(() => window.history.replaceState(null, "", "/page"));
afterEach(async () => {
  cleanup();
  await settled(0);
  await tasks();
  vi.unstubAllGlobals();
});

function TheSheet({ closeOnBack }: { closeOnBack?: boolean }) {
  return (
    <Sheet closeOnBack={closeOnBack}>
      <SheetTrigger asChild>
        <Button>Open sheet</Button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined}>
        <SheetTitle>Details</SheetTitle>
        <Dialog>
          <DialogTrigger asChild>
            <Button>Rename</Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Rename</DialogTitle>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}

function TheBottomSheet() {
  const [open, setOpen] = useState(false);
  return (
    <BottomSheet
      open={open}
      onOpenChange={setOpen}
      title="Actions"
      trigger={<Button>Open actions</Button>}
    >
      Copy
    </BottomSheet>
  );
}

describe("close on back", () => {
  it.each([
    ["a Sheet", () => <TheSheet />, "Open sheet", () => dialog("Details")],
    [
      "a Dialog",
      () => (
        <Dialog>
          <DialogTrigger asChild>
            <Button>Open dialog</Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Edit</DialogTitle>
          </DialogContent>
        </Dialog>
      ),
      "Open dialog",
      () => dialog("Edit"),
    ],
    [
      "an AlertDialog",
      () => (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button>Delete</Button>
          </AlertDialogTrigger>
          <AlertDialogContent aria-describedby={undefined}>
            <AlertDialogTitle>Delete it?</AlertDialogTitle>
          </AlertDialogContent>
        </AlertDialog>
      ),
      "Delete",
      () => alertDialog("Delete it?"),
    ],
    ["a BottomSheet", () => <TheBottomSheet />, "Open actions", () => dialog("Actions")],
  ])("closes %s on back and keeps the page", async (_, Overlay, opener, overlay) => {
    render(<Overlay />);
    await userEvent.click(screen.getByRole("button", { name: opener }));
    expect(overlay()).not.toBeNull();
    await settled(1);

    window.history.back();

    await vi.waitFor(() => expect(overlay()).toBeNull());
    expect(entries()).toEqual([]);
    expect(window.location.pathname).toBe("/page");
  });

  it("closes the phone's sidebar on back", async () => {
    vi.stubGlobal("innerWidth", 390);
    render(
      <SidebarProvider>
        <Sidebar>Chats</Sidebar>
        <SidebarTrigger />
      </SidebarProvider>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Open sidebar" }));
    expect(dialog("Menu")).not.toBeNull();
    await settled(1);

    window.history.back();

    await vi.waitFor(() => expect(dialog("Menu")).toBeNull());
    expect(screen.getByRole("button", { name: "Open sidebar" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("closes a Dialog opened over a Sheet first, then the Sheet", async () => {
    render(<TheSheet />);
    await userEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    await settled(1);
    await userEvent.click(screen.getByRole("button", { name: "Rename" }));
    await settled(2);

    window.history.back();
    await vi.waitFor(() => expect(dialog("Rename")).toBeNull());
    expect(dialog("Details")).not.toBeNull();

    window.history.back();
    await vi.waitFor(() => expect(dialog("Details")).toBeNull());
    expect(window.location.pathname).toBe("/page");
  });

  it("leaves no entry behind when Escape closes it", async () => {
    render(<TheSheet />);
    const length = window.history.length;
    for (let time = 0; time < 3; time++) {
      await userEvent.click(screen.getByRole("button", { name: "Open sheet" }));
      await settled(1);
      await userEvent.keyboard("{Escape}");
      expect(dialog("Details")).toBeNull();
      await settled(0);
    }
    await tasks();
    // The entry pushed is the one stepped off and pushed again: history is as long as after the first open.
    expect(window.history.length).toBeLessThanOrEqual(length + 1);
    expect(entries()).toEqual([]);
  });

  it("takes no entry with closeOnBack={false}", async () => {
    render(<TheSheet closeOnBack={false} />);
    const length = window.history.length;
    await userEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    await tasks();

    expect(dialog("Details")).not.toBeNull();
    expect(entries()).toEqual([]);
    expect(window.history.length).toBe(length);
  });

  it("takes no entry for an open it is given with no onOpenChange, which back could not close", async () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Pinned</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    await tasks();

    expect(dialog("Pinned")).not.toBeNull();
    expect(entries()).toEqual([]);
  });
});
