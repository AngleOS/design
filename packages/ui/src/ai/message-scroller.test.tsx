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

function Conversation({
  direction,
  fadeEdges,
  hideScrollbarWhileFollowing,
}: {
  direction?: "start" | "end";
  fadeEdges?: boolean;
  hideScrollbarWhileFollowing?: boolean;
}) {
  return (
    <MessageScrollerProvider>
      <MessageScroller fadeEdges={fadeEdges} data-testid="scroller">
        <MessageScrollerViewport
          aria-label="Conversation"
          hideScrollbarWhileFollowing={hideScrollbarWhileFollowing}
        >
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

  it("enables edge fades and hidden-while-following scrollbar by default and lets callers opt out", () => {
    const { rerender } = render(<Conversation />);
    expect(screen.getByTestId("scroller")).toHaveAttribute("data-fade-edges", "");
    expect(screen.getByLabelText("Conversation")).toHaveAttribute("data-hide-scrollbar-following", "");
    expect(screen.getByRole("button", { name: "Scroll to latest", hidden: true }).className).toContain("z-20");

    rerender(<Conversation fadeEdges={false} hideScrollbarWhileFollowing={false} />);
    expect(screen.getByTestId("scroller")).not.toHaveAttribute("data-fade-edges");
    expect(screen.getByLabelText("Conversation")).not.toHaveAttribute("data-hide-scrollbar-following");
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
