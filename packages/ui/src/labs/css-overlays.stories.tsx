import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useId, useRef } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { clearLabToasts, LabToaster, labToast } from "../../.storybook/labs/css-toaster.js";
import { CssTooltip } from "../../.storybook/labs/css-tooltip.js";
import { LabTooltip } from "../../.storybook/labs/lab-tooltip.js";
import { Button } from "../components/button.js";
import { Toaster, toast } from "../components/sonner.js";
import { TooltipProvider } from "../components/tooltip.js";
import { CssOverlaysFindings } from "../../.storybook/labs/findings.js";

// design#147's spike: a tooltip and a toast layer on the Popover API and CSS anchor positioning, next to the Radix
// Tooltip and sonner they would replace. The prototypes live in .storybook/labs and ship in no package.
const meta = {
  title: "Labs/CSS-first overlays",
  component: CssOverlaysFindings,
  tags: ["!stable", "experimental"],
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof CssOverlaysFindings>;
export default meta;
type Story = StoryObj<typeof meta>;

// The page's own specimens work: the CSS tooltip opens on hover and the CSS toast's Undo closes it.
export const Findings: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "CSS-first overlays" })).toBeVisible();
    await userEvent.hover(canvas.getByRole("button", { name: "CSS tooltip" }));
    await waitFor(() => expect(openTip("Saved 2 minutes ago")).toBeTruthy());
    await userEvent.unhover(canvas.getByRole("button", { name: "CSS tooltip" }));

    await userEvent.click(canvas.getByRole("button", { name: "CSS toast" }));
    const region = document.querySelector<HTMLElement>(".lab-toaster")!;
    await expect(await within(region).findByRole("status")).toHaveTextContent("Moved 3 files to Archive");
    await userEvent.click(within(region).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(region.matches(":popover-open")).toBe(false));
  },
};

const rect = (el: Element) => el.getBoundingClientRect();
const openTip = (name: string) =>
  [...document.querySelectorAll<HTMLElement>(".lab-tooltip")].find(
    (el) => el.textContent === name && el.matches(":popover-open"),
  );

// The CSS tooltip opens on hover and on keyboard focus, describes its trigger, closes on Escape and on leaving, and
// sits above its trigger with the 8px gap.
export const Tooltip: Story = {
  render: () => (
    <div className="flex gap-6 p-24">
      <LabTooltip content="Save changes" mode="css">
        <Button variant="outline">CSS tooltip</Button>
      </LabTooltip>
      <LabTooltip content="Save changes (Radix)" mode="radix">
        <Button variant="outline">Radix tooltip</Button>
      </LabTooltip>
    </div>
  ),
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole("button", { name: "CSS tooltip" });
    await expect(trigger).toHaveAccessibleDescription("Save changes");

    await userEvent.hover(trigger);
    const tip = await waitFor(() => {
      const el = openTip("Save changes");
      if (!el) throw new Error("tooltip not open");
      return el;
    });
    await expect(tip).toHaveAttribute("role", "tooltip");
    await waitFor(() => expect(Math.round(rect(trigger).top - rect(tip).bottom)).toBe(8));
    await expect(
      Math.abs(rect(tip).left + rect(tip).width / 2 - (rect(trigger).left + rect(trigger).width / 2)),
    ).toBeLessThan(1);

    await userEvent.unhover(trigger);
    await waitFor(() => expect(tip.matches(":popover-open")).toBe(false));

    // Keyboard: Tab onto it opens it and Tab away closes it. Escape closes a hint popover natively, but only on a
    // trusted key press, which userEvent's isn't: .storybook/labs/probe-engines.mjs presses it in each engine.
    await expect(tip.popover).toBe("hint");
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await waitFor(() => expect(tip.matches(":popover-open")).toBe(true));
    await userEvent.tab();
    await waitFor(() => expect(tip.matches(":popover-open")).toBe(false));
  },
};

