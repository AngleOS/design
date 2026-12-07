import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button.js";
import { ConfirmDialog } from "./confirm-dialog.js";

function deferred() {
  let settle: (value: void | string) => void = () => {};
  const promise = new Promise<void | string>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

function renderDelete(onConfirm: () => Promise<void | string>, destructive?: boolean) {
  render(
    <ConfirmDialog
      trigger={<Button>Delete item</Button>}
      title="Delete item?"
      description="This can't be undone."
      confirm="Delete"
      confirming="Deleting…"
      destructive={destructive}
      onConfirm={onConfirm}
    />,
  );
}

describe("ConfirmDialog", () => {
  it("stays open while the action runs, shows it running, and closes once it's done", async () => {
    const user = userEvent.setup();
    const action = deferred();
    renderDelete(() => action.promise);

    await user.click(screen.getByRole("button", { name: "Delete item" }));
    expect(screen.getByRole("button", { name: "Delete" })).toHaveAttribute(
      "data-variant",
      "destructive",
    );
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    action.settle();

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("ignores a second click while the action runs", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const action = deferred();
    const onConfirm = vi.fn(() => action.promise);
    renderDelete(onConfirm);

    await user.click(screen.getByRole("button", { name: "Delete item" }));
    const confirm = screen.getByRole("button", { name: "Delete" });
    await user.click(confirm);
    await user.click(confirm);

    expect(onConfirm).toHaveBeenCalledTimes(1);
    action.settle();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it.each([
    ["returns a message", () => Promise.resolve("The item is still in use.")],
    ["throws", () => Promise.reject(new Error("The item is still in use."))],
  ])("shows the error inside and stays open when the action %s", async (_, onConfirm) => {
    const user = userEvent.setup();
    renderDelete(onConfirm);

    await user.click(screen.getByRole("button", { name: "Delete item" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));

    const dialog = screen.getByRole("alertdialog");
    expect(await screen.findByRole("alert")).toHaveTextContent("The item is still in use.");
    expect(dialog).toContainElement(screen.getByRole("alert"));
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  it("clears the error once the dialog is closed", async () => {
    const user = userEvent.setup();
    renderDelete(() => Promise.resolve("Not now."));

    await user.click(screen.getByRole("button", { name: "Delete item" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Delete item" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("blocks Escape while the action runs", async () => {
    const user = userEvent.setup();
    const action = deferred();
    renderDelete(() => action.promise);

    await user.click(screen.getByRole("button", { name: "Delete item" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.keyboard("{Escape}");

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    action.settle();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("returns the focus to its trigger when it closes", async () => {
    const user = userEvent.setup();
    renderDelete(() => Promise.resolve());

    await user.click(screen.getByRole("button", { name: "Delete item" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Delete item" })).toHaveFocus());
  });

  it("styles the confirm button plainly for an action that isn't destructive", async () => {
    const user = userEvent.setup();
    renderDelete(() => Promise.resolve(), false);

    await user.click(screen.getByRole("button", { name: "Delete item" }));

    expect(screen.getByRole("button", { name: "Delete" })).toHaveAttribute(
      "data-variant",
      "default",
    );
  });

  it("returns the focus to what opened it when the caller keeps open", async () => {
    const user = userEvent.setup();
    function FromAForm() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Save</Button>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title="Members lose 2 items"
            description="They can't use them any more."
            confirm="Save anyway"
            confirming="Saving…"
            onConfirm={() => Promise.resolve()}
          />
        </>
      );
    }
    render(<FromAForm />);

    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toHaveFocus());
  });

  it("returns the focus to its opener rather than to what had it", async () => {
    const user = userEvent.setup();
    function FromAMenu() {
      const [open, setOpen] = useState(false);
      const opener = useRef<HTMLButtonElement>(null);
      return (
        <>
          <Button ref={opener}>Options</Button>
          <Button onClick={() => setOpen(true)}>Delete item</Button>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            opener={opener}
            title="Delete it?"
            description="It can't be undone."
            confirm="Delete"
            confirming="Deleting…"
            onConfirm={() => Promise.resolve()}
          />
        </>
      );
    }
    render(<FromAMenu />);

    await user.click(screen.getByRole("button", { name: "Delete item" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Options" })).toHaveFocus());
  });

  it("opens and closes through its caller when the caller keeps open", async () => {
    const user = userEvent.setup();
    function FromAMenu() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <p>{open ? "open" : "closed"}</p>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title="Delete item?"
            description="This can't be undone."
            confirm="Delete"
            confirming="Deleting…"
            onConfirm={() => Promise.resolve()}
          />
        </>
      );
    }
    render(<FromAMenu />);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("closed")).toBeInTheDocument();
  });
});
