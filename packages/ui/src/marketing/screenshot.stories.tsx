import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Screenshot } from "./screenshot.js";

const mockDesktop =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900"><rect width="1440" height="900" fill="#18181b"/><rect x="48" y="48" width="280" height="804" rx="16" fill="#27272a"/><rect x="360" y="48" width="1032" height="120" rx="16" fill="#27272a"/><rect x="360" y="200" width="1032" height="652" rx="16" fill="#27272a"/></svg>`,
  );

const mockMobile =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 844"><rect width="390" height="844" fill="#18181b"/><rect x="20" y="32" width="350" height="90" rx="16" fill="#27272a"/><rect x="20" y="144" width="350" height="668" rx="16" fill="#27272a"/></svg>`,
  );

const meta = {
  title: "Marketing/Screenshot",
  component: Screenshot,
  parameters: { layout: "padded" },
  args: {
    desktop: { src: mockDesktop, width: 1440, height: 900 },
    mobile: { src: mockMobile, width: 390, height: 844 },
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
