import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { VStack } from "./stack.js";
import { Text } from "./text.js";

const meta = {
  title: "Layout/Text",
  component: Text,
  args: { children: "The quick brown fox jumps over the lazy dog" },
} satisfies Meta<typeof Text>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The six sizes, largest first: a page's title down to a group's label. */
export const Variants: Story = {
  render: (args) => (
    <VStack gap="sm">
      {(["title", "headline", "body", "callout", "footnote", "caption"] as const).map((variant) => (
        <Text key={variant} variant={variant} data-testid={variant}>
          {variant}: {args.children}
        </Text>
      ))}
    </VStack>
  ),
  play: async ({ canvas }) => {
    const size = (id: string) => Number.parseFloat(getComputedStyle(canvas.getByTestId(id)).fontSize);
    await expect(size("title")).toBeGreaterThan(size("headline"));
    await expect(size("headline")).toBeGreaterThan(size("body"));
    await expect(size("body")).toBeGreaterThan(size("footnote"));
  },
};

/** `default` keeps the colour around it; `muted` is for secondary text, `danger` for an error, `success` for a done state. */
export const Tones: Story = {
  render: (args) => (
    <VStack gap="xs">
      <Text>{args.children}</Text>
      <Text tone="muted">Updated 3 minutes ago</Text>
      <Text tone="danger" role="alert">
        Could not save changes. Try again.
      </Text>
      <Text tone="success">Changes saved</Text>
    </VStack>
  ),
};

/** `truncate`: one line, cut with an ellipsis. */
export const Truncated: Story = {
  args: { truncate: true, className: "max-w-48" },
  play: async ({ canvas }) => {
    const text = canvas.getByText(/quick brown fox/);
    await expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
    await expect(getComputedStyle(text).textOverflow).toBe("ellipsis");
  },
};
