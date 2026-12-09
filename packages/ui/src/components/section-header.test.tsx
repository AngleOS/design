// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SectionCard } from "./section-card.js";
import { GroupLabel, SectionHeader } from "./section-header.js";

describe("SectionHeader", () => {
  it("titles a section under the page's h1, with its description and actions", () => {
    render(
      <SectionHeader
        id="cohort"
        title="Beta cohort"
        description="All time."
        actions={<button type="button">Export</button>}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Beta cohort" })).toHaveAttribute("id", "cohort");
    expect(screen.getByText("All time.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
  });
});

describe("GroupLabel", () => {
  it("is an h2 by default and an h3 below one", () => {
    render(
      <>
        <GroupLabel>API</GroupLabel>
        <GroupLabel level={3}>Team</GroupLabel>
      </>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "API" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Team" })).toBeInTheDocument();
  });
});

describe("SectionCard", () => {
  it("holds a section under its h2 and description", () => {
    render(
      <SectionCard title="Profile" description="Signed in as ada@example.com">
        <p>Fields</p>
      </SectionCard>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Profile" })).toBeInTheDocument();
    expect(screen.getByText("Signed in as ada@example.com")).toBeInTheDocument();
    expect(screen.getByText("Fields")).toBeInTheDocument();
  });

  it("renders without a repeated h2 when title is omitted", () => {
    render(
      <SectionCard description="What the assistant remembers about you.">
        <p>Memories</p>
      </SectionCard>,
    );

    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.getByText("What the assistant remembers about you.")).toBeInTheDocument();
    expect(screen.getByText("Memories")).toBeInTheDocument();
  });
});
