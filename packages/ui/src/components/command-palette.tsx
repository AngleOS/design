"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { CommandGroup, CommandItem, CommandShortcut } from "./command.js";

/** A command a page adds to the palette while it is mounted, as a chat adds its model choices. */
export type PaletteCommand = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** What else finds it, besides its label: "theme" for "Dark mode". */
  keywords?: string[];
  shortcut?: string;
  checked?: boolean;
  run: () => void;
};

type Palette = {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The registered groups, in the order they were registered. */
  groups: [group: string, commands: PaletteCommand[]][];
  register: (group: string, commands: PaletteCommand[]) => () => void;
};

const PaletteContext = createContext<Palette>({
  open: false,
  setOpen: () => {},
  groups: [],
  register: () => () => {},
});

/**
 * The app's command palette, once at its root: whether it is open, ⌘K (Ctrl+K off a Mac) to open and close it, and
 * the commands each mounted page adds to it with usePaletteCommands. The palette itself is a CommandDialog the app
 * renders, with CommandPaletteGroups in its list.
 */
export function CommandPaletteProvider({
  shortcut = "k",
  children,
}: {
  /** The key that opens it with ⌘ or Ctrl; null for none. */
  shortcut?: string | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<Palette["groups"]>([]);
  const register = useCallback((group: string, commands: PaletteCommand[]) => {
    setGroups((shown) => {
      const at = shown.findIndex(([name]) => name === group);
      if (at === -1) return [...shown, [group, commands]];
      return shown.map((entry, i) => (i === at ? [group, commands] : entry));
    });
    return () => setGroups((shown) => shown.filter(([name]) => name !== group));
  }, []);

  useEffect(() => {
    if (!shortcut) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== shortcut || event.isComposing) return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcut]);

  return <PaletteContext value={{ open, setOpen, groups, register }}>{children}</PaletteContext>;
}

/** Whether the palette is open, and the commands registered with it. */
export function useCommandPalette(): Omit<Palette, "register"> {
  const { open, setOpen, groups } = useContext(PaletteContext);
  return { open, setOpen, groups };
}

/**
 * Adds a group of commands to the palette while the calling component is mounted. They re-register only when what
 * the palette shows of them changes; run always calls the latest closure, so a caller can pass fresh functions on
 * every render. A group of what the user ran last goes first by convention, registered as "Recent".
 */
export function usePaletteCommands(group: string, commands: PaletteCommand[]) {
  const { register } = useContext(PaletteContext);
  const latest = useRef(commands);
  useEffect(() => {
    latest.current = commands;
  });
  const shown = commands
    .map((c) => [c.id, c.label, c.checked, c.shortcut, c.keywords?.join(" ")].join("\0"))
    .join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: shown is the re-register signal; icons are taken as they are then
  useEffect(() => {
    const proxies = latest.current.map((c) => ({
      ...c,
      run: () => latest.current.find((l) => l.id === c.id)?.run(),
    }));
    return register(group, proxies);
  }, [group, shown, register]);
}

/**
 * The registered commands, a CommandGroup each, for the palette's CommandList. Picking one closes the palette and
 * runs it. Each row's value is its id, and its words are its label, keywords and group: give the Command
 * filter={commandFilter}.
 */
export function CommandPaletteGroups() {
  const { groups, setOpen } = useCommandPalette();
  return groups.map(([group, commands]) => (
    <CommandGroup key={group} heading={group}>
      {commands.map((command) => (
        <CommandItem
          key={command.id}
          value={command.id}
          keywords={[command.label, ...(command.keywords ?? []), group]}
          data-checked={command.checked || undefined}
          onSelect={() => {
            setOpen(false);
            command.run();
          }}
        >
          {command.icon}
          {command.label}
          {command.shortcut && <CommandShortcut>{command.shortcut}</CommandShortcut>}
        </CommandItem>
      ))}
    </CommandGroup>
  ));
}
