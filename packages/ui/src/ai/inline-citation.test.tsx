// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  InlineCitationCard,
  InlineCitationCardBody,
  InlineCitationCardTrigger,
  InlineCitationLink,
  InlineCitationQuote,
  InlineCitationSource,
} from "./inline-citation.js";

describe("InlineCitation", () => {
  it("links a web page's chip to the page in a new tab", () => {
    render(
      <InlineCitationLink href="https://lisbon.example/a" label="Source 1: lisbon.example">
        lisbon.example
      </InlineCitationLink>,
    );

    const chip = screen.getByRole("link", { name: "Source 1: lisbon.example" });
    expect(chip).toHaveAttribute("href", "https://lisbon.example/a");
    expect(chip).toHaveAttribute("target", "_blank");
  });

  it("opens a file passage's card on a tap", async () => {
    render(
      <InlineCitationCard>
        <InlineCitationCardTrigger label="Source 1: report.pdf, page 3">
          report.pdf
        </InlineCitationCardTrigger>
        <InlineCitationCardBody title="report.pdf">
          <InlineCitationSource title="report.pdf" description="page 3" />
          <InlineCitationQuote>Revenue grew by a third.</InlineCitationQuote>
        </InlineCitationCardBody>
      </InlineCitationCard>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Source 1: report.pdf, page 3" }));

    const card = await screen.findByRole("dialog", { name: "report.pdf" });
    expect(card).toHaveTextContent("page 3");
    expect(card).toHaveTextContent("Revenue grew by a third.");
  });
});
