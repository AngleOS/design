// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Globe } from "lucide-react";
import { describe, expect, it } from "vitest";
import {
  ToolCall,
  ToolCallContent,
  ToolCallHeader,
  ToolCallInput,
  ToolCallOutput,
  type ToolState,
} from "./tool-call.js";

function call(state: ToolState, title: string, stateLabel?: string | null) {
  return (
    <ToolCall>
      <ToolCallHeader icon={Globe} title={title} state={state} stateLabel={stateLabel} />
      <ToolCallContent>
        <ToolCallInput title="Python" language="python">
          print(2 + 2)
        </ToolCallInput>
        <ToolCallOutput truncated>{"4\n"}</ToolCallOutput>
      </ToolCallContent>
    </ToolCall>
  );
}

describe("ToolCall", () => {
  it("folds its input and output away until opened", async () => {
    render(call("done", "Ran Python"));
    expect(screen.queryByText("print(2 + 2)")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Ran Python" }));

    expect(screen.getByText("Python")).toBeInTheDocument();
    expect(document.querySelector('code[data-language="python"]')).toHaveTextContent(
      "print(2 + 2)",
    );
    expect(screen.getByText("Output (cut short)")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("folds a long output under a button that shows all of it", async () => {
    const lines = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n");
    render(<ToolCallOutput>{`${lines}\n`}</ToolCallOutput>);
    const more = screen.getByRole("button", { name: "Show all 30 lines" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(/line 30/)).toBeInTheDocument();

    await userEvent.click(more);

    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "Show less" }));
    expect(screen.getByRole("button", { name: "Show all 30 lines" })).toBeInTheDocument();
  });

  it("shows a short output whole", () => {
    render(<ToolCallOutput>{"1\n2\n3"}</ToolCallOutput>);
    expect(screen.queryByRole("button", { name: /Show/ })).not.toBeInTheDocument();
  });

  it("says on its line that the call failed", () => {
    render(call("error", "Ran Python"));

    expect(screen.getByRole("button", { name: "Ran Python, failed" })).toHaveAttribute(
      "data-tool-state",
      "error",
    );
  });

  it("drops the default state label when stateLabel is null or blank", () => {
    const { rerender } = render(call("error", "Python failed", null));

    const trigger = screen.getByRole("button", { name: "Python failed" });
    expect(trigger).toHaveAttribute("data-tool-state", "error");
    expect(trigger.querySelector(".text-destructive")).toBeInTheDocument();

    rerender(call("error", "Couldn't search your chats for “garden”", "   "));
    expect(
      screen.getByRole("button", { name: "Couldn't search your chats for “garden”" }),
    ).toHaveAttribute("data-tool-state", "error");
  });

  it("announces a custom stateLabel when given", () => {
    const { rerender } = render(call("error", "Read energy.example/report", "timed out"));
    expect(
      screen.getByRole("button", { name: "Read energy.example/report, timed out" }),
    ).toHaveAttribute("data-tool-state", "error");

    rerender(call("running", "Searching the web", "in progress"));
    expect(
      screen.getByRole("button", { name: "Searching the web, in progress" }),
    ).toHaveAttribute("data-tool-state", "running");
  });
});
