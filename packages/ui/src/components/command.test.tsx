import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "./button.js";
import {
  Command,
  CommandBreadcrumb,
  CommandDialog,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPopover,
  commandFilter,
  useCommandPages,
} from "./command.js";
import {
  CommandPaletteGroups,
  CommandPaletteProvider,
  useCommandPalette,
  usePaletteCommands,
} from "./command-palette.js";

function dialog(open: boolean) {
  return (
    <CommandDialog open={open} title="Attach from your files" description="Pick a file">
      <Command>
        <CommandInput aria-label="Search files" />
      </Command>
    </CommandDialog>
  );
}

describe("CommandDialog", () => {
  it("leaves nothing of itself on the page while closed", () => {
    render(dialog(false));

    expect(screen.queryByText("Attach from your files")).not.toBeInTheDocument();
    expect(screen.queryByText("Pick a file")).not.toBeInTheDocument();
  });

  it("is named and described by its title and description", () => {
    render(dialog(true));

    const opened = screen.getByRole("dialog", { name: "Attach from your files" });
    expect(opened).toHaveAccessibleDescription("Pick a file");
    expect(opened).toContainElement(
      screen.getByRole("heading", { name: "Attach from your files" }),
    );
  });
});

describe("commandFilter", () => {
  it("matches a row by its keywords when it has them, and by its value when not", () => {
    expect(commandFilter("chat-42", "budget", ["Budget review", "Recent"])).toBeGreaterThan(0);
    expect(commandFilter("chat-42", "42", ["Budget review"])).toBe(0);
    expect(commandFilter("Settings", "sett")).toBeGreaterThan(0);
  });
});

function Pages() {
  const pages = useCommandPages();
  return (
    <Command label="Search commands" {...pages.commandProps}>
      <CommandBreadcrumb pages={pages.pages} onBack={pages.pop} />
      <CommandInput />
      <CommandList>
        {pages.page === undefined ? (
          <CommandItem onSelect={() => pages.push("Agents")}>Chat with agent…</CommandItem>
        ) : (
          <CommandItem>Researcher</CommandItem>
        )}
      </CommandList>
    </Command>
  );
}

