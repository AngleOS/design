// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  type ConfirmationDecision,
  ConfirmationRejected,
  ConfirmationRequest,
} from "./confirmation.js";

function confirmation(decision?: ConfirmationDecision) {
  return (
    <Confirmation label="Allow send?" decision={decision}>
      <ConfirmationRequest>mail wants to run send</ConfirmationRequest>
      <ConfirmationAccepted>Allowed</ConfirmationAccepted>
      <ConfirmationRejected>Denied</ConfirmationRejected>
      <ConfirmationActions>
        <ConfirmationAction>Allow once</ConfirmationAction>
      </ConfirmationActions>
    </Confirmation>
  );
}

describe("Confirmation", () => {
  it.each<{ decision?: ConfirmationDecision; shows: string; hides: string[] }>([
    { decision: undefined, shows: "mail wants to run send", hides: ["Allowed", "Denied"] },
    { decision: "allow", shows: "Allowed", hides: ["mail wants to run send", "Denied"] },
    { decision: "always", shows: "Allowed", hides: ["mail wants to run send", "Denied"] },
    { decision: "deny", shows: "Denied", hides: ["mail wants to run send", "Allowed"] },
  ])("decided $decision, it says $shows", ({ decision, shows, hides }) => {
    render(confirmation(decision));
    const region = screen.getByRole("region", { name: "Allow send?" });
    expect(region).toHaveAttribute("data-decision", decision ?? "requested");
    expect(screen.getByText(shows)).toBeInTheDocument();
    for (const text of hides) expect(screen.queryByText(text)).not.toBeInTheDocument();
  });

  it.each<{ decision?: ConfirmationDecision; asks: boolean }>([
    { decision: undefined, asks: true },
    { decision: "allow", asks: false },
    { decision: "deny", asks: false },
  ])("decided $decision, it offers its actions: $asks", ({ decision, asks }) => {
    render(confirmation(decision));
    expect(screen.queryByRole("button", { name: "Allow once" }) !== null).toBe(asks);
  });
});
