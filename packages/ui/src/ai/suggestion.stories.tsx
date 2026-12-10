import type { Meta, StoryObj } from "@storybook/react-vite";
import { Telescope } from "lucide-react";
import { expect, fn, userEvent } from "storybook/test";
import { Suggestion, Suggestions } from "./suggestion.js";

const meta = {
  title: "AI/Suggestion",
  decorators: [
    (Story) => (
      <div className="w-full max-w-2xl px-4 sm:px-0">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const pick = fn();

export const Default: Story = {
  render: () => (
    <Suggestions label="Suggested prompts">
      <Suggestion suggestion="Plan my week around three deadlines" onClick={pick} />
      <Suggestion suggestion="Use up the leeks in the fridge" onClick={pick} />
      <Suggestion
        suggestion="Compare solar payback in my town"
        mode={{ name: "Deep research", icon: <Telescope aria-hidden className="size-4" /> }}
        onClick={pick}
      />
      <Suggestion suggestion="Continue: trip to Porto" href="#chats/1" />
    </Suggestions>
  ),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Deep research: Compare solar payback in my town" }));
    await expect(pick).toHaveBeenCalledWith("Compare solar payback in my town");
    await expect(canvas.getByRole("link", { name: "Continue: trip to Porto" })).toHaveAttribute("href", "#chats/1");
  },
};
