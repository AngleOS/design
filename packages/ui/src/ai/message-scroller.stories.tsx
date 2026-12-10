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
    const atEnd = () => viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 2;
    await waitFor(() => expect(atEnd()).toBe(true));

    viewport.scrollTop = 0;
    const back = canvas.getByRole("button", { name: "Scroll to latest" });
    await waitFor(() => expect(back).toHaveAttribute("data-active", "true"));
    await userEvent.click(back);
    await waitFor(() => expect(atEnd()).toBe(true));
  },
};
