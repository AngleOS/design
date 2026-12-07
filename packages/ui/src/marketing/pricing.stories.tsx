import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Button } from "../components/button.js";
import { ComparisonTable, PricingGrid, type PricingPlan } from "./pricing.js";

const plans: PricingPlan[] = [
  {
    id: "starter",
    name: "Starter",
    summary: "For individuals evaluating the platform.",
    price: "$0",
    period: "/ month",
    note: "Standard daily quota",
    features: ["Core web workspace", "Community support", "Export anytime"],
    action: (
      <Button asChild variant="outline" className="w-full">
        <a href="#starter">Start free</a>
      </Button>
    ),
  },
  {
    id: "pro",
    name: "Pro",
    summary: "For builders shipping every day.",
    price: "$20",
    period: "/ month",
    badge: "Popular",
    highlight: true,
    note: "5× Starter usage",
    features: ["Priority routing", "Desktop & mobile sync", "API access included"],
    action: (
      <Button asChild className="w-full">
        <a href="#pro">Upgrade to Pro</a>
      </Button>
    ),
  },
  {
    id: "team",
    name: "Team",
    summary: "Shared billing and access controls.",
    price: "$50",
    period: "/ seat / month",
    note: "20× Starter usage",
    features: ["SSO & audit logs", "Dedicated support", "Custom retention policies"],
    action: (
      <Button asChild variant="outline" className="w-full">
        <a href="#team">Contact sales</a>
      </Button>
    ),
  },
];

const meta = {
  title: "Marketing/Pricing",
  component: PricingGrid,
  parameters: { layout: "padded" },
  args: { plans, headingAs: "h2" },
} satisfies Meta<typeof PricingGrid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plans: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Pro" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Upgrade to Pro" })).toBeVisible();
  },
};

export const FeatureComparison: Story = {
  render: () => (
    <ComparisonTable
      caption="What each plan includes"
      columns={[
        { id: "starter", label: "Starter" },
        { id: "pro", label: "Pro", highlight: true },
        { id: "team", label: "Team" },
      ]}
      rows={[
        { label: "Web workspace", cells: [true, true, true] },
        { label: "Desktop & mobile sync", cells: [false, true, true] },
        { label: "SSO & audit logs", cells: ["Not included", "Not included", "Included"] },
        { label: "Usage allowance", cells: ["1×", "5×", "20×"] },
      ]}
    />
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("table", { name: "What each plan includes" })).toBeVisible();
    await expect(canvas.getByRole("rowheader", { name: "Desktop & mobile sync" })).toBeVisible();
  },
};
