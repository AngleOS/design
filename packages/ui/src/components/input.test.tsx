import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Input, inputPresets } from "./input.js";
import { InputGroup, InputGroupInput } from "./input-group.js";

const field = () => screen.getByRole("textbox", { name: "Field" });

describe("Input presets", () => {
  it.each([
    ["email", { type: "email", autocomplete: "email", autocapitalize: "none", autocorrect: "off", spellcheck: "false" }],
    ["username", { type: "text", autocomplete: "username", autocapitalize: "none", autocorrect: "off", spellcheck: "false" }],
    ["current-password", { type: "password", autocomplete: "current-password" }],
    ["new-password", { type: "password", autocomplete: "new-password" }],
    [
      "one-time-code",
      {
        type: "text",
        inputmode: "numeric",
        autocomplete: "one-time-code",
        autocapitalize: "none",
        autocorrect: "off",
        spellcheck: "false",
      },
    ],
    ["tel", { type: "tel", autocomplete: "tel" }],
    ["name", { type: "text", autocomplete: "name", autocapitalize: "words", autocorrect: "off", spellcheck: "false" }],
    ["street-address", { type: "text", autocomplete: "street-address", autocapitalize: "words" }],
    [
      "postal-code",
      { type: "text", autocomplete: "postal-code", autocapitalize: "characters", autocorrect: "off", spellcheck: "false" },
    ],
  ] as const)("%s renders its attributes", (preset, attributes) => {
    const { container } = render(<Input aria-label="Field" preset={preset} />);
    const input = container.querySelector("input");
    for (const [name, value] of Object.entries(attributes)) expect(input).toHaveAttribute(name, value);
    // Nothing more than the preset's own: inputmode only where a type doesn't already pick the keyboard.
    for (const name of ["inputmode", "autocapitalize", "autocorrect", "spellcheck"]) {
      if (!(name in attributes)) expect(input).not.toHaveAttribute(name);
    }
  });

  it("covers every preset in the table above", () => {
    expect(Object.keys(inputPresets)).toHaveLength(9);
  });

  it("lets a prop given alongside a preset win", () => {
    render(<Input aria-label="Field" preset="email" type="text" autoComplete="username" />);
    expect(field()).toHaveAttribute("type", "text");
    expect(field()).toHaveAttribute("autocomplete", "username");
    expect(field()).toHaveAttribute("autocapitalize", "none");
  });

  it("keeps the preset's value for a prop passed as undefined", () => {
    const { container } = render(<Input aria-label="Field" preset="current-password" type={undefined} />);
    expect(container.querySelector("input")).toHaveAttribute("type", "password");
  });

  it("never sets name or id, which a form posts and a label points at", () => {
    for (const preset of Object.keys(inputPresets) as (keyof typeof inputPresets)[]) {
      const html = renderToStaticMarkup(<Input preset={preset} />);
      expect(html).not.toMatch(/\s(?:name|id)=/);
    }
  });

  it("renders its attributes on the server, so a form autofills before it hydrates", () => {
    const html = renderToStaticMarkup(<Input name="email" preset="email" />);
    expect(html).toContain('type="email"');
    expect(html).toContain('autoComplete="email"');
    expect(html).toContain('name="email"');
  });

  it("changes nothing on an Input without a preset", () => {
    const { container } = render(<Input aria-label="Field" name="q" />);
    const input = container.querySelector("input");
    expect([...(input?.attributes ?? [])].map((a) => a.name).sort()).toEqual(
      ["aria-label", "class", "data-slot", "name"].sort(),
    );
  });

  it("reaches through InputGroupInput", () => {
    render(
      <InputGroup>
        <InputGroupInput aria-label="Field" preset="one-time-code" />
      </InputGroup>,
    );
    expect(field()).toHaveAttribute("autocomplete", "one-time-code");
    expect(field()).toHaveAttribute("inputmode", "numeric");
  });
});
