import type { Meta, StoryObj } from "@storybook/react-vite";
import { Pencil, Share2, Trash2 } from "lucide-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { IconAction } from "./icon-action.js";

const meta = {
  title: "Components/IconAction",
  component: IconAction,
  args: {
    label: "Edit",
    onClick: fn(),
  },
} satisfies Meta<typeof IconAction>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Toolbar: Story = {
  render: (args) => (
    <div className="flex items-center gap-1">
      <IconAction label="Edit item" onClick={args.onClick}>
        <Pencil aria-hidden />
      </IconAction>
      <IconAction label="Share item">
        <Share2 aria-hidden />
      </IconAction>
      <IconAction label="Delete item" disabled>
        <Trash2 aria-hidden />
      </IconAction>
    </div>
  ),
  play: async ({ args, canvas }) => {
    const edit = canvas.getByRole("button", { name: "Edit item" });
    await userEvent.hover(edit);
    await expect(
      await within(document.body).findByRole("tooltip", { name: "Edit item" }),
    ).toBeInTheDocument();
    await userEvent.click(edit);
    await expect(args.onClick).toHaveBeenCalledOnce();
    await expect(canvas.getByRole("button", { name: "Delete item" })).toBeDisabled();
  },
};
