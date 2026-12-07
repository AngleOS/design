import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button.js";
import { FormActions } from "./form-actions.js";

describe("FormActions", () => {
  it("puts the primary first and its status after the buttons", () => {
    render(
      <FormActions status="Saved">
        <Button>Save</Button>
        <Button variant="outline">Cancel</Button>
      </FormActions>,
    );
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Save",
      "Cancel",
    ]);
    const cancel = screen.getByRole("button", { name: "Cancel" });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Saved");
    expect(cancel.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps an empty status line, so a screen reader hears what it says later", () => {
    render(
      <FormActions>
        <Button>Save</Button>
      </FormActions>,
    );
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it.each([
    [false, false],
    [true, true],
  ])("is stuck to a phone's bottom edge when sticky is %s: %s", (sticky, stuck) => {
    render(
      <FormActions sticky={sticky}>
        <Button>Save</Button>
      </FormActions>,
    );
    const bar = screen.getByRole("button").parentElement;
    if (stuck) expect(bar).toHaveClass("max-sm:sticky", "max-sm:bottom-0");
    else expect(bar).not.toHaveClass("max-sm:sticky");
  });
});
