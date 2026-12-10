// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Bubble, BubbleContent, BubbleReactions } from "./bubble.js";

describe("Bubble", () => {
  it("says its variant and side, for the styles that read them", () => {
    render(
      <Bubble variant="tinted" align="end" data-testid="bubble">
        <BubbleContent>Hi</BubbleContent>
      </Bubble>,
    );
    const bubble = screen.getByTestId("bubble");
    expect(bubble).toHaveAttribute("data-variant", "tinted");
    expect(bubble).toHaveAttribute("data-align", "end");
  });

  it("is a button with asChild, which a tap runs", async () => {
    const retry = vi.fn();
    render(
      <Bubble variant="destructive">
        <BubbleContent asChild>
          <button type="button" onClick={retry}>
            Not sent. Tap to retry.
          </button>
        </BubbleContent>
        <BubbleReactions>👍</BubbleReactions>
      </Bubble>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Not sent. Tap to retry." }));

    expect(retry).toHaveBeenCalled();
    expect(screen.getByText("👍")).toHaveAttribute("data-side", "bottom");
  });
});
