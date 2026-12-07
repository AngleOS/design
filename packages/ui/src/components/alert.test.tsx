import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { TriangleAlert } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { Alert, AlertDescription, AlertTitle } from "./alert.js";

describe("Alert", () => {
  it("is an alert with its title and description", () => {
    render(
      <Alert variant="destructive">
        <TriangleAlert aria-hidden />
        <AlertTitle>Usage is stopped</AlertTitle>
        <AlertDescription>Your team reached its monthly budget.</AlertDescription>
      </Alert>,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Usage is stoppedYour team reached its monthly budget.");
    expect(alert).toHaveAttribute("data-variant", "destructive");
  });

  it("is a status for a banner that would otherwise re-announce on every page", () => {
    render(
      <Alert variant="caution" role="status">
        <AlertDescription>Credits last about 8 hours.</AlertDescription>
      </Alert>,
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Credits last about 8 hours.");
  });

  it("is information unless it says otherwise", () => {
    render(<Alert>Add a passkey.</Alert>);

    expect(screen.getByRole("alert")).toHaveAttribute("data-variant", "info");
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  });

  it("renders a touch-sized dismiss button when onDismiss is given", async () => {
    const onDismiss = vi.fn();
    render(
      <Alert variant="destructive" onDismiss={onDismiss}>
        <TriangleAlert aria-hidden />
        <AlertDescription>Couldn't open the preview.</AlertDescription>
      </Alert>,
    );

    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    expect(dismiss).toHaveClass("pointer-coarse:min-h-11", "pointer-coarse:min-w-11");
    await userEvent.click(dismiss);
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
