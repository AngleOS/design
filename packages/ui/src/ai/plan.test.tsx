// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Telescope } from "lucide-react";
import { describe, expect, it } from "vitest";
import { Plan, PlanContent, PlanDescription, PlanTrigger } from "./plan.js";

function plan(streaming: boolean) {
  return (
    <Plan open={streaming}>
      <PlanTrigger icon={Telescope} title="Researching, round 1…" streaming={streaming} />
      <PlanContent>
        <PlanDescription>Do heat pumps work in the cold?</PlanDescription>
        <p>Round 1</p>
      </PlanContent>
    </Plan>
  );
}

describe("Plan", () => {
  it("shows its steps until folded away", async () => {
    render(plan(true));
    expect(screen.getByText("Do heat pumps work in the cold?")).toBeInTheDocument();
    expect(screen.getByText("Round 1")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Researching, round 1…" }));

    expect(screen.queryByText("Round 1")).not.toBeInTheDocument();
  });

  it("folds its steps away once it has run, until they are opened again", async () => {
    const { rerender } = render(plan(true));
    expect(screen.getByText("Round 1")).toBeInTheDocument();

    rerender(plan(false));
    expect(screen.queryByText("Round 1")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Researching, round 1…" }));
    expect(screen.getByText("Round 1")).toBeInTheDocument();
  });

  it("stays as its reader left it when it has run", async () => {
    const { rerender } = render(plan(true));
    const trigger = screen.getByRole("button", { name: "Researching, round 1…" });
    await userEvent.click(trigger);
    await userEvent.click(trigger);

    rerender(plan(false));

    expect(screen.getByText("Round 1")).toBeInTheDocument();
  });
});
