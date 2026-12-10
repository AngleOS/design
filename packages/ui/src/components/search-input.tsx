"use client";

import { Search, X } from "lucide-react";
import { type ComponentProps, type KeyboardEvent, useRef } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./input-group.js";
import { Spinner } from "./spinner.js";

type Props = {
  // The field's name, and its placeholder unless one is given: "Search items".
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  // Whether the query's results are on their way: a spinner shows beside the clear button.
  pending?: boolean;
} & Omit<ComponentProps<"input">, "type" | "value" | "defaultValue" | "onChange">;

// A list's search field: a search icon, the query, and a clear button once there is one. Escape clears it too, which
// browsers' own search fields do only in Chromium; their own clear button is hidden for ours. A phone's keyboard shows
// a Search key and leaves the query as typed: no capital, no autocorrect, no spelling underline (each a prop to change).
export function SearchInput({
  label,
  value,
  onValueChange,
  pending,
  placeholder,
  className,
  onKeyDown,
  ...props
}: Props) {
  const input = useRef<HTMLInputElement>(null);

  function clear() {
    onValueChange("");
    input.current?.focus();
  }

  function clearOnEscape(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.key === "Escape" && value) {
      event.preventDefault();
      clear();
    }
  }

  return (
    <InputGroup className={className}>
      <InputGroupAddon>
        <Search aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        ref={input}
        type="search"
        aria-label={label}
        placeholder={placeholder ?? label}
        enterKeyHint="search"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={clearOnEscape}
        className="[&::-webkit-search-cancel-button]:appearance-none"
        {...props}
      />
      {value && (
        <InputGroupAddon align="inline-end">
          {pending && <Spinner aria-label="Searching" />}
          <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={clear}>
            <X aria-hidden />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
