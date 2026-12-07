import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { Input } from "./input.js";

const meta = {
  title: "Components/Input",
  component: Input,
  args: { "aria-label": "Display name", placeholder: "Ada Lovelace" },
} satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="w-72">
      <Input {...args} />
    </div>
  ),
  play: async ({ canvas }) => {
    const input = canvas.getByRole("textbox", { name: "Display name" });
    await userEvent.type(input, "Grace Hopper");
    await expect(input).toHaveValue("Grace Hopper");
  },
};

export const States: Story = {
  render: () => (
    <div className="flex w-72 flex-col gap-3">
      <Input aria-label="Default input" defaultValue="Editable value" />
      <Input aria-label="Invalid input" aria-invalid="true" defaultValue="Bad value" />
      <Input aria-label="Disabled input" disabled defaultValue="Disabled value" />
    </div>
  ),
};
