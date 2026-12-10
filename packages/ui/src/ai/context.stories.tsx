import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Context, ContextContent, ContextContentBody, ContextContentHeader, ContextTrigger } from "./context.js";

const meta = {
  title: "AI/Context",
  decorators: [
    (Story) => (
      <div className="flex w-full max-w-xl justify-end pt-48">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Context usedTokens={12_400} maxTokens={40_960}>
      <ContextTrigger />
      <ContextContent>
        <ContextContentHeader />
        <ContextContentBody>Long chats forget their start once the window is full.</ContextContentBody>
      </ContextContent>
    </Context>
  ),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Context used: 30%" }));
    const body = within(document.body);
    await waitFor(() => expect(body.getByText("30% of the context window")).toBeVisible());
    await expect(body.getByText("12.4K / 41K")).toBeVisible();
    await expect(body.getByRole("progressbar", { name: "Context used" })).toHaveAttribute("aria-valuenow", "30");
  },
};

// Past nearlyFull the ring turns destructive.
export const NearlyFull: Story = {
  render: () => (
    <Context usedTokens={38_000} maxTokens={40_960}>
      <ContextTrigger />
      <ContextContent>
        <ContextContentHeader />
        <ContextContentBody>Start a new chat to keep the whole conversation in view.</ContextContentBody>
      </ContextContent>
    </Context>
  ),
};
