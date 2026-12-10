// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  Context,
  ContextContent,
  ContextContentBody,
  ContextContentHeader,
  ContextTrigger,
  percentUsed,
} from "./context.js";

function context(usedTokens: number, maxTokens: number) {
  return (
    <Context usedTokens={usedTokens} maxTokens={maxTokens}>
      <ContextTrigger />
      <ContextContent>
        <ContextContentHeader />
        <ContextContentBody>Start a new chat soon.</ContextContentBody>
      </ContextContent>
    </Context>
  );
}

describe("Context", () => {
  it("opens to the tokens used of the window", async () => {
    render(context(12400, 40960));
    expect(screen.queryByText("Start a new chat soon.")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Context used: 30%" }));

    expect(screen.getByText("30% of the context window")).toBeInTheDocument();
    expect(screen.getByText("12.4K / 41K")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Context used" })).toHaveAttribute(
      "aria-valuenow",
      "30",
    );
    expect(screen.getByText("Start a new chat soon.")).toBeInTheDocument();
  });
});

describe("percentUsed", () => {
  it.each([
    { name: "just under half a percent", usedTokens: 199, maxTokens: 40000, percent: 0 },
    { name: "half a percent", usedTokens: 200, maxTokens: 40000, percent: 1 },
    // A count taken under a bigger model can be past a smaller one's window.
    { name: "past a smaller model's window", usedTokens: 50000, maxTokens: 32768, percent: 100 },
    { name: "a model with no window", usedTokens: 1200, maxTokens: 0, percent: 0 },
  ])("$name", ({ usedTokens, maxTokens, percent }) => {
    expect(percentUsed({ usedTokens, maxTokens })).toEqual(percent);
  });
});
