// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef } from "react";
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
    const headingRef = createRef<HTMLHeadingElement>();
    render(
      <SectionCard description="What the assistant remembers about you." headingRef={headingRef}>
        <p>Memories</p>
      </SectionCard>,
    );

    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(headingRef.current).toBeNull();
    expect(screen.getByText("What the assistant remembers about you.")).toBeInTheDocument();
    expect(screen.getByText("Memories")).toBeInTheDocument();
  });

  it("omits tabIndex on the heading unless headingRef is given", () => {
    render(
      <SectionCard title="Profile">
        <p>Fields</p>
      </SectionCard>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Profile" })).not.toHaveAttribute("tabindex");
  });

  it("attaches headingRef with tabIndex -1 so the heading takes programmatic focus without becoming a tab stop", async () => {
    const user = userEvent.setup();
    const headingRef = createRef<HTMLHeadingElement>();
    render(
      <>
        <button type="button">Before</button>
        <SectionCard id="webhook" title="Webhook" description="POST events here." headingRef={headingRef}>
          <button type="button">Make a new URL</button>
        </SectionCard>
      </>,
    );

    const heading = screen.getByRole("heading", { level: 2, name: "Webhook" });
    expect(headingRef.current).toBe(heading);
    expect(heading).toHaveAttribute("tabindex", "-1");
    expect(heading.closest("[data-section-card]")).toHaveAttribute("id", "webhook");

    // Tabbing skips the heading: it is not a tab stop.
    await user.tab();
    expect(screen.getByRole("button", { name: "Before" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Make a new URL" })).toHaveFocus();

    // Programmatic focus lands on the heading, and the next Tab moves into the section.
    headingRef.current?.focus();
    expect(heading).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Make a new URL" })).toHaveFocus();
  });

  it("supports a callback headingRef", () => {
    let node: HTMLHeadingElement | null = null;
    render(
      <SectionCard
        title="Webhook"
        headingRef={(el) => {
          node = el;
        }}
      >
        <p>Body</p>
      </SectionCard>,
    );

    const heading = screen.getByRole("heading", { level: 2, name: "Webhook" });
    expect(node).toBe(heading);
    expect(heading).toHaveAttribute("tabindex", "-1");
  });
});
