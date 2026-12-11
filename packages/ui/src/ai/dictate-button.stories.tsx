import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor } from "storybook/test";
import { type DictationState, DictateButton } from "./dictate-button.js";

const meta = {
  title: "AI/DictateButton",
  component: DictateButton,
} satisfies Meta<typeof DictateButton>;
export default meta;
type Story = StoryObj<typeof meta>;

// Starts, records, then writes the words down: one button, which keeps the focus through each.
export const Default: Story = {
  args: { state: "idle", onStart: () => {}, onStop: () => {} },
  render: () => {
    const [state, setState] = useState<DictationState>("idle");
    return (
      <DictateButton
        state={state}
        onStart={() => setState("recording")}
        onStop={() => {
          setState("transcribing");
          setTimeout(() => setState("idle"), 400);
        }}
      />
    );
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Dictate" }));
    await userEvent.click(canvas.getByRole("button", { name: "Stop dictating" }));
    await expect(canvas.getByRole("button", { name: "Transcribing" })).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(canvas.getByRole("button", { name: "Dictate" })).toHaveFocus());
  },
};

export const Recording: Story = { args: { state: "recording", onStart: () => {}, onStop: () => {} } };
