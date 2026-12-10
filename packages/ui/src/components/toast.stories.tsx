import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useId, useRef, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button.js";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./dialog.js";
import { Toaster, toast } from "./toast.js";

const meta = {
  title: "Components/Toaster",
  component: Toaster,
  tags: ["!stable", "experimental"],
  decorators: [
    (Story) => {
      // The toasts live outside React: a story leaves none behind for the next.
      useEffect(() => () => void toast.dismiss(), []);
      return <Story />;
    },
  ],
} satisfies Meta<typeof Toaster>;
export default meta;
type Story = StoryObj<typeof meta>;

const region = () => document.querySelector<HTMLElement>("[data-slot=toaster]")!;
const toasts = () =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=toast]")].filter((li) => !li.hasAttribute("data-leaving"));
const toastWith = (text: string) => toasts().find((li) => li.textContent?.includes(text));
const shown = (text: string) =>
  waitFor(() => {
    const li = toastWith(text);
    if (!li) throw new Error(`no toast "${text}"`);
    expect(getComputedStyle(li).opacity).toBe("1");
    return li;
  });
const rect = (el: Element) => el.getBoundingClientRect();
const translateY = (el: Element) => Number(getComputedStyle(el).translate.split(" ")[1]?.replace("px", "") ?? 0);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Every type, open one above another so each can be read (and its contrast checked under every theme): an icon for
// each but the default, the error's border in the destructive colour, and a spinner while loading.
export const Types: Story = {
  render: function Render() {
    useEffect(() => {
      toast("Draft saved");
      toast.success("Invite sent to sam@example.com");
      toast.error("Couldn't save the report", { description: "Check your connection and try again." });
      toast.info("Sharing is on for this project");
      toast.warning("Your plan renews in 3 days");
      toast.loading("Uploading Q3 report.pdf");
    }, []);
    return <Toaster expand visibleToasts={6} duration={Infinity} />;
  },
  play: async () => {
    const error = await shown("Couldn't save the report");
    await expect(error).toHaveAttribute("data-type", "error");
    await expect(error).toHaveClass("border-destructive/50");
    await expect(within(error).getByText("Check your connection and try again.")).toBeVisible();
    for (const [text, type] of [
      ["Draft saved", "default"],
      ["Invite sent", "success"],
      ["Sharing is on", "info"],
      ["Your plan renews", "warning"],
      ["Uploading", "loading"],
    ] as const) {
      const li = await shown(text);
      await expect(li).toHaveAttribute("data-type", type);
      await expect(li.querySelectorAll("svg")).toHaveLength(type === "default" ? 0 : 1);
    }
    await expect(toastWith("Uploading")!.querySelector("svg")).toHaveClass("animate-spin");
    // Open, none overlaps the next.
    const boxes = toasts().map(rect).sort((a, b) => a.top - b.top);
    for (let i = 1; i < boxes.length; i++) await expect(boxes[i]!.top).toBeGreaterThanOrEqual(boxes[i - 1]!.bottom);
  },
};

// An action runs and closes its toast, and the region closes with the last one. Each toast is said once in a status.
export const Action: Story = {
  render: function Render() {
    const [archived, setArchived] = useState(3);
    return (
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          onClick={() => {
            setArchived(0);
            toast("3 chats archived", { action: { label: "Undo", onClick: () => setArchived(3) } });
          }}
        >
          Archive 3 chats
        </Button>
        <p>{archived} chats</p>
        <Toaster duration={60_000} />
      </div>
    );
  },
  play: async ({ canvas }) => {
    await expect(region().matches(":popover-open")).toBe(false);
    await userEvent.click(canvas.getByRole("button", { name: "Archive 3 chats" }));
    const shownToast = await shown("3 chats archived");
    await expect(region().matches(":popover-open")).toBe(true);
    await expect(region()).toHaveAccessibleName("Notifications");
    await expect(region()).toHaveAttribute("aria-keyshortcuts", "Alt+T");
    // Said once, in the status beside the focused button.
    await waitFor(() =>
      expect(within(document.body).getAllByRole("status").filter((s) => s.textContent === "3 chats archived")).toHaveLength(1),
    );
    await expect(canvas.getByText("0 chats")).toBeVisible();

    const undo = within(shownToast).getByRole("button", { name: "Undo" });
    await expect(rect(undo).height).toBeGreaterThanOrEqual(32);
    await userEvent.click(undo);
    await expect(canvas.getByText("3 chats")).toBeVisible();
    await waitFor(() => expect(toastWith("3 chats archived")).toBeUndefined());
    await waitFor(() => expect(region().matches(":popover-open")).toBe(false));
  },
};

