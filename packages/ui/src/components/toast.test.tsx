// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Toaster, toast } from "./toast.js";

// jsdom has no showPopover, so the region stays closed: queries reach into it with hidden. Since jsdom 31 its UA
// stylesheet hides a closed [popover] and focus can't enter it, so show it as a browser without the Popover API would.
const popoverShown = document.createElement("style");
popoverShown.textContent = "[popover] { display: block; }";
beforeAll(() => {
  document.head.append(popoverShown);
});
afterAll(() => {
  popoverShown.remove();
});

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
});

// The toast itself: announce()'s status holds the same text.
const toastWith = (text: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=toast]")].find((li) => li.textContent?.includes(text));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("toast", () => {
  it("updates the toast with the same id in place", async () => {
    render(<Toaster />);
    act(() => {
      toast.loading("Saving Q3 report.pdf", { id: "save" });
    });
    const shown = (await screen.findByText("Saving Q3 report.pdf")).closest("li");
    expect(shown).toHaveAttribute("data-type", "loading");

    act(() => {
      toast.success("Saved Q3 report.pdf", { id: "save" });
    });
    expect(toastWith("Saved Q3 report.pdf")).toBe(shown);
    expect(shown).toHaveAttribute("data-type", "success");
    expect(toast.getToasts()).toHaveLength(1);
  });

  it("returns a new id for each toast without one", () => {
    const first = toast("Draft saved");
    const second = toast("Draft saved");
    expect(first).not.toBe(second);
    expect(toast.getToasts().map((each) => each.id)).toEqual([first, second]);
  });

  it("dismisses one toast, or every toast, and tells onDismiss", () => {
    const onDismiss = vi.fn();
    const first = toast("Moved Q1 report.pdf", { onDismiss });
    toast("Moved Q2 report.pdf", { onDismiss });
    toast.dismiss(first);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onDismiss.mock.calls[0]![0]).toMatchObject({ id: first, title: "Moved Q1 report.pdf" });
    expect(toast.getToasts()).toHaveLength(1);

    toast.dismiss();
    expect(onDismiss).toHaveBeenCalledTimes(2);
    expect(toast.getToasts()).toEqual([]);
  });

  it("can be passed around unbound, as toast.error often is", () => {
    const report = toast.error;
    report("Couldn't save the report");
    expect(toast.getToasts()[0]).toMatchObject({ type: "error", title: "Couldn't save the report" });
  });
});

describe("toast.promise", () => {
  it("turns the loading toast into the success message, and unwrap gives the value", async () => {
    render(<Toaster />);
    let finish!: (name: string) => void;
    const done = vi.fn();
    let result!: ReturnType<typeof toast.promise<string>>;
    act(() => {
      result = toast.promise(new Promise<string>((resolve) => (finish = resolve)), {
        loading: "Uploading Q3 report.pdf",
        success: (name) => `Uploaded ${name}`,
        error: "Couldn't upload Q3 report.pdf",
        finally: done,
      });
    });
    const shown = (await screen.findByText("Uploading Q3 report.pdf")).closest("li");
    await act(async () => {
      finish("Q3 report.pdf");
      await expect(result.unwrap()).resolves.toBe("Q3 report.pdf");
    });
    await waitFor(() => expect(toastWith("Uploaded Q3 report.pdf")).toBe(shown));
    expect(shown).toHaveAttribute("data-type", "success");
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
  });

  it("shows the error message when it rejects, and unwrap rejects with the reason", async () => {
    render(<Toaster />);
    const reason = new Error("offline");
    let result!: ReturnType<typeof toast.promise>;
    act(() => {
      result = toast.promise(Promise.reject(reason), {
        loading: "Uploading Q3 report.pdf",
        error: (error) => ({ message: "Couldn't upload Q3 report.pdf", description: (error as Error).message }),
      });
    });
    await act(async () => {
      await expect(result.unwrap()).rejects.toBe(reason);
    });
    const shown = (await screen.findByText("Couldn't upload Q3 report.pdf")).closest("li");
    expect(shown).toHaveAttribute("data-type", "error");
    expect(shown).toHaveTextContent("offline");
  });

  it("leaves no unhandled rejection when nobody unwraps it", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      toast.promise(Promise.reject(new Error("offline")), { loading: "Uploading", error: "Couldn't upload" });
      await pause(20);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });

  it("dismisses the loading toast when it has no message for the outcome", async () => {
    render(<Toaster />);
    act(() => {
      toast.promise(Promise.resolve(), { loading: "Archiving" });
    });
    await waitFor(() => expect(toast.getToasts()).toEqual([]));
  });
});

