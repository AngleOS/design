import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import {
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  type ConfirmationDecision,
  ConfirmationRejected,
  ConfirmationRequest,
} from "./confirmation.js";

const meta = {
  title: "AI/Confirmation",
  decorators: [
    (Story) => (
      <div className="w-full max-w-xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Send({ initial }: { initial?: ConfirmationDecision }) {
  const [decision, setDecision] = useState(initial);
  return (
    <Confirmation label="Allow sending the email?" decision={decision}>
      <ConfirmationRequest>Mail wants to send “Dinner on Friday” to Sam.</ConfirmationRequest>
      <ConfirmationAccepted>Allowed. The email was sent.</ConfirmationAccepted>
      <ConfirmationRejected>Denied. Nothing was sent.</ConfirmationRejected>
      <ConfirmationActions>
        <ConfirmationAction variant="outline" onClick={() => setDecision("deny")}>
          Deny
        </ConfirmationAction>
        <ConfirmationAction variant="outline" onClick={() => setDecision("always")}>
          Always allow
        </ConfirmationAction>
        <ConfirmationAction onClick={() => setDecision("allow")}>Allow once</ConfirmationAction>
      </ConfirmationActions>
    </Confirmation>
  );
}

export const Requested: Story = {
  render: () => <Send />,
  play: async ({ canvas }) => {
    const region = canvas.getByRole("region", { name: "Allow sending the email?" });
    await userEvent.click(canvas.getByRole("button", { name: "Allow once" }));
    await expect(region).toHaveAttribute("data-decision", "allow");
    await expect(canvas.getByText("Allowed. The email was sent.")).toBeVisible();
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
  },
};

export const Denied: Story = {
  render: () => <Send initial="deny" />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Denied. Nothing was sent.")).toBeVisible();
  },
};
