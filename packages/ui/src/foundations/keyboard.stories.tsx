import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Settings, Terminal } from "lucide-react";
import { type ReactNode, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { BottomSheet } from "../components/bottom-sheet.js";
import { Button } from "../components/button.js";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../components/command.js";
import { Composer as MessageComposer, ComposerActions, ComposerInput, ComposerSubmit } from "../components/composer.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../components/dialog.js";
import { Input } from "../components/input.js";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "../components/input-group.js";
import { Label } from "../components/label.js";
import { Popover, PopoverContent, PopoverTrigger } from "../components/popover.js";
import { ResponsiveDialog } from "../components/responsive-dialog.js";
import { SearchInput } from "../components/search-input.js";
import { Textarea } from "../components/textarea.js";
import { KeyboardReadout, useKeyboardViewport } from "./keyboard-readout.js";

// Pages for checking the keyboard engine on a phone (iOS Safari, an installed web app, Android Chrome): open one, tap a
// field and watch the readout, which shows the visual viewport, what the engine publishes and the page's layout shift.
// tests/mobile.e2e.mjs plays the same pages on an emulated iPhone and Pixel.

function KeyboardPage({ check, children }: { check: string; children: ReactNode }) {
  useKeyboardViewport();
  return (
    <>
      {/* Pinned where Safari has panned the page, above any dialog, so it stays readable while you type. */}
      <KeyboardReadout className="pointer-events-none fixed inset-x-0 top-0 z-60 translate-y-(--visible-top,0px)" />
      <main className="mx-auto flex max-w-md flex-col gap-6 px-4 pt-36 pb-8">
        <p className="text-sm text-muted-foreground">{check}</p>
        {children}
      </main>
    </>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

const meta = {
  title: "Foundations/Keyboard",
  component: KeyboardPage,
  parameters: { layout: "fullscreen" },
  args: { check: "", children: null },
} satisfies Meta<typeof KeyboardPage>;
export default meta;
type Story = StoryObj<typeof meta>;

function SearchField() {
  const [query, setQuery] = useState("");
  return <SearchInput label="Search orders" value={query} onValueChange={setQuery} />;
}

export const Fields: Story = {
  render: () => (
    <KeyboardPage check="Tap each field. The keyboard opens without the page jumping, the field stays above the keyboard, and the layout shift stays at 0. The last field is at the page's foot: it rises into view once, after the keyboard has opened.">
      <Field id="kb-name" label="Name">
        <Input id="kb-name" autoComplete="name" />
      </Field>
      <Field id="kb-email" label="Email">
        <InputGroup>
          <InputGroupInput id="kb-email" type="email" inputMode="email" autoComplete="email" />
          <InputGroupAddon align="inline-end">
            <InputGroupText>@example.com</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
      </Field>
      <SearchField />
      <Field id="kb-notes" label="Notes">
        <Textarea id="kb-notes" rows={4} />
      </Field>
      <div className="h-[60vh] rounded-lg border border-dashed" aria-hidden />
      <Field id="kb-delivery" label="Delivery note">
        <Input id="kb-delivery" enterKeyHint="done" />
      </Field>
    </KeyboardPage>
  ),
  play: async ({ canvas }) => {
    await expect(document.querySelector<HTMLMetaElement>('meta[name="viewport"]')?.content).toContain(
      "interactive-widget=resizes-content",
    );
    const note = canvas.getByLabelText("Delivery note");
    await userEvent.type(note, "Leave by the door");
    await expect(note).toHaveValue("Leave by the door");
    await expect(canvas.getByRole("region", { name: "Keyboard readout" })).toHaveTextContent(/Keyboardclosed/);
  },
};

function CommandItems({ onSelect }: { onSelect: () => void }) {
  return (
    <CommandList>
      <CommandEmpty>No matching commands.</CommandEmpty>
      <CommandGroup heading="Actions">
        <CommandItem onSelect={onSelect}>
          <FileText aria-hidden />
          New document
        </CommandItem>
        <CommandItem onSelect={onSelect}>
          <Terminal aria-hidden />
          Open console
        </CommandItem>
        <CommandItem onSelect={onSelect}>
          <Settings aria-hidden />
          Settings
        </CommandItem>
      </CommandGroup>
    </CommandList>
  );
}

function CommandBoxes() {
  const [palette, setPalette] = useState(false);
  const [popover, setPopover] = useState(false);
  const [sheet, setSheet] = useState(false);
  return (
    <KeyboardPage check="Open each and type. The palette stays centred in what the keyboard leaves, the menu stays by its button, and the sheet's search and results sit above the keyboard.">
      <Button variant="outline" onClick={() => setPalette(true)}>
        Open the command palette
      </Button>
      <CommandDialog open={palette} onOpenChange={setPalette}>
        <Command label="Search commands">
          <CommandInput placeholder="Type a command…" />
          <CommandItems onSelect={() => setPalette(false)} />
        </Command>
      </CommandDialog>
      <Popover open={popover} onOpenChange={setPopover}>
        <PopoverTrigger asChild>
          <Button variant="outline">Open a command menu</Button>
        </PopoverTrigger>
        <PopoverContent className="p-0">
          <Command label="Search the menu">
            <CommandInput placeholder="Type a command…" />
            <CommandItems onSelect={() => setPopover(false)} />
          </Command>
        </PopoverContent>
      </Popover>
      <BottomSheet
        open={sheet}
        onOpenChange={setSheet}
        trigger={<Button variant="outline">Open commands in a sheet</Button>}
        title="Commands"
      >
        <Command label="Search the sheet">
          <CommandInput placeholder="Type a command…" />
          <CommandItems onSelect={() => setSheet(false)} />
        </Command>
      </BottomSheet>
    </KeyboardPage>
  );
}

export const CommandBox: Story = {
  render: () => <CommandBoxes />,
  play: async ({ canvas }) => {
    const body = within(document.body);
    await userEvent.click(canvas.getByRole("button", { name: "Open the command palette" }));
    await waitFor(() =>
      expect(body.getByRole("dialog", { name: "Command Palette" })).toBeVisible(),
    );
    await userEvent.type(body.getByRole("combobox", { name: "Search commands" }), "console");
    await expect(body.getByRole("option", { name: "Open console" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(canvas.getByRole("button", { name: "Open commands in a sheet" }));
    await userEvent.type(await body.findByRole("combobox", { name: "Search the sheet" }), "settings");
    await expect(body.getByRole("option", { name: "Settings" })).toBeVisible();
  },
};

function Dialogs() {
  const [sheet, setSheet] = useState(false);
  return (
    <KeyboardPage check="Open each and tap its field. The dialog stays centred in what the keyboard leaves, and a sheet rises with the keyboard on the same curve, its button in reach above it. Close it: nothing is left scrolled.">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline">Edit address</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit address</DialogTitle>
            <DialogDescription>Orders already sent keep the old address.</DialogDescription>
          </DialogHeader>
          <Field id="kb-street" label="Street">
            <Input id="kb-street" autoComplete="street-address" />
          </Field>
          <Field id="kb-postcode" label="Postcode">
            <Input id="kb-postcode" autoComplete="postal-code" autoCapitalize="characters" />
          </Field>
          <DialogFooter showCloseButton>
            <Button type="button">Save address</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ResponsiveDialog
        trigger={<Button variant="outline">Rename project</Button>}
        title="Rename project"
        footer={<Button type="button">Save name</Button>}
        className="sm:max-w-md"
      >
        <Field id="kb-project" label="Project name">
          <Input id="kb-project" defaultValue="Spring catalogue" />
        </Field>
      </ResponsiveDialog>
      <BottomSheet
        open={sheet}
        onOpenChange={setSheet}
        trigger={<Button variant="outline">Add a comment</Button>}
        title="Add a comment"
      >
        <div className="flex flex-col gap-3 px-2">
          <Field id="kb-comment" label="Comment">
            <Textarea id="kb-comment" rows={3} />
          </Field>
          <Button type="button" onClick={() => setSheet(false)}>
            Post comment
          </Button>
        </div>
      </BottomSheet>
    </KeyboardPage>
  );
}

export const DialogsAndSheets: Story = {
  name: "Dialogs and sheets",
  render: () => <Dialogs />,
  play: async ({ canvas }) => {
    const body = within(document.body);
    await userEvent.click(canvas.getByRole("button", { name: "Edit address" }));
    const street = await body.findByLabelText("Street");
    await userEvent.type(street, "12 Harbour Road");
    await expect(street).toHaveValue("12 Harbour Road");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(canvas.getByRole("button", { name: "Add a comment" }));
    const comment = await body.findByLabelText("Comment");
    await userEvent.type(comment, "Looks good");
    await expect(comment).toHaveValue("Looks good");
  },
};

function PageComposers() {
  const [replies, setReplies] = useState<string[]>([]);
  const [comments, setComments] = useState<string[]>([]);
  return (
    <KeyboardPage check="Type several lines in either composer. Both grow up to 40% of the visible height without hiding the caret or jumping the page; the second sits at the page's foot and rises above the keyboard. For a chat pinned on the keyboard, open Components/KeyboardFrame.">
      <section className="grid gap-3">
        <h2 className="text-sm font-medium">Inline reply</h2>
        {replies.length > 0 && (
          <ul className="grid gap-2 text-sm">
            {replies.map((reply, i) => (
              <li key={i} className="rounded-lg bg-muted px-3 py-2">
                {reply}
              </li>
            ))}
          </ul>
        )}
        <MessageComposer layout="inline" onSubmit={(text) => setReplies((items) => [...items, text])}>
          <ComposerInput aria-label="Reply" placeholder="Write a reply" />
          <ComposerActions side="end">
            <ComposerSubmit label="Reply" />
          </ComposerActions>
        </MessageComposer>
      </section>
      <div className="h-[60vh] rounded-lg border border-dashed" aria-hidden />
      <section className="grid gap-3">
        <h2 className="text-sm font-medium">Comment at page foot</h2>
        {comments.length > 0 && (
          <ul className="grid gap-2 text-sm">
            {comments.map((comment, i) => (
              <li key={i} className="rounded-lg bg-muted px-3 py-2">
                {comment}
              </li>
            ))}
          </ul>
        )}
        <MessageComposer
          layout="stacked"
          submitOn="mod-enter"
          onSubmit={(text) => setComments((items) => [...items, text])}
        >
          <ComposerInput aria-label="Comment" placeholder="Leave a comment" />
          <ComposerActions side="end">
            <ComposerSubmit label="Post comment">Post comment</ComposerSubmit>
          </ComposerActions>
        </MessageComposer>
      </section>
    </KeyboardPage>
  );
}

export const Composer: Story = {
  render: () => <PageComposers />,
  play: async ({ canvas }) => {
    const comment = canvas.getByRole("textbox", { name: "Comment" });
    await userEvent.type(comment, "Line one{Enter}Line two");
    await expect(comment).toHaveValue("Line one\nLine two");
    await expect(comment).toHaveAttribute("enterkeyhint", "enter");
    await expect(canvas.getByRole("region", { name: "Keyboard readout" })).toHaveTextContent(/Keyboardclosed/);
  },
};
