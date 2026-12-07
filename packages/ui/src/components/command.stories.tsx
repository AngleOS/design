import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Search, Settings, Terminal } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button.js";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "./command.js";

const meta = {
  title: "Components/Command",
  component: Command,
} satisfies Meta<typeof Command>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Inline: Story = {
  render: () => (
    <Command label="Search commands" className="w-80 border shadow-sm">
      <CommandInput placeholder="Type a command…" />
      <CommandList>
        <CommandEmpty>No matching commands.</CommandEmpty>
        <CommandGroup heading="Suggestions">
          <CommandItem>
            <FileText aria-hidden />
            New document
            <CommandShortcut>⌘N</CommandShortcut>
          </CommandItem>
          <CommandItem>
            <Search aria-hidden />
            Search workspace
            <CommandShortcut>⌘K</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Tools">
          <CommandItem>
            <Terminal aria-hidden />
            Open console
          </CommandItem>
          <CommandItem>
            <Settings aria-hidden />
            Settings
            <CommandShortcut>⌘,</CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  ),
  play: async ({ canvas }) => {
    const input = canvas.getByRole("combobox", { name: "Search commands" });
    await userEvent.type(input, "console");
    await expect(canvas.getByRole("option", { name: "Open console" })).toBeVisible();
    await expect(canvas.queryByRole("option", { name: /New document/ })).not.toBeInTheDocument();
  },
};

function PaletteDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open command palette
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command label="Search commands">
          <CommandInput placeholder="Type a command…" />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup heading="Actions">
              <CommandItem onSelect={() => setOpen(false)}>
                <FileText aria-hidden />
                New document
                <CommandShortcut>⌘N</CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => setOpen(false)}>
                <Settings aria-hidden />
                Settings
                <CommandShortcut>⌘,</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

export const Palette: Story = {
  render: () => <PaletteDemo />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open command palette" }));
    const body = within(document.body);
    await waitFor(() =>
      expect(body.getByRole("dialog", { name: "Command Palette" })).toBeVisible(),
    );
    await expect(body.getByRole("option", { name: /New document/ })).toBeVisible();
  },
};
