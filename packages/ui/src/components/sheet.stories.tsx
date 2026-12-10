import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { overlayIds } from "../lib/page-history.js";
import { Button } from "./button.js";
import { Input } from "./input.js";
import { Label } from "./label.js";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet.js";

const meta = {
  title: "Components/Sheet",
  component: Sheet,
} satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Right: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Open sheet</Button>
      </SheetTrigger>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Workspace details</SheetTitle>
          <SheetDescription>Inspect or update workspace metadata.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-2 px-4">
          <Label htmlFor="sheet-name">Workspace name</Label>
          <Input id="sheet-name" defaultValue="Core platform" />
        </div>
        <SheetFooter>
          <SheetClose asChild>
            <Button>Done</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open sheet" }));
    const body = within(document.body);
    const sheet = await body.findByRole("dialog", { name: "Workspace details" });
    await expect(sheet).toHaveAttribute("data-side", "right");
  },
};

export const Bottom: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Open bottom sheet</Button>
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Quick filters</SheetTitle>
          <SheetDescription>Narrow down visible runs.</SheetDescription>
        </SheetHeader>
        <SheetFooter>
          <SheetClose asChild>
            <Button>Apply</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
};

// Back (the phone's gesture, iOS Safari's swipe, the browser's button) closes an open Sheet, Dialog or AlertDialog,
// the top one first, rather than leaving the page: each takes a history entry while it is open. closeOnBack={false}
// turns it off for one overlay, which then takes no entry, and back leaves the page as it would without it.
export const CloseOnBack: Story = {
  render: () => (
    <div className="flex gap-2">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline">Open sheet</Button>
        </SheetTrigger>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>Back closes this sheet.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
      <Sheet closeOnBack={false}>
        <SheetTrigger asChild>
          <Button variant="outline">Open sheet that back leaves open</Button>
        </SheetTrigger>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Player</SheetTitle>
            <SheetDescription>Back leaves the page with this sheet open.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    </div>
  ),
  play: async ({ canvas }) => {
    const body = within(document.body);
    const entries = () => overlayIds(window.history.state);

    await userEvent.click(canvas.getByRole("button", { name: "Open sheet" }));
    await body.findByRole("dialog", { name: "Filters" });
    await waitFor(() => expect(entries()).toHaveLength(1));
    window.history.back();
    await waitFor(() => expect(body.queryByRole("dialog", { name: "Filters" })).toBeNull());
    await expect(entries()).toEqual([]);

    // Off, it takes no entry, so the play never goes back from it, which would leave the story.
    await userEvent.click(canvas.getByRole("button", { name: "Open sheet that back leaves open" }));
    await body.findByRole("dialog", { name: "Player" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(entries()).toEqual([]);
    await userEvent.keyboard("{Escape}");
  },
};
