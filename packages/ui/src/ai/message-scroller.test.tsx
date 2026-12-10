import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "./message-scroller.js";

function Conversation({ direction }: { direction?: "start" | "end" }) {
  return (
    <MessageScrollerProvider>
      <MessageScroller>
        <MessageScrollerViewport aria-label="Conversation">
          <MessageScrollerContent>
            <MessageScrollerItem scrollAnchor>When does the shop open?</MessageScrollerItem>
            <MessageScrollerItem>At 9:00, Monday to Saturday.</MessageScrollerItem>
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton direction={direction} />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

describe("MessageScroller", () => {
  it("holds the messages in a viewport named by its label", () => {
    render(<Conversation />);
    const viewport = screen.getByLabelText("Conversation");
    expect(viewport).toHaveAttribute("data-slot", "message-scroller-viewport");
    expect(viewport).toHaveTextContent("At 9:00, Monday to Saturday.");
  });

  it("names the scroll button by where it goes, and hides it with nothing that way", () => {
    const { unmount } = render(<Conversation />);
    const latest = screen.getByRole("button", { name: "Scroll to latest", hidden: true });
    expect(latest).toHaveAttribute("data-direction", "end");
    expect(latest).toHaveAttribute("data-active", "false");
    unmount();

    render(<Conversation direction="start" />);
    expect(screen.getByRole("button", { name: "Scroll to start", hidden: true })).toHaveAttribute(
      "data-direction",
      "start",
    );
  });
});