// Where the browser has to move it: at the top of the window it flips below, at the left edge a long tooltip stays on
// screen, in a box with overflow: hidden it isn't clipped, and in a scrolling box it follows its trigger.
export const TooltipEdges: Story = {
  render: () => (
    <div className="relative h-[900px]">
      <div className="absolute top-0 left-0">
        <CssTooltip content="Flipped below: no room above the window's top edge">
          <Button size="sm" variant="outline">
            Top edge
          </Button>
        </CssTooltip>
      </div>
      <div className="absolute top-40 left-0">
        <CssTooltip content="A long tooltip that would run off the left edge if it were centred on its trigger">
          <Button size="sm" variant="outline">
            Left edge
          </Button>
        </CssTooltip>
      </div>
      <div className="absolute top-40 left-80 size-24 overflow-hidden rounded-md border border-border p-2">
        <CssTooltip content="Not clipped by overflow: hidden">
          <Button size="sm" variant="outline">
            Clipped box
          </Button>
        </CssTooltip>
      </div>
      <div
        data-testid="scroller"
        tabIndex={0}
        aria-label="Scrolling box"
        className="absolute top-80 left-80 h-40 w-64 overflow-auto rounded-md border border-border p-2"
      >
        <div className="h-[600px] pt-20">
          <CssTooltip content="Follows its trigger" side="right">
            <Button size="sm" variant="outline">
              In a scroller
            </Button>
          </CssTooltip>
        </div>
      </div>
      <div dir="rtl" className="absolute top-40 right-0">
        <CssTooltip content="Right edge, right-to-left" side="right">
          <Button size="sm" variant="outline">
            RTL
          </Button>
        </CssTooltip>
      </div>
    </div>
  ),
  play: async ({ canvas }) => {
    const hover = async (name: string, text: string) => {
      const trigger = canvas.getByRole("button", { name });
      await userEvent.hover(trigger);
      const tip = await waitFor(() => {
        const el = openTip(text);
        if (!el) throw new Error(`${text}: not open`);
        return el;
      });
      // Past the 150ms scale-in, so the box is its final size.
      await waitFor(() => expect(getComputedStyle(tip).scale).toBe("1"));
      return { trigger, tip };
    };
    const inView = (el: Element) => {
      const r = rect(el);
      return r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight;
    };

    let { trigger, tip } = await hover("Top edge", "Flipped below: no room above the window's top edge");
    await expect(rect(tip).top).toBeGreaterThanOrEqual(rect(trigger).bottom);
    await userEvent.unhover(trigger);

    ({ trigger, tip } = await hover(
      "Left edge",
      "A long tooltip that would run off the left edge if it were centred on its trigger",
    ));
    await expect(inView(tip)).toBe(true);
    await userEvent.unhover(trigger);

    ({ trigger, tip } = await hover("Clipped box", "Not clipped by overflow: hidden"));
    await expect(rect(tip).bottom).toBeLessThanOrEqual(rect(trigger).top);
    await expect(document.elementFromPoint(rect(tip).left + 4, rect(tip).top + 4)).toBe(tip);
    await userEvent.unhover(trigger);

    ({ trigger, tip } = await hover("RTL", "Right edge, right-to-left"));
    await expect(rect(tip).right).toBeLessThanOrEqual(rect(trigger).left);
    await userEvent.unhover(trigger);

    ({ trigger, tip } = await hover("In a scroller", "Follows its trigger"));
    const gap = rect(tip).top - rect(trigger).top;
    const before = rect(trigger).top;
    canvas.getByTestId("scroller").scrollTop = 40;
    await waitFor(() => expect(Math.round(before - rect(trigger).top)).toBe(40));
    await waitFor(() => expect(Math.round(rect(tip).top - rect(trigger).top)).toBe(Math.round(gap)));
  },
};

