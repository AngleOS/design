import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ActiveTools } from "./active-tools.js";

describe("ActiveTools", () => {
  it("shows what is on, and takes off one that can be", async () => {
    const run = vi.fn();
    const onOff = vi.fn();
    render(
      <ActiveTools
        tools={[
          { id: "research", label: "Deep research", off: { label: "turn off", run } },
          { id: "skills", label: "2 skills" },
        ]}
        onOff={onOff}
      />,
    );

    expect(screen.getByRole("list", { name: "Active tools" }).children).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /2 skills/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Deep research: turn off" }));
    expect(run).toHaveBeenCalled();
    expect(onOff).toHaveBeenCalled();
  });

  it("is nothing while nothing is on", () => {
    const { container } = render(<ActiveTools tools={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
