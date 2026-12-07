import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { Label } from "./label.js";
import { Switch } from "./switch.js";

const meta = {
  title: "Components/Switch",
  component: Switch,
  argTypes: {
    size: { control: "select", options: ["default", "sm"] },
  },
} satisfies Meta<typeof Switch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Switch id="sw-alerts" />
      <Label htmlFor="sw-alerts">Enable alerts</Label>
    </div>
  ),
  play: async ({ canvas }) => {
    const toggle = canvas.getByRole("switch", { name: "Enable alerts" });
    await expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await expect(toggle).toBeChecked();
  },
};

export const SizesAndStates: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Switch id="sw-sm" size="sm" defaultChecked />
        <Label htmlFor="sw-sm">Small checked</Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="sw-default" defaultChecked />
        <Label htmlFor="sw-default">Default checked</Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="sw-disabled" disabled />
        <Label htmlFor="sw-disabled">Disabled</Label>
      </div>
    </div>
  ),
};