// Swiped sideways, or down toward the bottom edge it sits at, a toast leaves; a short, slow drag springs back, and a
// drag up, away from the edge, gives a little and springs back too.
export const SwipeToDismiss: Story = {
  render: () => (
    <div className="flex gap-3">
      <Button variant="outline" onClick={() => toast("Link copied")}>
        Copy link
      </Button>
      <Toaster duration={60_000} />
    </div>
  ),
  play: async ({ canvas }) => {
    // One user-event instance for the whole drag: separate calls on the default one forget the pressed button.
    const user = userEvent.setup();
    const drag = async (li: HTMLElement, dx: number, dy: number, slow = false) => {
      const r = rect(li);
      const x = r.left + 40;
      const y = r.top + r.height / 2;
      await user.pointer({ keys: "[MouseLeft>]", target: li, coords: { clientX: x, clientY: y } });
      await user.pointer({ target: li, coords: { clientX: x + dx / 2, clientY: y + dy / 2 } });
      await user.pointer({ target: li, coords: { clientX: x + dx, clientY: y + dy } });
      if (slow) await pause(400);
      await user.pointer({ keys: "[/MouseLeft]", target: li, coords: { clientX: x + dx, clientY: y + dy } });
    };
    const copy = canvas.getByRole("button", { name: "Copy link" });

    await userEvent.click(copy);
    let li = await shown("Link copied");
    await drag(li, 30, 0, true);
    await expect(li).not.toHaveAttribute("data-leaving");
    await waitFor(() => expect(getComputedStyle(li).translate).toBe("0px"));

    await drag(li, 0, -80);
    await expect(li).not.toHaveAttribute("data-leaving");
    await waitFor(() => expect(getComputedStyle(li).translate).toBe("0px"));

    await drag(li, 120, 0);
    await expect(li).toHaveAttribute("data-leaving", "swipe");
    await waitFor(() => expect(li.isConnected).toBe(false));

    await userEvent.click(copy);
    li = await shown("Link copied");
    await drag(li, 0, 80);
    await expect(li).toHaveAttribute("data-leaving", "swipe");
    await waitFor(() => expect(region().matches(":popover-open")).toBe(false));
  },
};

// Closed, the newest is in front and two more peek out behind it, smaller; a fourth waits out of sight. The pointer
// over them opens the deck into a column, and leaving closes it again.
export const StackedDeck: Story = {
  render: function Render() {
    useEffect(() => {
      toast("Moved Q1 report.pdf to Archive");
      toast("Moved Q2 report.pdf to Archive");
      toast("Moved Q3 report.pdf to Archive");
      toast("Moved Q4 report.pdf to Archive");
    }, []);
    return <Toaster duration={60_000} />;
  },
  play: async () => {
    const front = await shown("Q4");
    const [second, third, fourth] = [toastWith("Q3")!, toastWith("Q2")!, toastWith("Q1")!];
    await expect(front).toHaveAttribute("data-front");
    // The front one is on top: its text shows, and it takes the pointer.
    const middle = (el: Element) => [rect(el).left + rect(el).width / 2, rect(el).top + rect(el).height / 2] as const;
    await expect(front.contains(document.elementFromPoint(...middle(front)))).toBe(true);
    await waitFor(() => expect(translateY(second)).toBe(-14));
    await expect(translateY(third)).toBe(-28);
    await expect(getComputedStyle(second).scale).toBe("0.95");
    // Behind the front, each is the front one's height with its text hidden.
    await expect(rect(second).height).toBeCloseTo(rect(front).height * 0.95, 0);
    await expect(getComputedStyle(second.firstElementChild!).opacity).toBe("0");
    await expect(fourth).toHaveAttribute("data-beyond");
    await expect(fourth.inert).toBe(true);
    await waitFor(() => expect(getComputedStyle(fourth).opacity).toBe("0"));

    await userEvent.hover(front);
    await expect(region()).toHaveAttribute("data-expanded");
    await waitFor(() => expect(getComputedStyle(second).scale).toBe("1"));
    await waitFor(() => expect(Math.round(rect(front).top - rect(second).bottom)).toBe(8));
    await expect(Math.round(rect(second).top - rect(third).bottom)).toBe(8);
    await expect(getComputedStyle(second.firstElementChild!).opacity).toBe("1");
    await expect(rect(region()).height).toBeGreaterThanOrEqual(rect(front).bottom - rect(third).top - 1);

    await userEvent.unhover(front);
    await expect(region()).not.toHaveAttribute("data-expanded");
    await waitFor(() => expect(translateY(second)).toBe(-14));
  },
};

// A loading toast becomes the success or the error message in place when the promise settles.
export const PromiseToasts: Story = {
  render: () => {
    const upload = (fails: boolean) =>
      toast.promise(
        new Promise<string>((resolve, reject) =>
          setTimeout(() => (fails ? reject(new Error("offline")) : resolve("Q3 report.pdf")), 600),
        ),
        {
          loading: "Uploading Q3 report.pdf",
          success: (name) => `Uploaded ${name}`,
          error: "Couldn't upload Q3 report.pdf",
        },
      );
    return (
      <div className="flex gap-3">
        <Button variant="outline" onClick={() => upload(false)}>
          Upload
        </Button>
        <Button variant="outline" onClick={() => upload(true)}>
          Upload offline
        </Button>
        <Toaster duration={60_000} />
      </div>
    );
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Upload" }));
    const li = await shown("Uploading Q3 report.pdf");
    await expect(li).toHaveAttribute("data-type", "loading");
    await waitFor(() => expect(li).toHaveTextContent("Uploaded Q3 report.pdf"));
    await expect(li).toHaveAttribute("data-type", "success");
    await expect(li.isConnected).toBe(true);

    await userEvent.click(canvas.getByRole("button", { name: "Upload offline" }));
    const failed = await waitFor(() => {
      const each = toastWith("Uploading Q3 report.pdf");
      if (!each) throw new Error("not loading");
      return each;
    });
    await waitFor(() => expect(failed).toHaveAttribute("data-type", "error"), { timeout: 2000 });
    await expect(failed).toHaveTextContent("Couldn't upload Q3 report.pdf");
  },
};

