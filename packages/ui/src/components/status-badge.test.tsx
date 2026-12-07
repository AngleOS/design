import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PlanBadge, type Status, StatusBadge } from "./status-badge.js";

describe("StatusBadge", () => {
  it.each<[Status, boolean]>([
    ["failed", true],
    ["attention", true],
    ["running", true],
    ["done", true],
    ["neutral", false],
  ])("says %s in its text, with an icon a screen reader skips: %s", (status, icon) => {
    const { container } = render(<StatusBadge status={status}>State</StatusBadge>);
    const badge = screen.getByText("State");
    expect(badge).toHaveAttribute("data-status", status);
    const svg = container.querySelector("svg");
    if (icon) expect(svg).toHaveAttribute("aria-hidden", "true");
    else expect(svg).toBeNull();
  });

  it("tells failed and needs attention apart by colour too", () => {
    render(
      <>
        <StatusBadge status="failed">Failed</StatusBadge>
        <StatusBadge status="attention">Expires soon</StatusBadge>
      </>,
    );
    expect(screen.getByText("Failed")).toHaveClass("text-destructive");
    expect(screen.getByText("Expires soon")).toHaveClass("text-caution");
  });
});

describe("PlanBadge", () => {
  it("reads as the plan a locked thing needs", () => {
    render(<PlanBadge plan="Plus" />);
    expect(screen.getByText("Plus")).toHaveTextContent(/^needs Plus$/);
  });

  it("reads Locked when no plan on offer has it", () => {
    render(<PlanBadge plan="" />);
    expect(screen.getByText("Locked")).toHaveTextContent(/^Locked$/);
  });
});
