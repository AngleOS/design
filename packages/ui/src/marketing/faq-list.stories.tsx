import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { FaqList } from "./faq-list.js";

const faqs = [
  {
    question: "How does billing work?",
    answer: "Each plan includes a monthly quota. Past it, requests return HTTP 429 until the next billing date or until you raise your spend limit.",
    more: { label: "Read billing docs", href: "#billing" },
  },
  {
    question: "Do you retain request payloads?",
    answer: "No. Prompts and responses stay in worker memory and are cleared when the response stream closes.",
  },
  {
    question: "Can we switch plans later?",
    answer: "Yes. Upgrades take effect immediately and downgrades apply on your next billing date.",
  },
];

const meta = {
  title: "Marketing/FaqList",
  component: FaqList,
  parameters: { layout: "padded" },
  args: { items: faqs },
} satisfies Meta<typeof FaqList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    const summary = canvas.getByText("How does billing work?");
    const details = summary.closest("details");
    await expect(details).not.toHaveAttribute("open");
    await userEvent.click(summary);
    await expect(details).toHaveAttribute("open");
    await expect(canvas.getByRole("link", { name: "Read billing docs" })).toBeVisible();
  },
};

export const FirstItemOpen: Story = {
  args: { defaultOpen: 0 },
  play: async ({ canvas }) => {
    const details = canvas.getByText("How does billing work?").closest("details");
    await expect(details).toHaveAttribute("open");
  },
};
