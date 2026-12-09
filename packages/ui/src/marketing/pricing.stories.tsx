import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Button } from "../components/button.js";
import { ComparisonTable, PricingGrid, type PricingPlan } from "./pricing.js";

const plans: PricingPlan[] = [
  {
    id: "starter",
    name: "Starter",
    summary: "One API key, in Frankfurt.",
    price: "$0",
    period: "/ month",
    note: "$5 of usage a month",
    features: ["60 requests a minute", "Llama 3.3 70B and Qwen 3 32B", "Forum support"],
    action: (
      <Button asChild variant="outline" className="w-full">
        <a href="#starter">Start free</a>
      </Button>
    ),
  },
  {
    id: "pro",
    name: "Pro",
    summary: "Up to ten keys, in Frankfurt or Dallas.",
    price: "$20",
    period: "/ month",
    badge: "Popular",
    highlight: true,
    note: "Usage billed per token",
    features: ["600 requests a minute", "Both regions", "Email support, weekdays 9–17 CET"],
    action: (
      <Button asChild className="w-full">
        <a href="#pro">Upgrade to Pro</a>
      </Button>
    ),
  },
  {
    id: "team",
    name: "Team",
    summary: "One invoice for every key in your organisation.",
    price: "$50",
    period: "/ seat / month",
    note: "Usage billed per token",
    features: ["SAML sign-in and an audit log", "Per-key spend limits", "A named engineer on Slack"],
    action: (
      <Button asChild variant="outline" className="w-full">
        <a href="#team">Email us about Team</a>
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
        { label: "Dallas region", cells: [false, true, true] },
        { label: "Frankfurt region", cells: [true, true, true] },
        { label: "SAML sign-in", cells: ["Not included", "Not included", "Included"] },
        { label: "Requests a minute", cells: ["60", "600", "6,000"] },
      ]}
    />
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("table", { name: "What each plan includes" })).toBeVisible();
    await expect(canvas.getByRole("rowheader", { name: "Dallas region" })).toBeVisible();
  },
};
