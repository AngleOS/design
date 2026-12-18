import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Command, CommandInput, CommandList, commandFilter } from "./command.js";
import {
  CommandPaletteGroups,
  CommandPaletteProvider,
  type PaletteCommand,
  useCommandPalette,
  usePaletteCommands,
} from "./command-palette.js";

function Register({ group, commands }: { group: string; commands: PaletteCommand[] }) {
  usePaletteCommands(group, commands);
  return null;
}

function PaletteView() {
  const { open } = useCommandPalette();
  return open ? (
    <Command label="Palette" filter={commandFilter}>
      <CommandInput />
      <CommandList>
        <CommandPaletteGroups />
      </CommandList>
    </Command>
  ) : (
    <span data-testid="closed">closed</span>
  );
}

describe("CommandPaletteProvider and CommandPaletteGroups", () => {
  it("toggles open via the configured shortcut and disables shortcuts when shortcut is null", () => {
    const { rerender } = render(
      <CommandPaletteProvider shortcut="p">
        <PaletteView />
      </CommandPaletteProvider>,
    );

    expect(screen.getByTestId("closed")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.getByTestId("closed")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "p", ctrlKey: true });
    expect(screen.getByRole("combobox", { name: "Palette" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "p", metaKey: true });
    expect(screen.getByTestId("closed")).toBeInTheDocument();

    rerender(
      <CommandPaletteProvider shortcut={null}>
        <PaletteView />
      </CommandPaletteProvider>,
    );
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.getByTestId("closed")).toBeInTheDocument();
  });

  it("merges shared groups, unregisters on unmount, and closes the palette on select", async () => {
    const runFirst = vi.fn();
    const runSecond = vi.fn();
    const { rerender } = render(
      <CommandPaletteProvider>
        <Register group="Actions" commands={[{ id: "one", label: "First action", shortcut: "⌘1", run: runFirst }]} />
        <Register group="Actions" commands={[{ id: "two", label: "Second action", run: runSecond }]} />
        <PaletteView />
      </CommandPaletteProvider>,
    );

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.getByRole("option", { name: /First action/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Second action" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("option", { name: /First action/ }));
    expect(runFirst).toHaveBeenCalledOnce();
    expect(screen.getByTestId("closed")).toBeInTheDocument();

    // Unmounting the second registrant removes its command.
    rerender(
      <CommandPaletteProvider>
        <Register group="Actions" commands={[{ id: "one", label: "First action", run: runFirst }]} />
        <PaletteView />
      </CommandPaletteProvider>,
    );
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.getByRole("option", { name: "First action" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Second action" })).not.toBeInTheDocument();
  });
});
