import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "./native-select.js";

const meta = {
  title: "Components/NativeSelect",
  component: NativeSelect,
  argTypes: {
    size: { control: "select", options: ["default", "sm"] },
  },
} satisfies Meta<typeof NativeSelect>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <NativeSelect {...args} aria-label="Region" defaultValue="us-east">
      <NativeSelectOptGroup label="North America">
        <NativeSelectOption value="us-east">US East</NativeSelectOption>
        <NativeSelectOption value="us-west">US West</NativeSelectOption>
      </NativeSelectOptGroup>
      <NativeSelectOptGroup label="Europe">
        <NativeSelectOption value="eu-central">EU Central</NativeSelectOption>
      </NativeSelectOptGroup>
    </NativeSelect>
  ),
  play: async ({ canvas }) => {
    const select = canvas.getByRole("combobox", { name: "Region" });
    await userEvent.selectOptions(select, "eu-central");
    await expect(select).toHaveValue("eu-central");
  },
};

export const SizesAndStates: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <NativeSelect size="sm" aria-label="Small select" defaultValue="a">
        <NativeSelectOption value="a">Small</NativeSelectOption>
      </NativeSelect>
      <NativeSelect aria-label="Invalid select" aria-invalid="true" defaultValue="a">
        <NativeSelectOption value="a">Invalid</NativeSelectOption>
      </NativeSelect>
      <NativeSelect aria-label="Disabled select" disabled defaultValue="a">
        <NativeSelectOption value="a">Disabled</NativeSelectOption>
      </NativeSelect>
    </div>
  ),
};
