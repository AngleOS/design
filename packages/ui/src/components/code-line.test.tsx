import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CodeLine } from "./code-line.js";

describe("CodeLine", () => {
  it("shows the line and copies it", async () => {
    const user = userEvent.setup();
    render(<CodeLine code="npm i @acme/ui" label="Copy command" />);
    expect(screen.getByText("npm i @acme/ui").tagName).toBe("CODE");
    const button = screen.getByRole("button", { name: "Copy command" });
    expect(button).toHaveAttribute("type", "button");
    await user.click(button);
    expect(await navigator.clipboard.readText()).toBe("npm i @acme/ui");
  });
});
