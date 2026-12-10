import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import {
  InlineCitationCard,
  InlineCitationCardBody,
  InlineCitationCardTrigger,
  InlineCitationLink,
  InlineCitationPageCard,
  InlineCitationQuote,
  InlineCitationSource,
} from "./inline-citation.js";

const meta = {
  title: "AI/InlineCitation",
  decorators: [
    (Story) => (
      <div className="w-full max-w-xl text-sm leading-relaxed">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// A reply's text with a chip after each claim: a plain link, a page with a card, and a file passage.
export const InText: Story = {
  render: () => (
    <p>
      Air-source heat pumps keep working well below freezing
      <InlineCitationLink href="https://energy.example/heat-pumps" label="Source 1: energy.example">
        energy.example
      </InlineCitationLink>
      , though their efficiency falls as it gets colder
      <InlineCitationPageCard
        href="https://weather.example/winter"
        label="Source 2: weather.example"
        site="weather.example"
        title="Winter temperature records"
        snippet="The coldest week of the last decade averaged −14 °C."
      />
      . Your own bills rose by a third last winter
      <InlineCitationCard>
        <InlineCitationCardTrigger label="Source 3: bills.pdf, page 2">bills.pdf</InlineCitationCardTrigger>
        <InlineCitationCardBody title="bills.pdf">
          <InlineCitationSource title="bills.pdf" description="page 2" />
          <InlineCitationQuote>January: 212 kWh. February: 284 kWh.</InlineCitationQuote>
        </InlineCitationCardBody>
      </InlineCitationCard>
      .
    </p>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Source 1: energy.example" })).toHaveAttribute("target", "_blank");
    await userEvent.click(canvas.getByRole("button", { name: "Source 3: bills.pdf, page 2" }));
    const body = within(document.body);
    await waitFor(() => expect(body.getByRole("dialog", { name: "bills.pdf" })).toBeVisible());
    await expect(body.getByText("January: 212 kWh. February: 284 kWh.")).toBeVisible();
  },
};
