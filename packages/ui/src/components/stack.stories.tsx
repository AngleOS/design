import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import type * as React from "react";
import { Button } from "./button.js";
import { HStack, Spacer, Stack, VStack, Wrap } from "./stack.js";
import { Text } from "./text.js";

/** A labelled block, so the gaps between children show. */
function Tile({ children }: { children: React.ReactNode }) {
  return (
    <Text as="div" variant="callout" className="rounded-md border border-border bg-card px-3 py-2">
      {children}
    </Text>
  );
}

const meta = {
  title: "Layout/Stack",
  component: Stack,
  args: { gap: "md" },
} satisfies Meta<typeof Stack>;
export default meta;
type Story = StoryObj<typeof meta>;

/** `VStack`: children in a column, `gap` apart, each as wide as the stack. */
export const Vertical: Story = {
  render: (args) => (
    <VStack {...args} data-testid="stack">
      <Tile>Name</Tile>
      <Tile>Email</Tile>
      <Tile>Role</Tile>
    </VStack>
  ),
  play: async ({ canvas }) => {
    const [first, second] = Array.from(canvas.getByTestId("stack").children);
    if (!first || !second) throw new Error("two children");
    await expect(second.getBoundingClientRect().top - first.getBoundingClientRect().bottom).toBe(16);
  },
};

/** `HStack` with a `Spacer`: a toolbar whose last button sits at the far end. */
export const Horizontal: Story = {
  args: { gap: "xs" },
  render: (args) => (
    <HStack {...args} padding="xs" data-testid="row" className="w-96 rounded-lg border border-border">
      <Button variant="outline">Bold</Button>
      <Button variant="outline">Italic</Button>
      <Spacer />
      <Button>Publish</Button>
    </HStack>
  ),
  play: async ({ canvas }) => {
    const row = canvas.getByTestId("row").getBoundingClientRect();
    const publish = canvas.getByRole("button", { name: "Publish" }).getBoundingClientRect();
    await expect(Math.round(row.right - publish.right)).toBe(9); // the 8 px padding and the 1 px border
    const italic = canvas.getByRole("button", { name: "Italic" }).getBoundingClientRect();
    await expect(publish.left - italic.right).toBeGreaterThan(100); // the Spacer takes the room left over
  },
};

/** `direction` per breakpoint: a column on a phone, a row from `md` up (this canvas is wider than `md`). */
export const Responsive: Story = {
  render: () => (
    <Stack direction={{ base: "column", md: "row" }} gap={{ base: "sm", md: "lg" }} data-testid="stack">
      <Tile>Plan</Tile>
      <Tile>Usage</Tile>
      <Tile>Invoices</Tile>
    </Stack>
  ),
  play: async ({ canvas }) => {
    const [first, second] = Array.from(canvas.getByTestId("stack").children);
    if (!first || !second) throw new Error("two children");
    await expect(second.getBoundingClientRect().left - first.getBoundingClientRect().right).toBe(24);
  },
};

/** `Wrap`: a row that breaks onto more lines when it runs out of room. */
export const Wrapping: Story = {
  render: () => (
    <Wrap as="ul" gap="xs" aria-label="Tags" className="max-w-64">
      {["design", "layout", "spacing", "tokens", "react", "server"].map((tag) => (
        <li key={tag}>
          <Tile>{tag}</Tile>
        </li>
      ))}
    </Wrap>
  ),
  play: async ({ canvas }) => {
    const items = canvas.getAllByRole("listitem").map((li) => li.getBoundingClientRect().top);
    await expect(new Set(items).size).toBeGreaterThan(1);
  },
};
