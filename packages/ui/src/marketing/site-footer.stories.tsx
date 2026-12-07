import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { StoryBrandLogo } from "../../.storybook/brand-slots.js";
import { SiteFooter } from "./site-footer.js";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Overview", href: "#overview" },
      { label: "Pricing", href: "#pricing" },
      { label: "Changelog", href: "#changelog" },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "Quickstart", href: "#quickstart" },
      { label: "API reference", href: "#api" },
      { label: "Status", href: "#status" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Blog", href: "#blog" },
      { label: "Compare", href: "#compare" },
      { label: "Security", href: "#security" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "#privacy" },
      { label: "Terms", href: "#terms" },
    ],
  },
];

const meta = {
  title: "Marketing/SiteFooter",
  component: SiteFooter,
  parameters: { layout: "fullscreen" },
  args: { columns },
} satisfies Meta<typeof SiteFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("contentinfo")).toBeVisible();
    await expect(canvas.getByRole("navigation", { name: "Footer" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Quickstart" })).toBeVisible();
  },
};

export const WithBrandAndBottom: Story = {
  args: {
    brand: <StoryBrandLogo />,
    tagline: "Fast, private tools built for teams that ship.",
    bottom: (
      <>
        <span>© 2026 Example Inc.</span>
        <span>All systems operational</span>
      </>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("© 2026 Example Inc.")).toBeVisible();
  },
};