describe("Toaster", () => {
  it("closes a toast after its duration and tells onAutoClose", async () => {
    const onAutoClose = vi.fn();
    const onDismiss = vi.fn();
    render(<Toaster duration={100} />);
    act(() => {
      toast("Draft saved", { onAutoClose, onDismiss });
    });
    await waitFor(() => expect(onAutoClose).toHaveBeenCalledOnce());
    expect(onDismiss).not.toHaveBeenCalled();
    expect(toast.getToasts()).toEqual([]);
  });

  it("closes toasts on their timers with expand, which only lays them out open", async () => {
    const onAutoClose = vi.fn();
    render(<Toaster expand duration={100} />);
    act(() => {
      toast("Draft saved", { onAutoClose });
    });
    expect(document.querySelector("[data-slot=toaster]")).toHaveAttribute("data-expanded");
    await waitFor(() => expect(onAutoClose).toHaveBeenCalledOnce());
    expect(toast.getToasts()).toEqual([]);
  });

  it("keeps a loading toast, and one with duration Infinity, until dismissed", async () => {
    render(<Toaster duration={50} />);
    act(() => {
      toast.loading("Uploading");
      toast("A new version is ready", { duration: Number.POSITIVE_INFINITY });
    });
    await pause(150);
    expect(toast.getToasts()).toHaveLength(2);
    // One that stays has a close button.
    expect(screen.getByRole("button", { name: "Close", hidden: true })).toBeInTheDocument();
  });

  it("pauses the timers while the pointer is over the toasts", async () => {
    render(<Toaster duration={150} />);
    act(() => {
      toast("Draft saved");
    });
    const region = document.querySelector("[data-slot=toaster]")!;
    fireEvent.pointerEnter(region, { pointerType: "mouse" });
    await waitFor(() => expect(region).toHaveAttribute("data-expanded"));
    await pause(300);
    expect(toast.getToasts()).toHaveLength(1);

    fireEvent.pointerLeave(region, { pointerType: "mouse" });
    await waitFor(() => expect(toast.getToasts()).toEqual([]));
  });

  it("holds the deck open for keyboard focus, and for a click only while the pointer is over it", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Save</button>
        <Toaster duration={150} />
      </>,
    );
    act(() => {
      toast("Draft saved");
      toast("Moved Q1 report.pdf");
    });
    const region = document.querySelector("[data-slot=toaster]")!;
    const text = toastWith("Draft saved")!.querySelector("p")!;

    // A click on a toast's text focuses the list; once the pointer leaves, the timers run again.
    await user.pointer({ keys: "[MouseLeft]", target: text });
    fireEvent.pointerEnter(region, { pointerType: "mouse" });
    expect(region.querySelector("ol")).toHaveFocus();
    fireEvent.pointerLeave(region, { pointerType: "mouse" });
    expect(region).not.toHaveAttribute("data-expanded");
    await waitFor(() => expect(toast.getToasts()).toEqual([]));

    // Alt+T holds it open, timers paused, until focus leaves.
    screen.getByRole("button", { name: "Save" }).focus();
    act(() => {
      toast("Draft saved");
    });
    await user.keyboard("{Alt>}t{/Alt}");
    expect(region).toHaveAttribute("data-expanded");
    await pause(300);
    expect(toast.getToasts()).toHaveLength(1);
    await user.keyboard("{Escape}");
    expect(region).not.toHaveAttribute("data-expanded");
    await waitFor(() => expect(toast.getToasts()).toEqual([]));
  });

  it("runs an action, then closes its toast, unless the action prevents it", async () => {
    const user = userEvent.setup();
    const undo = vi.fn();
    render(<Toaster />);
    act(() => {
      toast("3 chats archived", { action: { label: "Undo", onClick: undo } });
      toast("Moved to Archive", { action: { label: "Open", onClick: (event) => event.preventDefault() } });
    });
    await user.click(await screen.findByRole("button", { name: "Undo", hidden: true }));
    expect(undo).toHaveBeenCalledOnce();
    expect(toast.getToasts().map((each) => each.title)).toEqual(["Moved to Archive"]);

    await user.click(screen.getByRole("button", { name: "Open", hidden: true }));
    expect(toast.getToasts()).toHaveLength(1);
  });

  it("shows the deck's first few and keeps the rest out of reach", async () => {
    render(<Toaster visibleToasts={2} />);
    act(() => {
      toast("Moved Q1 report.pdf");
      toast("Moved Q2 report.pdf");
      toast("Moved Q3 report.pdf");
    });
    expect(toastWith("Moved Q3 report.pdf")).toHaveAttribute("data-front");
    expect(toastWith("Moved Q2 report.pdf")).not.toHaveAttribute("data-beyond");
    const last = toastWith("Moved Q1 report.pdf")!;
    expect(last).toHaveAttribute("data-beyond");
    expect(last).toHaveAttribute("inert");
  });

  it("moves focus to the toasts on Alt+T and back on Escape", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Save</button>
        <Toaster />
      </>,
    );
    const save = screen.getByRole("button", { name: "Save" });
    save.focus();
    act(() => {
      toast("Draft saved");
    });
    const region = document.querySelector("[data-slot=toaster]")!;
    expect(region).toHaveAttribute("aria-label", "Notifications");
    expect(region).toHaveAttribute("aria-keyshortcuts", "Alt+T");

    await user.keyboard("{Alt>}t{/Alt}");
    expect(region.querySelector("ol")).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(save).toHaveFocus();
  });

  it("writes no style element and no style attribute while empty", () => {
    const before = document.querySelectorAll("style").length;
    const { container } = render(<Toaster />);
    expect(document.querySelectorAll("style")).toHaveLength(before);
    expect(container.querySelector("[style]")).toBeNull();
  });
});
