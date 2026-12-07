import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { Label } from "./label.js";
import { RadioGroup, RadioGroupItem } from "./radio-group.js";

const meta = {
  title: "Components/RadioGroup",
  component: RadioGroup,
} satisfies Meta<typeof RadioGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <RadioGroup defaultValue="daily" aria-label="Digest frequency">
      <div className="flex items-center gap-2">
        <RadioGroupItem value="daily" id="rg-daily" />
        <Label htmlFor="rg-daily">Daily</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="weekly" id="rg-weekly" />
        <Label htmlFor="rg-weekly">Weekly</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="never" id="rg-never" disabled />
        <Label htmlFor="rg-never">Never (disabled)</Label>
      </div>
    </RadioGroup>
  ),
  play: async ({ canvas }) => {
    const weekly = canvas.getByRole("radio", { name: "Weekly" });
    await userEvent.click(weekly);
    await expect(weekly).toBeChecked();
  },
};
