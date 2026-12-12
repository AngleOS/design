import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor } from "storybook/test";
import { Bubble, BubbleContent } from "./bubble.js";
import { Message, MessageContent } from "./message.js";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "./message-scroller.js";
import { StreamingMarkdown } from "./streaming-markdown.js";

const meta = {
  title: "AI/MessageScroller",
  component: MessageScroller,
} satisfies Meta<typeof MessageScroller>;
export default meta;
type Story = StoryObj<typeof meta>;

const turns = [
  ["How much water does a tomato plant need in July?", "About 2 litres a day in a pot, more in a heatwave. Water before 9:00, at the soil."],
  ["And basil?", "Water basil when the top 2 cm of soil is dry: every other day in July, more in full sun."],
  ["Lavender?", "Once a week at most. Lavender rots in wet soil, so let the pot dry out between waterings."],
  ["Should I shade any of them?", "Basil wilts after 14:00 in full sun; a sheet of shade cloth over it helps. Tomatoes and lavender want all the sun they get."],
  ["What about a week away?", "Stand the pots in a tray of water, or use a bottle drip: a 2-litre bottle keeps a tomato going about a day."],
  ["Thanks. Anything I should do in August?", "Pinch out the tomatoes' tops once they have 5 trusses, so the fruit ripens before it cools."],
];

// A conversation taller than its frame: it opens at its end, and the button brings the reader back from earlier.
export const Conversation: Story = {
  render: () => (
    <div className="h-[420px] w-full max-w-2xl rounded-xl border border-border">
      <MessageScrollerProvider defaultScrollPosition="end">
        <MessageScroller>
          <MessageScrollerViewport aria-label="Conversation">
            <MessageScrollerContent className="p-4">
              {turns.flatMap(([asked, answered], i) => [
                <MessageScrollerItem key={`q${i}`} scrollAnchor>
                  <Message align="end">
                    <MessageContent>
                      <Bubble variant="tinted">
                        <BubbleContent>{asked}</BubbleContent>
                      </Bubble>
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>,
                <MessageScrollerItem key={`a${i}`}>
                  <Message>
                    <MessageContent>
                      <StreamingMarkdown>{answered ?? ""}</StreamingMarkdown>
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>,
              ])}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
    </div>
  ),
  play: async ({ canvas }) => {
    const viewport = canvas.getByLabelText("Conversation");
    const root = viewport.closest('[data-slot="message-scroller"]') as HTMLElement;
    const atEnd = () => viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 2;
    await waitFor(() => expect(atEnd()).toBe(true));

    // Edge fades paint on the frame, never as a scroll-driven animation mask on the viewport.
    expect(root).toHaveAttribute("data-fade-edges", "");
    expect(viewport).toHaveAttribute("data-hide-scrollbar-following", "");
    expect(getComputedStyle(viewport).maskImage).toBe("none");
    expect(viewport.getAnimations()).toHaveLength(0);

    // At the end: only the top edge fades.
    await waitFor(() => {
      expect(root).toHaveAttribute("data-scrollable", "start");
      expect(getComputedStyle(root, "::before").opacity).toBe("1");
      expect(getComputedStyle(root, "::after").opacity).toBe("0");
    });

    // Mid-conversation: both top and bottom edges fade.
    viewport.scrollTop = 80;
    await waitFor(() => {
      expect(root).toHaveAttribute("data-scrollable", "start end");
      expect(getComputedStyle(root, "::before").opacity).toBe("1");
      expect(getComputedStyle(root, "::after").opacity).toBe("1");
    });

    // At the top: only the bottom edge fades, and clicking the button autoscrolls with the scrollbar hidden.
    viewport.scrollTop = 0;
    const back = canvas.getByRole("button", { name: "Scroll to latest" });
    await waitFor(() => {
      expect(root).toHaveAttribute("data-scrollable", "end");
      expect(getComputedStyle(root, "::before").opacity).toBe("0");
      expect(getComputedStyle(root, "::after").opacity).toBe("1");
      expect(back).toHaveAttribute("data-active", "true");
    });

    await userEvent.click(back);
    await waitFor(() => {
      expect(viewport).toHaveAttribute("data-autoscrolling");
      const color = getComputedStyle(viewport).scrollbarColor;
      expect(color).not.toBe("auto");
      const parts = color.split(/\)\s+(?=[a-z])/);
      expect(parts).toHaveLength(2);
      expect(parts.every((part) => part.endsWith(", 0)") || part.endsWith(", 0"))).toBe(true);
    });
    await waitFor(() => expect(atEnd()).toBe(true));
    await waitFor(() => expect(viewport).not.toHaveAttribute("data-autoscrolling"));
  },
};

