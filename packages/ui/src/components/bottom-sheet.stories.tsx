import type { Meta, StoryObj } from "@storybook/react-vite";
import { Folder, FolderInput, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import {
  BottomSheet,
  BottomSheetBackRow,
  BottomSheetRow,
  useRowFocus,
} from "./bottom-sheet.js";
import { Button } from "./button.js";
import { Input } from "./input.js";

const meta = {
  title: "Components/BottomSheet",
  component: BottomSheet,
  args: {
    open: false,
    onOpenChange: () => {},
    title: "Item actions",
    children: null,
  },
} satisfies Meta<typeof BottomSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

function Demo() {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(false);
  const { rows, focusRow } = useRowFocus();
  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSub(false);
      }}
      trigger={<Button variant="outline">More actions</Button>}
      title={sub ? "Move to folder" : "Item actions"}
      description={sub ? "Pick a destination." : "Choose an action for this item."}
    >
      <div ref={rows} className="flex flex-col">
        {sub ? (
          <>
            <BottomSheetBackRow
              onClick={() => {
                focusRow("move");
                setSub(false);
              }}
            />
            <BottomSheetRow onClick={() => setOpen(false)}>Inbox</BottomSheetRow>
            <BottomSheetRow onClick={() => setOpen(false)}>Archive</BottomSheetRow>
          </>
        ) : (
          <>
            <BottomSheetRow>
              <Share2 aria-hidden />
              Share link
            </BottomSheetRow>
            <BottomSheetRow
              data-row="move"
              onClick={() => {
                focusRow("back");
                setSub(true);
              }}
            >
              <FolderInput aria-hidden />
              Move to…
            </BottomSheetRow>
            <BottomSheetRow className="text-destructive [&_svg]:text-destructive">
              <Trash2 aria-hidden />
              Delete
            </BottomSheetRow>
          </>
        )}
      </div>
    </BottomSheet>
  );
}

export const Default: Story = {
  render: () => <Demo />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "More actions" }));
    const body = within(document.body);
    await expect(await body.findByRole("dialog", { name: "Item actions" })).toBeVisible();
    await userEvent.click(body.getByRole("button", { name: "Move to…" }));
    await expect(body.getByRole("button", { name: "Back" })).toHaveFocus();
  },
};

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
  "November", "December"];
const folders = [2026, 2025].flatMap((year) => months.map((month) => `Reports ${month} ${year}`));

// A long list, so the sheet scrolls at either detent.
function FolderSheet({
  detents,
  bodyDrag,
  label,
}: {
  detents?: ("fit" | "medium" | "large")[];
  bodyDrag?: boolean;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <BottomSheet
      open={open}
      onOpenChange={setOpen}
      trigger={<Button variant="outline">{label}</Button>}
      title="Move to folder"
      detents={detents}
      bodyDrag={bodyDrag}
      // The search field would raise the keyboard, and the sheet with it, as it opens.
      onOpenAutoFocus={(event) => event.preventDefault()}
    >
      <div className="flex flex-col">
        <div className="px-3 pb-2">
          <Input aria-label="Search folders" placeholder="Search folders" />
        </div>
        {folders.map((folder) => (
          <BottomSheetRow key={folder} onClick={() => setOpen(false)}>
            <Folder aria-hidden />
            {folder}
          </BottomSheetRow>
        ))}
      </div>
    </BottomSheet>
  );
}

// Drags the sheet by its header with a mouse, from y to y + dy over ms. Event timestamps are pinned to the intended
// duration so a slow CI runner's timer jitter doesn't turn a quick flick into a slow drag.
async function dragHeader(sheet: HTMLElement, dy: number, ms: number) {
  const header = sheet.querySelector<HTMLElement>("[data-slot=sheet-header]")!;
  const y = header.getBoundingClientRect().top + 8;
  const init = { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, clientX: 100 };
  const start = Math.trunc(performance.now());
  const pointer = (type: string, clientY: number, elapsed: number) => {
    const event = new PointerEvent(type, { ...init, clientY });
    Object.defineProperty(event, "timeStamp", { value: start + elapsed });
    return event;
  };
  header.dispatchEvent(pointer("pointerdown", y, 0));
  const steps = 6;
  for (let step = 1; step <= steps; step++) {
    await new Promise((resolve) => setTimeout(resolve, ms / steps));
    header.dispatchEvent(pointer("pointermove", y + (dy * step) / steps, (ms * step) / steps));
  }
  header.dispatchEvent(pointer("pointerup", y + dy, ms));
}