describe("useCommandPages", () => {
  it("opens a page in place, and Backspace in the empty search goes back", async () => {
    render(<Pages />);
    const search = screen.getByRole("combobox", { name: "Search commands" });

    await userEvent.click(screen.getByRole("option", { name: "Chat with agent…" }));
    expect(screen.getByRole("option", { name: "Researcher" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Pages" })).toHaveTextContent("Agents");

    await userEvent.type(search, "r{Backspace}");
    expect(screen.getByRole("option", { name: "Researcher" })).toBeInTheDocument();
    await userEvent.type(search, "{Backspace}");
    expect(screen.getByRole("option", { name: "Chat with agent…" })).toBeInTheDocument();
  });
});

function Registers({ run }: { run: () => void }) {
  usePaletteCommands("Model", [{ id: "fast", label: "Fast model", keywords: ["speed"], run }]);
  return null;
}

function Palette() {
  const { open } = useCommandPalette();
  return open ? (
    <Command label="Search commands" filter={commandFilter}>
      <CommandInput />
      <CommandList>
        <CommandPaletteGroups />
      </CommandList>
    </Command>
  ) : null;
}

describe("CommandPaletteProvider", () => {
  it("opens with ⌘K and lists what mounted pages register, running the latest closure", async () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(
      <CommandPaletteProvider>
        <Registers run={first} />
        <Palette />
      </CommandPaletteProvider>,
    );
    rerender(
      <CommandPaletteProvider>
        <Registers run={latest} />
        <Palette />
      </CommandPaletteProvider>,
    );

    await userEvent.keyboard("{Meta>}k{/Meta}");
    await userEvent.type(screen.getByRole("combobox"), "speed");
    await userEvent.click(screen.getByRole("option", { name: "Fast model" }));

    expect(latest).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("drops a page's commands when it unmounts", async () => {
    const { rerender } = render(
      <CommandPaletteProvider>
        <Registers run={() => {}} />
        <Palette />
      </CommandPaletteProvider>,
    );
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("option", { name: "Fast model" })).toBeInTheDocument();

    rerender(
      <CommandPaletteProvider>
        <Palette />
      </CommandPaletteProvider>,
    );
    expect(screen.queryByRole("option", { name: "Fast model" })).not.toBeInTheDocument();
  });

  it("keeps a group in its place when its commands change, and shares a group name between callers", () => {
    function Group({ name, ids }: { name: string; ids: string[] }) {
      usePaletteCommands(
        name,
        ids.map((id) => ({ id, label: id, run: () => {} })),
      );
      return null;
    }
    function Shown() {
      const { groups } = useCommandPalette();
      return <output>{groups.map(([name, commands]) => `${name}:${commands.map((c) => c.id).join(",")}`).join(" ")}</output>;
    }
    const page = (recent: string[], second: boolean) => (
      <CommandPaletteProvider>
        <Group name="Recent" ids={recent} />
        <Group name="Navigate" ids={["home"]} />
        {second && <Group name="Recent" ids={["b"]} />}
        <Shown />
      </CommandPaletteProvider>
    );
    const { rerender } = render(page(["a"], true));
    expect(screen.getByRole("status")).toHaveTextContent("Recent:a,b Navigate:home");

    rerender(page(["c", "a"], true));
    expect(screen.getByRole("status")).toHaveTextContent("Recent:c,a,b Navigate:home");

    rerender(page(["c", "a"], false));
    expect(screen.getByRole("status")).toHaveTextContent("Recent:c,a Navigate:home");
  });
});

describe("CommandPopover", () => {
  const realWidth = window.innerWidth;
  afterEach(() => {
    window.innerWidth = realWidth;
  });

  function picker(props: { onOpenAutoFocus?: (event: Event) => void; modal?: boolean } = {}) {
    return (
      <CommandPopover
        open
        onOpenChange={() => {}}
        title="Branch"
        trigger={<Button variant="outline">main</Button>}
        {...props}
      >
        <Command label="Search branches">
          <CommandInput placeholder="Search branches" />
          <CommandList>
            <CommandItem>main</CommandItem>
          </CommandList>
        </Command>
      </CommandPopover>
    );
  }

  it("opens as a bottom sheet on a phone, focusing the sheet rather than the search box", () => {
    window.innerWidth = 375;
    render(picker());

    const sheet = screen.getByRole("dialog", { name: "Branch" });
    expect(sheet).toHaveAttribute("data-slot", "sheet-content");
    expect(sheet).toHaveFocus();
    const search = within(sheet).getByRole("combobox", { name: "Search branches" });
    expect(search).not.toHaveFocus();
    expect(search.className).toContain("pointer-coarse:h-11");
    expect(search.closest("[data-slot=command-input-wrapper]")).toHaveClass("shrink-0");
  });

  it("lets a caller override onOpenAutoFocus on a phone", () => {
    window.innerWidth = 375;
    const onOpenAutoFocus = vi.fn();
    render(picker({ onOpenAutoFocus }));

    expect(onOpenAutoFocus).toHaveBeenCalledOnce();
  });

  it("opens as a popover on a wide screen, focuses the search box, and forwards modal", () => {
    window.innerWidth = 1024;
    const { rerender } = render(
      <>
        <button type="button">Outside</button>
        {picker({ modal: false })}
      </>,
    );

    const popover = screen.getByRole("dialog", { name: "Branch" });
    expect(popover).toHaveAttribute("data-slot", "popover-content");
    expect(within(popover).getByRole("combobox", { name: "Search branches" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Outside" })).toBeInTheDocument();

    rerender(
      <>
        <button type="button">Outside</button>
        {picker({ modal: true })}
      </>,
    );
    expect(screen.queryByRole("button", { name: "Outside" })).not.toBeInTheDocument();
  });
});