// Hard edges and always-visible scrollbar when a consumer opts out.
export const HardEdges: Story = {
  render: () => (
    <div className="h-[420px] w-full max-w-2xl rounded-xl border border-border">
      <MessageScrollerProvider defaultScrollPosition="end">
        <MessageScroller fadeEdges={false}>
          <MessageScrollerViewport aria-label="Conversation" hideScrollbarWhileFollowing={false}>
            <MessageScrollerContent className="p-4">
              {turns.flatMap(([asked, answered], i) => [
                <MessageScrollerItem key={`q${i}`} scrollAnchor>
                  <Message align="end">
                    <MessageContent>
                      <Bubble variant="tinted">
                        <BubbleContent>{asked}</BubbleContent>
                      </Bubble>
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>,
                <MessageScrollerItem key={`a${i}`}>
                  <Message>
                    <MessageContent>
                      <StreamingMarkdown>{answered ?? ""}</StreamingMarkdown>
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>,
              ])}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
    </div>
  ),
  play: async ({ canvas }) => {
    const viewport = canvas.getByLabelText("Conversation");
    const root = viewport.closest('[data-slot="message-scroller"]') as HTMLElement;
    await waitFor(() => expect(root).toHaveAttribute("data-scrollable", "start"));
    expect(root).not.toHaveAttribute("data-fade-edges");
    expect(viewport).not.toHaveAttribute("data-hide-scrollbar-following");
    expect(getComputedStyle(root, "::before").content).toBe("none");
  },
};

// A custom ground ancestor sets --scroller-surface, inherited cleanly by the fade overlays.
export const CustomGround: Story = {
  render: () => (
    <div
      data-testid="custom-ground"
      className="h-[420px] w-full max-w-2xl rounded-xl border border-border bg-muted [--scroller-surface:var(--muted)]"
    >
      <MessageScrollerProvider defaultScrollPosition="end">
        <MessageScroller>
          <MessageScrollerViewport aria-label="Conversation">
            <MessageScrollerContent className="p-4">
              {turns.flatMap(([asked, answered], i) => [
                <MessageScrollerItem key={`q${i}`} scrollAnchor>
                  <Message align="end">
                    <MessageContent>
                      <Bubble>
                        <BubbleContent>{asked}</BubbleContent>
                      </Bubble>
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>,
                <MessageScrollerItem key={`a${i}`}>
                  <Message>
                    <MessageContent>
                      <StreamingMarkdown>{answered ?? ""}</StreamingMarkdown>
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>,
              ])}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
    </div>
  ),
  play: async ({ canvas }) => {
    const frame = canvas.getByTestId("custom-ground");
    const viewport = canvas.getByLabelText("Conversation");
    const root = viewport.closest('[data-slot="message-scroller"]') as HTMLElement;
    await waitFor(() => expect(root).toHaveAttribute("data-scrollable", "start"));

    // The fade gradient inherits --scroller-surface from the custom ground ancestor rather than --background.
    const groundColor = getComputedStyle(frame).backgroundColor;
    const pageColor = getComputedStyle(document.body).backgroundColor;
    expect(groundColor).not.toBe(pageColor);
    expect(getComputedStyle(root, "::before").backgroundImage).toContain(groundColor);
    expect(getComputedStyle(root, "::after").backgroundImage).toContain(groundColor);
  },
};
