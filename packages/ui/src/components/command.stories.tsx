import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bot, ChevronsUpDown, FileText, Moon, Search, Settings, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button.js";
import {
  Command,
  CommandBreadcrumb,
  CommandDialog,
  CommandEmpty,
  CommandError,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandPopover,
  CommandSeparator,
  CommandShortcut,
  commandFilter,
  useCommandPages,
} from "./command.js";
import {
  CommandPaletteGroups,
  CommandPaletteProvider,
  useCommandPalette,
  usePaletteCommands,
} from "./command-palette.js";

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

const agents = ["Researcher", "Writer", "Reviewer"];

// The app's palette: ⌘K opens it, each mounted page adds its commands, a command opens a page of its own in place, and
// Backspace in the empty search goes back.
function AppPalette() {
  const { open, setOpen } = useCommandPalette();
  const pages = useCommandPages();
  const [dark, setDark] = useState(false);
  usePaletteCommands("Appearance", [
    {
      id: "dark",
      label: "Dark mode",
      icon: <Moon aria-hidden />,
      keywords: ["theme"],
      checked: dark,
      run: () => setDark((on) => !on),
    },
  ]);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Search
        <CommandShortcut>⌘K</CommandShortcut>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) pages.reset();
        }}
        title="Search commands"
        description="Run a command or open a page"
      >
        <Command label="Search commands" filter={commandFilter} {...pages.commandProps}>
          <CommandBreadcrumb pages={pages.pages} onBack={pages.pop} />
          <CommandInput placeholder={pages.page ? "Search agents…" : "Type a command…"} />
          <CommandList>
            <CommandEmpty>No matching commands.</CommandEmpty>
            {pages.page === "Agents" ? (
              <CommandGroup heading="Agents">
                {agents.map((agent) => (
                  <CommandItem key={agent} onSelect={() => setOpen(false)}>
                    <Bot aria-hidden />
                    {agent}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : (
              <>
                <CommandGroup heading="Chats">
                  <CommandItem value="agents" keywords={["Chat with agent"]} onSelect={() => pages.push("Agents")}>
                    <Bot aria-hidden />
                    Chat with agent…
                  </CommandItem>
                </CommandGroup>
                <CommandPaletteGroups />
              </>
            )}
          </CommandList>
          <CommandFooter />
        </Command>
      </CommandDialog>
    </>
  );
}

export const AppPaletteWithPages: Story = {
  render: () => (
    <CommandPaletteProvider>
      <AppPalette />
    </CommandPaletteProvider>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: /Search/ })).toBeVisible();
    await userEvent.keyboard("{Control>}k{/Control}");
    const body = within(document.body);
    await waitFor(() =>
      expect(body.getByRole("dialog", { name: "Search commands" })).toBeVisible(),
    );
    const search = body.getByRole("combobox", { name: "Search commands" });
    await userEvent.type(search, "theme");
    await expect(body.getByRole("option", { name: "Dark mode" })).toBeVisible();
    await userEvent.clear(search);
    await userEvent.click(body.getByRole("option", { name: "Chat with agent…" }));
    await expect(body.getByRole("option", { name: "Researcher" })).toBeVisible();
    await userEvent.type(search, "{Backspace}");
    await expect(body.getByRole("option", { name: "Chat with agent…" })).toBeVisible();
  },
};

function BranchPicker() {
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState("main");
  return (
    <CommandPopover
      open={open}
      onOpenChange={setOpen}
      title="Switch branch"
      trigger={
        <Button variant="outline" aria-label={`Branch: ${branch}`}>
          {branch}
          <ChevronsUpDown aria-hidden />
        </Button>
      }
    >
      <Command label="Search branches">
        <CommandInput placeholder="Search branches…" />
        <CommandList>
          <CommandEmpty>No branch by that name.</CommandEmpty>
          {["main", "release/2.4", "fix/login-redirect"].map((name) => (
            <CommandItem
              key={name}
              data-checked={name === branch}
              onSelect={() => {
                setBranch(name);
                setOpen(false);
              }}
            >
              {name}
            </CommandItem>
          ))}
        </CommandList>
      </Command>
    </CommandPopover>
  );
}

// A picker: a popover from md, a bottom sheet on a phone.
export const Picker: Story = {
  render: () => <BranchPicker />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Branch: main" }));
    const body = within(document.body);
    await userEvent.type(await body.findByRole("combobox", { name: "Search branches" }), "login");
    await userEvent.click(body.getByRole("option", { name: "fix/login-redirect" }));
    await expect(canvas.getByRole("button", { name: "Branch: fix/login-redirect" })).toBeVisible();
  },
};

// Rows the server searches for: shouldFilter={false}, a spinner while they load, and an error with a retry.
function ServerSearch({ fail }: { fail: boolean }) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<string[] | "loading" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setRows("loading");
    const timer = setTimeout(
      () => setRows(fail && attempt === 0 ? "failed" : ["Q3 budget review", "Budget template"].filter((row) => row.toLowerCase().includes(search.toLowerCase()))),
      200,
    );
    return () => clearTimeout(timer);
  }, [search, fail, attempt]);
  return (
    <Command label="Search chats" shouldFilter={false} className="w-80 border">
      <CommandInput placeholder="Search chats…" value={search} onValueChange={setSearch} />
      <CommandList>
        {rows === "loading" && <CommandLoading label="Searching chats…" />}
        {rows === "failed" && (
          <CommandError onRetry={() => setAttempt((n) => n + 1)}>Chats couldn't be searched.</CommandError>
        )}
        {Array.isArray(rows) && <CommandEmpty>No chats match.</CommandEmpty>}
        {Array.isArray(rows) &&
          rows.map((row) => (
            <CommandItem key={row}>
              <Search aria-hidden />
              {row}
            </CommandItem>
          ))}
      </CommandList>
    </Command>
  );
}

export const AsyncResults: Story = {
  render: () => <ServerSearch fail />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("progressbar", { name: "Searching chats…" })).toBeVisible();
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Chats couldn't be searched.");
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }));
    await expect(await canvas.findByRole("option", { name: "Q3 budget review" })).toBeVisible();
  },
};
