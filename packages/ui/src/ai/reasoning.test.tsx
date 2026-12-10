// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "./reasoning.js";

function thinking(streaming: boolean, durationMs?: number) {
  return (
    <Reasoning streaming={streaming} durationMs={durationMs}>
      <ReasoningTrigger />
      <ReasoningContent>Let me see</ReasoningContent>
    </Reasoning>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Reasoning", () => {
  it("is open while it streams and collapses under how long it took when done", () => {
    const { rerender } = render(thinking(true));
    expect(screen.getByRole("button", { name: "Thinking…" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByText("Let me see")).toBeInTheDocument();

    rerender(thinking(false, 2600));

    expect(screen.getByRole("button", { name: "Thought for 3 seconds" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByText("Let me see")).not.toBeInTheDocument();
  });

  it("stays collapsed while it streams on a phone, where it would push the answer off the screen", async () => {
    vi.stubGlobal("innerWidth", 375);
    render(thinking(true));

    expect(screen.getByRole("button", { name: "Thinking…" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByText("Let me see")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thinking…" }));
    expect(screen.getByText("Let me see")).toBeInTheDocument();
  });

  it("never shows its thought on a phone, not even for the first frame", () => {
    vi.stubGlobal("innerWidth", 375);
    const changes = new MutationObserver(() => {});
    changes.observe(document.body, { childList: true, subtree: true });
    render(thinking(true));

    // A thought shown and collapsed again within the render is gone from the page but kept by its removal record.
    const shown = changes
      .takeRecords()
      .flatMap((record) => [...record.addedNodes, ...record.removedNodes])
      .map((node) => node.textContent ?? "");
    changes.disconnect();
    expect(shown.join("")).not.toContain("Let me see");
  });

  it("stays as the user left it", async () => {
    const { rerender } = render(thinking(true));
    await userEvent.click(screen.getByRole("button", { name: "Thinking…" }));
    expect(screen.queryByText("Let me see")).not.toBeInTheDocument();

    rerender(thinking(false, 1000));
    await userEvent.click(screen.getByRole("button", { name: "Thought for 1 second" }));
    rerender(thinking(false, 1000));

    expect(screen.getByText("Let me see")).toBeInTheDocument();
  });

  it("caps long thinking in a scrollable box with an expand toggle", async () => {
    const longThought = Array.from({ length: 20 }, (_, i) => `Step ${i + 1} of reasoning`).join(
      "\n",
    );
    render(
      <Reasoning streaming={false} durationMs={3000}>
        <ReasoningTrigger />
        <ReasoningContent>{longThought}</ReasoningContent>
      </Reasoning>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thought for 3 seconds" }));
    const expand = screen.getByRole("button", { name: "Show full thinking" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(expand);
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});
