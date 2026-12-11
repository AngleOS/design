// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtThought,
  ChainOfThoughtTool,
} from "./chain-of-thought.js";
import { ReasoningContent } from "./reasoning.js";

function chain(streaming: boolean, failed = false) {
  return (
    <ChainOfThought
      key="steps:0"
      streaming={streaming}
      durationMs={streaming ? undefined : 3200}
      failed={failed}
    >
      <ChainOfThoughtContent>
        <ChainOfThoughtThought streaming={false} durationMs={2000}>
          They want a chart.
        </ChainOfThoughtThought>
        <ChainOfThoughtTool>Ran Python</ChainOfThoughtTool>
        <ChainOfThoughtThought streaming={streaming} durationMs={streaming ? undefined : 1200}>
          It plotted.
        </ChainOfThoughtThought>
      </ChainOfThoughtContent>
    </ChainOfThought>
  );
}

describe("ChainOfThought", () => {
  it("lists its steps in order, open while it streams, with the last thought still going", () => {
    render(chain(true));

    expect(screen.getByRole("button", { name: "Thinking…" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const steps = within(screen.getByRole("list", { name: "Chain of thought" })).getAllByRole(
      "listitem",
    );
    expect(steps.map((step) => step.textContent)).toEqual([
      "Thought for 2 secondsThey want a chart.",
      "Ran Python",
      "Thinking…It plotted.",
    ]);
  });

  it("collapses under the thinking's whole time when done, and opens to its steps", async () => {
    const { rerender } = render(chain(true));
    rerender(chain(false));

    const trigger = screen.getByRole("button", { name: "Thought for 3 seconds" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("It plotted.")).not.toBeInTheDocument();
    await userEvent.click(trigger);
    expect(screen.getByText("Thought for 1 second")).toBeInTheDocument();
    expect(screen.getByText("It plotted.")).toBeInTheDocument();
  });

  it("says on its folded line that a step failed", () => {
    render(chain(false, true));

    expect(
      screen.getByRole("button", { name: "Thought for 3 seconds, a step failed" }),
    ).toBeInTheDocument();
  });

  it("keeps a lone thought closed by hand closed once it grows into a chain", async () => {
    const { rerender } = render(
      <ChainOfThought key="steps:0" streaming>
        <ReasoningContent>They want a chart.</ReasoningContent>
      </ChainOfThought>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thinking…" }));

    rerender(chain(true));

    expect(screen.getByRole("button", { name: "Thinking…" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});