// Waits until any open animation or settle transition has finished and useSheetDrag has restored the resting height.
async function waitForSettled(sheet: HTMLElement) {
  await waitFor(
    () => {
      expect(sheet.style.getPropertyValue("--sheet-drag")).toBe("");
      expect(sheet.getAnimations().every((animation) => animation.playState !== "running")).toBe(true);
    },
    { timeout: 3000 },
  );
}

// detents={["medium", "large"]} opens the sheet at half the screen. A drag or a flick up its header, or up its body,
// takes it to 85% of the screen; a drag down its body once the list is at the top takes it back down, and on past
// medium closes it. Focusing the search field raises it too. Without detents it rests at its content's height.
export const Detents: Story = {
  globals: { viewport: { value: "phone", isRotated: false } },
  render: () => <FolderSheet detents={["medium", "large"]} label="Move to folder" />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Move to folder" }));
    const body = within(document.body);
    const sheet = await body.findByRole("dialog", { name: "Move to folder" });
    const height = () => sheet.getBoundingClientRect().height;
    await waitForSettled(sheet);
    await expect(height()).toBeCloseTo(window.innerHeight * 0.5, 0);

    // A short, quick flick up the header projects past the midpoint: large.
    await dragHeader(sheet, -80, 60);
    await waitForSettled(sheet);
    await expect(height()).toBeCloseTo(window.innerHeight * 0.85, 0);

    // A slow drag down by a third of the way back settles back at large; a long one lands on medium.
    await dragHeader(sheet, 60, 600);
    await waitForSettled(sheet);
    await expect(height()).toBeCloseTo(window.innerHeight * 0.85, 0);
    await dragHeader(sheet, window.innerHeight * 0.3, 600);
    await waitForSettled(sheet);
    await expect(height()).toBeCloseTo(window.innerHeight * 0.5, 0);

    // A text field focused at medium raises the sheet.
    await userEvent.click(body.getByRole("textbox", { name: "Search folders" }));
    await waitForSettled(sheet);
    await expect(height()).toBeCloseTo(window.innerHeight * 0.85, 0);
    await userEvent.keyboard("{Escape}");
  },
};

// bodyDrag={false} keeps the body to scrolling: only the header drags the sheet.
export const HeaderDragOnly: Story = {
  globals: { viewport: { value: "phone", isRotated: false } },
  render: () => <FolderSheet bodyDrag={false} label="Move to folder" />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Move to folder" }));
    const sheet = await within(document.body).findByRole("dialog", { name: "Move to folder" });
    await waitForSettled(sheet);
    await expect(sheet.getBoundingClientRect().height).toBeCloseTo(window.innerHeight * 0.85, 0);
    await userEvent.keyboard("{Escape}");
  },
};

// With the keyboard up (design#131), the sheet rests on it at every detent and while it is dragged: its bottom stays at
// the keyboard's top and its detents are shares of the height left above the keyboard.
export const OnTheKeyboard: Story = {
  globals: { viewport: { value: "phone", isRotated: false } },
  render: () => <FolderSheet detents={["medium", "large"]} label="Move to folder" />,
  play: async ({ canvas }) => {
    const root = document.documentElement.style;
    const keyboard = 300;
    const visible = window.innerHeight - keyboard;
    root.setProperty("--keyboard-inset", `${keyboard}px`);
    root.setProperty("--visible-height", `${visible}px`);
    try {
      await userEvent.click(canvas.getByRole("button", { name: "Move to folder" }));
      const sheet = await within(document.body).findByRole("dialog", { name: "Move to folder" });
      const rect = () => sheet.getBoundingClientRect();
      await waitForSettled(sheet);
      await expect(rect().bottom).toBeCloseTo(visible, 0);
      await expect(rect().height).toBeCloseTo(visible * 0.5, 0);
      await dragHeader(sheet, -80, 60);
      await waitForSettled(sheet);
      await expect(rect().bottom).toBeCloseTo(visible, 0);
      await expect(rect().height).toBeCloseTo(visible * 0.85, 0);
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(sheet.isConnected).toBe(false));
    } finally {
      root.removeProperty("--keyboard-inset");
      root.removeProperty("--visible-height");
    }
  },
};
