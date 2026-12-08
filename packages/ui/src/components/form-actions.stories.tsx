import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { Button } from "./button.js";
import { FormActions } from "./form-actions.js";

const meta = {
  title: "Components/FormActions",
  component: FormActions,
  args: { children: null },
} satisfies Meta<typeof FormActions>;
export default meta;
type Story = StoryObj<typeof meta>;

const onSave = fn();

export const Default: Story = {
  render: () => (
    <FormActions status="Saved just now">
      <Button onClick={onSave}>Save</Button>
      <Button variant="outline">Cancel</Button>
    </FormActions>
  ),
};

export const WithError: Story = {
  render: () => (
    <FormActions error="Could not save changes. Try again.">
      <Button>Retry</Button>
      <Button variant="outline">Cancel</Button>
    </FormActions>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent("Could not save changes.");
  },
};
