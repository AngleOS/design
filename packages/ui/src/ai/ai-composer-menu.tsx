"use client";

import { Command as CommandPrimitive } from "cmdk";
import { type ReactNode, type RefObject, useEffect } from "react";
import {
  Command,
  CommandEmpty,
  CommandError,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandShortcut,
  commandFilter,
} from "../components/command.js";
import { Popover, PopoverAnchor, PopoverContent } from "../components/popover.js";
import type { ComposerMentionGroup } from "./ai-composer.js";

export type TriggerOption = {
  id: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  keywords?: string[];
};

export type TriggerSection = {
  group?: ComposerMentionGroup;
  index: number;
  options: TriggerOption[];
};

const words = (option: TriggerOption) => [option.label, ...(option.keywords ?? [])];

// The "/" and "@" command popover for AIComposer, split into its own chunk so pages that render an empty composer
// don't pay for cmdk or Command until the message box is focused or a trigger is typed.
export default function TriggerMenu({
  anchor,
  listRef,
  typed,
  sections,
  loading,
  failed,
  onPick,
  onRetry,
  onState,
}: {
  anchor: RefObject<HTMLFormElement | null>;
  listRef: (root: HTMLDivElement | null) => void;
  typed: { at: number; query: string; kind: "command" | "mention" };
  sections: TriggerSection[];
  loading: boolean;
  failed: { group: ComposerMentionGroup; i: number }[];
  onPick: (option: TriggerOption, group?: ComposerMentionGroup) => void;
  onRetry: (group: ComposerMentionGroup | undefined, i: number) => void;
  onState: (state: { ready: boolean; count: number }) => void;
}) {
  const matches = (option: TriggerOption) => commandFilter(option.id, typed.query, words(option)) > 0;
  const count = sections.reduce((sum, { options }) => sum + options.filter(matches).length, 0);
  // A space after what matches nothing was a "/" meant as text.
  const meantAsText = typed.kind === "command" && count === 0 && /\s$/.test(typed.query);
  const open = !meantAsText;

  useEffect(() => {
    onState({ ready: true, count });
  }, [count, onState]);
  useEffect(() => () => onState({ ready: false, count: 0 }), [onState]);

  const label = typed.kind === "command" ? "Commands" : "Mentions";
  return (
    <Popover open={open}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        side="top"
        align="start"
        className="w-80 p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <Command ref={listRef} label={label} filter={commandFilter} loop>
          {/* The search, hidden: the message box is where the query is typed. */}
          <CommandPrimitive.Input hidden tabIndex={-1} value={typed.query} />
          <CommandList label={label} className="max-h-72 pb-0">
            {!loading && failed.length === 0 && (
              <CommandEmpty className="px-2 py-1.5 text-start text-muted-foreground">
                {typed.kind === "command" ? "No command matches." : "Nothing matches."}
              </CommandEmpty>
            )}
            {sections.map(({ group, index, options }) => (
              <CommandGroup
                key={index}
                heading={
                  group?.description ? (
                    <>
                      {group.heading}
                      <span className="block font-normal">{group.description}</span>
                    </>
                  ) : (
                    group?.heading || undefined
                  )
                }
                value={`group-${index}`}
                className="p-0"
              >
                {options.map((option) => (
                  <CommandItem
                    key={option.id}
                    value={`${index}:${option.id}`}
                    keywords={words(option)}
                    onSelect={() => onPick(option, group)}
                    // A press would take focus from the message box, dropping a phone's keyboard.
                    onMouseDown={(event) => event.preventDefault()}
                  >
                    {option.icon ?? group?.icon}
                    <span className="truncate">{option.label}</span>
                    {option.hint && (
                      <CommandShortcut className="truncate tracking-normal">{option.hint}</CommandShortcut>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            {loading && <CommandLoading />}
            {failed.map(({ group, i }) => (
              // Its retry keeps the focus in the message box, as a row does.
              <div key={i} onMouseDown={(event) => event.preventDefault()}>
                <CommandError onRetry={() => onRetry(group, i)}>
                  {group.heading ? `${group.heading} couldn't load.` : "This list couldn't load."}
                </CommandError>
              </div>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
