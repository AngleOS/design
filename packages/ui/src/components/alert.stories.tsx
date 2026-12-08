import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import { fn } from "storybook/test";
import { Alert, AlertDescription, AlertTitle } from "./alert.js";

const meta = {
  title: "Components/Alert",
  component: Alert,
  argTypes: {
    variant: { control: "select", options: ["info", "caution", "destructive"] },
  },
} satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Variants: Story = {
  render: () => (
    <div className="flex w-96 flex-col gap-3">
      <Alert variant="info">
        <Info aria-hidden />
        <AlertTitle>Passkey recommended</AlertTitle>
        <AlertDescription>Sign in faster with a device passkey.</AlertDescription>
      </Alert>
      <Alert variant="caution" role="status">
        <TriangleAlert aria-hidden />
        <AlertTitle>Credits running low</AlertTitle>
        <AlertDescription>At the current rate, credits last about 8 hours.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <CircleAlert aria-hidden />
        <AlertTitle>Usage paused</AlertTitle>
        <AlertDescription>Your team reached its monthly budget limit.</AlertDescription>
      </Alert>
    </div>
  ),
};

export const Dismissible: Story = {
  args: {
    variant: "caution",
    onDismiss: fn(),
  },
  render: (args) => (
    <Alert {...args} className="w-96">
      <TriangleAlert aria-hidden />
      <AlertTitle>Preview unavailable</AlertTitle>
      <AlertDescription>Retry once the build completes.</AlertDescription>
    </Alert>
  ),
};
