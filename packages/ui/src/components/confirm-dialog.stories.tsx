import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button.js";
import { ConfirmDialog } from "./confirm-dialog.js";

const meta = {
  title: "Components/ConfirmDialog",
  component: ConfirmDialog,
  args: {
    trigger: <Button variant="destructive">Delete key</Button>,
    title: "Delete API key?",
    description: "Any service using this key will immediately stop authenticating.",
    confirm: "Delete key",
    confirming: "Deleting…",
    onConfirm: fn(async () => {}),
  },
} satisfies Meta<typeof ConfirmDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Destructive: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Delete key" }));
    const body = within(document.body);
    await waitFor(() =>
      expect(body.getByRole("alertdialog", { name: "Delete API key?" })).toBeVisible(),
    );
    await expect(body.getByRole("button", { name: "Delete key" })).toHaveAttribute(
      "data-variant",
      "destructive",
    );
  },
};

export const NonDestructive: Story = {
  args: {
    trigger: <Button variant="outline">Publish changes</Button>,
    title: "Publish release?",
    description: "This makes the new version available to all workspaces.",
    confirm: "Publish",
    confirming: "Publishing…",
    destructive: false,
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Publish changes" }));
    const body = within(document.body);
    await waitFor(() =>
      expect(body.getByRole("alertdialog", { name: "Publish release?" })).toBeVisible(),
    );
    await expect(body.getByRole("button", { name: "Publish" })).toHaveAttribute(
      "data-variant",
      "default",
    );
  },
};
