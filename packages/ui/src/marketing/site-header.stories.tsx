import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { StoryBrandLogo } from "../../.storybook/brand-slots.js";
import { Button } from "../components/button.js";
import { SiteHeader } from "./site-header.js";

const navLinks = [
  { label: "Features", href: "#features" },
  { label: "Developers", href: "#developers", current: true },
  { label: "Pricing", href: "#pricing" },
  { label: "Docs", href: "#docs" },
  { label: "Blog", href: "#blog" },
];

const meta = {
  title: "Marketing/SiteHeader",
  component: SiteHeader,
  parameters: { layout: "fullscreen" },
  args: {
    brand: <StoryBrandLogo />,
    links: navLinks,
  },
} satisfies Meta<typeof SiteHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("banner")).toBeVisible();
    await expect(canvas.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Developers" })).toHaveAttribute("aria-current", "page");
  },
};

export const WithActions: Story = {
  args: {
    bordered: true,
    actions: (
      <>
        <Button asChild variant="ghost" size="sm">
          <a href="#sign-in">Sign in</a>
        </Button>
        <Button asChild size="sm">
          <a href="#start">Get started</a>
        </Button>
      </>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Get started" })).toBeVisible();
  },
};
