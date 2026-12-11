"use client";

import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "../components/button.js";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPopover,
  commandFilter,
} from "../components/command.js";
import { cn } from "../lib/utils.js";

export type PickerModel = {
  id: string;
  name: string;
  /** A line under the name: what it is good at, its speed or price. */
  description?: ReactNode;
  /** The heading it is listed under, such as its provider. Groups keep the order of their first model. */
  group?: string;
  /** What else finds it in the search, besides its name and group. */
  keywords?: string[];
  disabled?: boolean;
};

export type ModelPickerProps = {
  models: PickerModel[];
  value: string;
  onValueChange: (id: string) => void;
  /** The trigger's text while value names none of models. */
  placeholder?: ReactNode;
  /** Rows under the models, such as a link to every model: CommandItems, given what closes the picker. */
  footer?: (close: () => void) => ReactNode;
  /** The search shows from this many models; below it the list is short enough to scan. */
  searchFrom?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
};

/**
 * The model a chat replies with, picked from a searchable list under a button naming it: a popover from md and a
 * bottom sheet on a phone. The chosen model is checked; picking one closes the picker.
 */
export function ModelPicker({
  models,
  value,
  onValueChange,
  placeholder = "Choose a model",
  footer,
  searchFrom = 8,
  open: openProp,
  onOpenChange,
  className,
}: ModelPickerProps) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const current = models.find((m) => m.id === value);
  const groups = new Map<string, PickerModel[]>();
  for (const model of models) {
    const group = model.group ?? "";
    groups.set(group, [...(groups.get(group) ?? []), model]);
  }

  return (
    <CommandPopover
      open={open}
      onOpenChange={setOpen}
      title="Model"
      trigger={
        <Button variant="ghost" className={cn("min-w-0 max-w-full", className)}>
          <span className="truncate">{current?.name ?? placeholder}</span>
          <ChevronDown className="shrink-0 text-muted-foreground" />
        </Button>
      }
    >
      <Command filter={commandFilter} defaultValue={value} loop>
        {models.length >= searchFrom && <CommandInput placeholder="Search models" />}
        <CommandList>
          <CommandEmpty>No model matches.</CommandEmpty>
          {[...groups].map(([group, listed]) => (
            <CommandGroup key={group} heading={group || undefined}>
              {listed.map((model) => (
                <CommandItem
                  key={model.id}
                  value={model.id}
                  keywords={[model.name, ...(model.keywords ?? []), ...(model.group ? [model.group] : [])]}
                  disabled={model.disabled}
                  data-checked={model.id === value}
                  onSelect={() => {
                    onValueChange(model.id);
                    setOpen(false);
                  }}
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate">{model.name}</span>
                    {model.description && (
                      <span className="text-muted-foreground text-xs">{model.description}</span>
                    )}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          {/* A rule rather than a CommandSeparator, whose role a listbox may not hold. */}
          {footer && (
            <CommandGroup className="mt-1 border-border border-t pt-1">
              {footer(() => setOpen(false))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandPopover>
  );
}