// Alt+T moves focus to the toasts, Tab reaches a toast's button, and Escape returns focus to where it was.
export const Hotkey: Story = {
  render: () => (
    <div className="flex gap-3">
      <Button
        variant="outline"
        onClick={() =>
          toast("A new version is ready", {
            duration: Infinity,
            action: { label: "Reload", onClick: () => {} },
          })
        }
      >
        Check for updates
      </Button>
      <Toaster />
    </div>
  ),
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole("button", { name: "Check for updates" });
    await userEvent.click(trigger);
    const li = await shown("A new version");
    await expect(trigger).toHaveFocus();

    await userEvent.keyboard("{Alt>}t{/Alt}");
    await expect(region().querySelector("ol")).toHaveFocus();
    await expect(region()).toHaveAttribute("data-expanded");
    await userEvent.tab();
    await expect(within(li).getByRole("button", { name: "Reload" })).toHaveFocus();
    // It stays until dismissed, so it has a close button.
    await userEvent.tab();
    await expect(within(li).getByRole("button", { name: "Close" })).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    await expect(trigger).toHaveFocus();
    await expect(region()).not.toHaveAttribute("data-expanded");

    await userEvent.keyboard("{Alt>}t{/Alt}");
    await userEvent.tab();
    await userEvent.tab();
    // Closing the last toast returns focus too.
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(trigger).toHaveFocus());
    await waitFor(() => expect(region().matches(":popover-open")).toBe(false));
  },
};

// A toast that arrives while a native popover or a dialog is open shows above it: showing the region again puts it
// last in the top layer, above any z-index.
export const OverTopLayer: Story = {
  render: function Render() {
    const id = useId();
    const panel = useRef<HTMLDivElement>(null);
    return (
      <div className="flex gap-3">
        <Toaster duration={60_000} />
        <Button variant="outline" popoverTarget={id}>
          Open panel
        </Button>
        <div ref={panel} id={id} popover="manual" className="m-0 inset-0 size-full bg-popover p-8 text-popover-foreground">
          <p>A full-window panel in the top layer.</p>
          <Button variant="outline" onClick={() => toast("Shown above the panel")}>
            Save draft
          </Button>
          <Button variant="outline" className="ml-3" onClick={() => panel.current?.hidePopover()}>
            Close panel
          </Button>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">Open dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rename project</DialogTitle>
              <DialogDescription>The toast shows above this dialog and its overlay.</DialogDescription>
            </DialogHeader>
            <Button onClick={() => toast("Shown above the dialog")}>Save name</Button>
          </DialogContent>
        </Dialog>
      </div>
    );
  },
  play: async ({ canvas }) => {
    const onTop = (li: HTMLElement) => {
      const r = rect(li);
      return li.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    };
    await userEvent.click(canvas.getByRole("button", { name: "Open panel" }));
    const panel = document.querySelector<HTMLElement>("[popover=manual]:not([data-slot=toaster])")!;
    await waitFor(() => expect(panel.matches(":popover-open")).toBe(true));
    await userEvent.click(within(panel).getByRole("button", { name: "Save draft" }));
    await expect(onTop(await shown("Shown above the panel"))).toBe(true);
    await userEvent.click(within(panel).getByRole("button", { name: "Close panel" }));
    toast.dismiss();

    await userEvent.click(canvas.getByRole("button", { name: "Open dialog" }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save name" }));
    await expect(onTop(await shown("Shown above the dialog"))).toBe(true);
    await userEvent.keyboard("{Escape}");
  },
};

// On a phone, at the top below a 4rem top bar, the width of the screen less 1rem a side; the deck peeks downward.
export const OnAPhone: Story = {
  globals: { viewport: { value: "phone" } },
  render: function Render() {
    useEffect(() => {
      toast("Moved 3 files to Archive");
      toast.success("Invite sent to sam@example.com");
    }, []);
    return <Toaster duration={60_000} />;
  },
  play: async () => {
    const front = await shown("Invite sent");
    const behind = toastWith("Moved 3 files")!;
    await waitFor(() => expect(Math.round(rect(front).top)).toBe(64));
    await expect(Math.round(rect(front).left)).toBe(16);
    await expect(Math.round(window.innerWidth - rect(front).right)).toBe(16);
    await waitFor(() => expect(translateY(behind)).toBe(14));
  },
};
