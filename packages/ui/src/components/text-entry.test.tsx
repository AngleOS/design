import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Command, CommandInput, CommandList } from "./command.js";
import { Composer, ComposerInput } from "./composer.js";
import { Input } from "./input.js";
import { InputGroup, InputGroupInput, InputGroupTextarea } from "./input-group.js";
import { SearchInput } from "./search-input.js";
import { Textarea } from "./textarea.js";

// iOS zooms the page in on a field whose text is under 16 px as it takes focus, and leaves it zoomed. Every text field
// is 16 px (text-base) and smaller only with a mouse on a wide screen (md:pointer-fine:). The computed size on an
// emulated phone: tests/mobile.test.mjs.
const fields = {
  Input: <Input aria-label="Field" />,
  Textarea: <Textarea aria-label="Field" />,
  ComposerInput: (
    <Composer onSubmit={() => {}}>
      <ComposerInput />
    </Composer>
  ),
  InputGroupInput: (
    <InputGroup>
      <InputGroupInput aria-label="Field" />
    </InputGroup>
  ),
  InputGroupTextarea: (
    <InputGroup>
      <InputGroupTextarea aria-label="Field" />
    </InputGroup>
  ),
  SearchInput: <SearchInput label="Field" value="" onValueChange={() => {}} />,
  CommandInput: (
    <Command label="Field">
      <CommandInput />
      <CommandList />
    </Command>
  ),
};

describe("text fields on a touch screen", () => {
  it.each(Object.entries(fields))("%s is 16 px, smaller only with a mouse", (_, field) => {
    const { container } = render(field);
    const box = container.querySelector("input, textarea") as HTMLElement;
    const classes = box.className.split(/\s+/);
    expect(classes).toContain("text-base");
    // file: styles a file input's button, not the typed text.
    const smaller = classes.filter((c) => /(^|:)text-(xs|sm)$/.test(c) && !c.startsWith("file:"));
    expect(smaller.every((c) => c.startsWith("md:pointer-fine:"))).toBe(true);
  });
});
