import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from "./bubble.js";

const meta = {
  title: "AI/Bubble",
  decorators: [
    (Story) => (
      <div className="w-full max-w-xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const variants = ["default", "secondary", "muted", "tinted", "outline", "ghost", "destructive"] as const;

export const Variants: Story = {
  render: () => (
    <BubbleGroup>
      {variants.map((variant, i) => (
        <Bubble key={variant} variant={variant} align={i % 2 ? "end" : "start"}>
          <BubbleContent>A {variant} bubble</BubbleContent>
        </Bubble>
      ))}
    </BubbleGroup>
  ),
};

const retry = fn();

// A message that failed to send, as a button that sends it again; a reaction pinned to its corner.
export const Actionable: Story = {
  render: () => (
    <BubbleGroup className="gap-6">
      <Bubble variant="destructive" align="end">
        <BubbleContent asChild>
          <button type="button" onClick={retry}>
            Not sent. Tap to send again.
          </button>
        </BubbleContent>
      </Bubble>
      <Bubble variant="muted">
        <BubbleContent>See you at eight.</BubbleContent>
        <BubbleReactions>
          <span role="img" aria-label="Thumbs up">
            👍
          </span>
        </BubbleReactions>
      </Bubble>
    </BubbleGroup>
  ),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Not sent. Tap to send again." }));
    await expect(retry).toHaveBeenCalled();
  },
};
