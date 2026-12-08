import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { WelcomeSections } from "./welcome.js";

// Embedded in Welcome.mdx, so not in the sidebar (`!dev`); still tested, its colour contrast under every theme.
const meta = {
  title: "Welcome sections",
  component: WelcomeSections,
  tags: ["!dev"],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof WelcomeSections>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Sections: Story = {
  play: async ({ canvas }) => {
    for (const [name, story] of [
      ["Foundations", "foundations-colour--guidelines"],
      ["Components", "components-button--default"],
      ["Blocks", "marketing-hero--default"],
    ]) {
      await expect(canvas.getByRole("link", { name })).toHaveAttribute("href", `./?path=/story/${story}`);
    }
  },
};
