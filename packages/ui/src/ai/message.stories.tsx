import type { Meta, StoryObj } from "@storybook/react-vite";
import { Sparkles } from "lucide-react";
import { Bubble, BubbleContent } from "./bubble.js";
import { Message, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader } from "./message.js";

const meta = {
  title: "AI/Message",
  decorators: [
    (Story) => (
      <div className="w-full max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// The user's message on the right in a tinted bubble, the reply on the left as plain text.
export const Conversation: Story = {
  render: () => (
    <MessageGroup className="gap-6">
      <Message align="end">
        <MessageContent>
          <Bubble variant="tinted">
            <BubbleContent>Which plants on my balcony need the most water in July?</BubbleContent>
          </Bubble>
          <MessageFooter>Sent 09:41</MessageFooter>
        </MessageContent>
      </Message>
      <Message>
        <MessageAvatar className="size-8">
          <Sparkles aria-hidden className="size-4" />
        </MessageAvatar>
        <MessageContent>
          <MessageHeader>Assistant</MessageHeader>
          <Bubble variant="ghost">
            <BubbleContent>
              Tomatoes and basil, daily in a heatwave. The lavender and rosemary want the soil to dry out between
              waterings.
            </BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    </MessageGroup>
  ),
};
