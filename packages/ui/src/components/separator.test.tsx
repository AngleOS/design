import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Separator } from "./separator.js";

describe("Separator", () => {
  it("renders a 1 px hairline by default", () => {
    render(<Separator decorative={false} />);
    const sep = screen.getByRole("separator");
    expect(sep).toHaveAttribute("data-slot", "separator");
    expect(sep).toHaveAttribute("data-variant", "line");
    expect(sep).toHaveClass("bg-border", "data-horizontal:h-px");
    expect(sep).not.toHaveClass("bg-hatch");
  });

  it("renders a framed 45-degree diagonal hatch bar for variant='hatch'", () => {
    render(<Separator variant="hatch" decorative={false} className="w-24" />);
    const sep = screen.getByRole("separator");
    expect(sep).toHaveAttribute("data-variant", "hatch");
    expect(sep).toHaveClass("bg-hatch", "border-border", "data-horizontal:h-2", "data-horizontal:border-y", "w-24");
  });

  it("supports vertical orientation on variant='hatch'", () => {
    render(<Separator variant="hatch" orientation="vertical" decorative={false} />);
    const sep = screen.getByRole("separator");
    expect(sep).toHaveAttribute("data-orientation", "vertical");
    expect(sep).toHaveClass("bg-hatch", "data-vertical:w-2", "data-vertical:border-x");
  });
});
