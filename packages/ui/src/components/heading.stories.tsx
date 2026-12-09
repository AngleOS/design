import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Heading, HeadingLevelProvider } from "./heading.js";
import { VStack } from "./stack.js";
import { Text } from "./text.js";

const meta = {
  title: "Layout/Heading",
  component: Heading,
  args: { children: "Billing" },
} satisfies Meta<typeof Heading>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Outside any page or section: an `h2`, at the `headline` size. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Billing" }).tagName).toBe("H2");
  },
};

/**
 * Each level comes from where the heading sits: a page provides level 1, each section one below its parent's. Here
 * `HeadingLevelProvider` stands in for the Page and Section that set it.
 */
export const Nested: Story = {
  render: () => (
    <HeadingLevelProvider level={1}>
      <VStack gap="lg">
        <Heading>Settings</Heading>
        <HeadingLevelProvider>
          <VStack as="section" gap="sm">
            <Heading>Billing</Heading>
            <Text tone="muted">Your plan, payment method and invoices.</Text>
            <HeadingLevelProvider>
              <VStack as="section" gap="xs">
                <Heading>Invoices</Heading>
                <Text tone="muted">Sent on the first of every month.</Text>
              </VStack>
            </HeadingLevelProvider>
          </VStack>
        </HeadingLevelProvider>
      </VStack>
    </HeadingLevelProvider>
  ),
  play: async ({ canvas }) => {
    const levels = canvas.getAllByRole("heading").map((h) => `${h.tagName} ${h.textContent}`);
    await expect(levels).toEqual(["H1 Settings", "H2 Billing", "H3 Invoices"]);
  },
};

/** `variant` sets the size alone: a small heading keeps its place in the outline. */
export const Sized: Story = {
  args: { variant: "caption", tone: "muted" },
  play: async ({ canvas }) => {
    const heading = canvas.getByRole("heading", { name: "Billing" });
    await expect(heading.tagName).toBe("H2");
    await expect(heading).toHaveClass("text-xs");
  },
};
