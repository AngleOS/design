import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent } from "storybook/test";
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
  play: async ({ canvas }) => {
    onSave.mockClear();
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await expect(onSave).toHaveBeenCalledOnce();
    await expect(canvas.getByRole("status")).toHaveTextContent("Saved just now");
  },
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