// A native popover="auto" panel (as SiteHeader's menu is) is in the top layer: Radix's tooltip, portalled to <body>
// at z-50, opens underneath it, while the CSS one, a hint popover inside the panel, opens above it.
export const TooltipInTopLayer: Story = {
  render: function Render() {
    const id = useId();
    return (
      <div className="p-8">
        <Button variant="outline" popoverTarget={id}>
          Open menu
        </Button>
        <div
          id={id}
          popover="auto"
          className="m-0 inset-auto top-20 left-8 w-72 rounded-lg border border-border bg-popover p-4 text-popover-foreground"
        >
          <div className="flex flex-col items-start gap-3">
            <LabTooltip content="Above the menu" mode="css">
              <Button size="sm" variant="outline">
                CSS in menu
              </Button>
            </LabTooltip>
            <LabTooltip content="Under the menu" mode="radix">
              <Button size="sm" variant="outline">
                Radix in menu
              </Button>
            </LabTooltip>
          </div>
        </div>
      </div>
    );
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open menu" }));
    const menu = canvas.getByRole("button", { name: "CSS in menu" }).closest("[popover]")!;
    await waitFor(() => expect(menu.matches(":popover-open")).toBe(true));

    // The CSS tooltip opens with the menu still open, and it is what's on top at its own position.
    await userEvent.hover(within(menu as HTMLElement).getByRole("button", { name: "CSS in menu" }));
    const tip = await waitFor(() => {
      const el = openTip("Above the menu");
      if (!el) throw new Error("not open");
      return el;
    });
    await expect(menu.matches(":popover-open")).toBe(true);
    await expect(document.elementFromPoint(rect(tip).left + 4, rect(tip).bottom - 4)).toBe(tip);
    await userEvent.unhover(within(menu as HTMLElement).getByRole("button", { name: "CSS in menu" }));

    const radixTrigger = within(menu as HTMLElement).getByRole("button", {
      name: "Radix in menu",
    });
    await userEvent.hover(radixTrigger);
    const radixTip = await within(document.body).findByRole("tooltip", {
      name: "Under the menu",
    });
    const content = radixTip.closest("[data-slot=tooltip-content]")!;
    const r = rect(content);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    // The point lands on the menu (or something in it), not on the tooltip.
    await expect(content.contains(hit)).toBe(false);
    await userEvent.unhover(radixTrigger);
    (menu as HTMLElement).hidePopover();
  },
};

// The toast region is a manual popover: it opens with the first toast, its action runs and closes the toast, and the
// region closes when the last toast has left.
export const Toasts: Story = {
  render: function Render() {
    useEffect(() => clearLabToasts, []);
    return (
      <div className="p-8">
        <LabToaster />
        <Toaster />
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => labToast("Saved: Q3 report.pdf")}>
            CSS toast
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              labToast("Moved 3 files to Archive", {
                action: { label: "Undo", onClick: () => {} },
              })
            }
          >
            CSS toast with Undo
          </Button>
          <Button variant="outline" onClick={() => toast("Saved: Q3 report.pdf")}>
            sonner toast
          </Button>
        </div>
      </div>
    );
  },
  play: async ({ canvas }) => {
    const region = document.querySelector<HTMLElement>(".lab-toaster")!;
    await expect(region.matches(":popover-open")).toBe(false);

    await userEvent.click(canvas.getByRole("button", { name: "CSS toast with Undo" }));
    const status = await within(region).findByRole("status");
    await expect(status).toHaveTextContent("Moved 3 files to Archive");
    await expect(region.matches(":popover-open")).toBe(true);
    await expect(region).toHaveAccessibleName("Notifications");

    await userEvent.click(within(region).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(within(region).queryByRole("status")).toBeNull());
    await waitFor(() => expect(region.matches(":popover-open")).toBe(false));
  },
};

// A toast that arrives while a native popover is open shows above it: showing the region again puts it last in the
// top layer. sonner's z-index can't reach above the top layer.
export const ToastOverTopLayer: Story = {
  render: function Render() {
    const id = useId();
    const panel = useRef<HTMLDivElement>(null);
    useEffect(() => clearLabToasts, []);
    return (
      <div className="p-8">
        <LabToaster />
        <Button variant="outline" popoverTarget={id}>
          Open panel
        </Button>
        <div
          ref={panel}
          id={id}
          popover="manual"
          className="m-0 inset-0 size-full bg-popover p-8 text-popover-foreground"
        >
          <p>A full-window panel in the top layer.</p>
          <Button variant="outline" onClick={() => labToast("Shown above the panel")}>
            CSS toast
          </Button>
          <Button variant="outline" className="ml-3" onClick={() => panel.current?.hidePopover()}>
            Close panel
          </Button>
        </div>
      </div>
    );
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open panel" }));
    const panel = document.querySelector<HTMLElement>("[popover=manual]:not(.lab-toaster)")!;
    await waitFor(() => expect(panel.matches(":popover-open")).toBe(true));
    await userEvent.click(within(panel).getByRole("button", { name: "CSS toast" }));
    const region = document.querySelector<HTMLElement>(".lab-toaster")!;
    const status = await within(region).findByRole("status");
    const toastBox = status.closest("li")!;
    await waitFor(() => expect(getComputedStyle(toastBox).opacity).toBe("1"));
    const r = rect(toastBox);
    await expect(toastBox.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))).toBe(true);
    await userEvent.click(within(panel).getByRole("button", { name: "Close panel" }));
    clearLabToasts();
  },
};
