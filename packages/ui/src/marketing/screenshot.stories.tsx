import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { storyMockScreenshots } from "../../.storybook/brand-slots.js";
import { Screenshot } from "./screenshot.js";

const meta = {
  title: "Marketing/Screenshot",
  component: Screenshot,
  parameters: { layout: "padded" },
  args: {
    desktop: { src: storyMockScreenshots.desktop, width: 1440, height: 900 },
    mobile: { src: storyMockScreenshots.mobile, width: 390, height: 844 },
    alt: "Workspace overview showing sidebar navigation and main canvas",
    caption: "Adaptive desktop and mobile product captures.",
  },
} satisfies Meta<typeof Screenshot>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    const img = canvas.getByRole("img", { name: /Workspace overview/ });
    await expect(img).toBeVisible();
    await expect(canvas.getByText("Adaptive desktop and mobile product captures.")).toBeVisible();
  },
};
