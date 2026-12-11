// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Suggestion, Suggestions } from "./suggestion.js";

describe("Suggestions", () => {
  it("lists each suggestion as a button under its label", () => {
    render(
      <Suggestions label="Suggested prompts">
        <Suggestion suggestion="Plan my week" onClick={() => {}} />
        <Suggestion suggestion="Use up leeks" onClick={() => {}} />
      </Suggestions>,
    );
    const list = within(screen.getByRole("list", { name: "Suggested prompts" }));
    expect(list.getAllByRole("listitem")).toHaveLength(2);
    expect(list.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Plan my week",
      "Use up leeks",
    ]);
  });

  it("names a mode-backed suggestion with its mode prefix", async () => {
    const onClick = vi.fn();
    render(
      <Suggestions label="Suggested prompts">
        <Suggestion
          suggestion="Compare solar payback"
          mode={{ name: "Deep research", icon: <svg aria-hidden="true" /> }}
          onClick={onClick}
        />
      </Suggestions>,
    );
    const button = screen.getByRole("button", { name: "Deep research: Compare solar payback" });
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledWith("Compare solar payback");
  });

  it("links a suggestion with href to its page", () => {
    render(
      <Suggestions label="Recent chats">
        <Suggestion suggestion="Continue: trip to Porto" href="/chats/1" />
      </Suggestions>,
    );
    expect(screen.getByRole("link", { name: "Continue: trip to Porto" })).toHaveAttribute(
      "href",
      "/chats/1",
    );
  });

  it("renders as its child with asChild, the suggestion inside it", () => {
    render(
      <Suggestions label="Recent chats">
        <Suggestion suggestion="Continue: trip to Porto" asChild>
          <a href="/chats/1" data-router-link />
        </Suggestion>
      </Suggestions>,
    );
    const link = screen.getByRole("link", { name: "Continue: trip to Porto" });
    expect(link).toHaveAttribute("data-router-link");
    expect(link).toHaveAttribute("data-slot", "button");
  });
});
