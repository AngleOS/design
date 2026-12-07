import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button.js";
import { Input } from "./input.js";
import { Label } from "./label.js";
import { ResponsiveDialog } from "./responsive-dialog.js";

const meta = {
  title: "Components/ResponsiveDialog",
  component: ResponsiveDialog,
  args: {
    title: "Rename project",
  },
} satisfies Meta<typeof ResponsiveDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <ResponsiveDialog
      trigger={<Button variant="outline">Rename</Button>}
      title="Rename project"
      description="All existing items keep their links."
      footer={<Button type="button">Save</Button>}
      className="sm:max-w-md"
    >
      <div className="grid gap-2">
        <Label htmlFor="rd-name">Project name</Label>
        <Input id="rd-name" defaultValue="Design system" />
      </div>
    </ResponsiveDialog>
  ),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Rename" }));
    const body = within(document.body);
    await waitFor(() => expect(body.getByRole("dialog", { name: "Rename project" })).toBeVisible());
    await expect(body.getByLabelText("Project name")).toHaveValue("Design system");
  },
};
