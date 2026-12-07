import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Step, Steps } from "./steps.js";

const meta = {
  title: "Docs/Steps",
  component: Steps,
  parameters: { layout: "padded" },
} satisfies Meta<typeof Steps>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="max-w-2xl">
      <Steps>
        <Step title="Install the package" headingAs="h2">
          Add the UI package and its base stylesheet to your workspace.
        </Step>
        <Step title="Import a theme" headingAs="h2">
          Load either the neutral theme or your own brand token stylesheet.
        </Step>
        <Step title="Compose your pages" headingAs="h2">
          Pass your brand logo and artwork into the marketing and docs blocks through slots.
        </Step>
      </Steps>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
    await expect(canvas.getByRole("heading", { name: "Import a theme" })).toBeVisible();
  },
};
