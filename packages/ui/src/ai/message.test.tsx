// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Bubble, BubbleContent } from "./bubble.js";
import { Message, MessageAvatar, MessageContent, MessageFooter, MessageHeader } from "./message.js";

describe("Message", () => {
  it("sits at the start by default and at the end when it is the user's", () => {
    render(
      <>
        <Message data-testid="reply">
          <MessageContent>Hello</MessageContent>
        </Message>
        <Message align="end" data-testid="mine">
          <MessageAvatar>CK</MessageAvatar>
          <MessageContent>
            <MessageHeader>You</MessageHeader>
            <Bubble>
              <BubbleContent>Hi</BubbleContent>
            </Bubble>
            <MessageFooter>Sent</MessageFooter>
          </MessageContent>
        </Message>
      </>,
    );

    expect(screen.getByTestId("reply")).toHaveAttribute("data-align", "start");
    expect(screen.getByTestId("mine")).toHaveAttribute("data-align", "end");
    expect(screen.getByTestId("mine")).toHaveTextContent("CKYouHiSent");
  });
});
