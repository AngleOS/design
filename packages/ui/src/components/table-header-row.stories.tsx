import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Button } from "./button.js";
import { StatusBadge } from "./status-badge.js";
import { TableHeaderRow, type TableHeaderColumnInput } from "./table-header-row.js";

const auditColumns: readonly TableHeaderColumnInput[] = [
  "Time",
  "Actor",
  "Action",
  "Target",
  "Detail",
];

const batchColumns: readonly TableHeaderColumnInput[] = [
  "Batch",
  "Status",
  { label: "Requests", align: "right" },
  { label: "Duration", align: "center" },
  { label: "Actions", srOnly: true },
];

const summaryColumns: readonly TableHeaderColumnInput[] = [
  { label: "Metric", srOnly: true },
  { label: "This month", align: "right" },
  { label: "All time", align: "right" },
];

const meta = {
  title: "Components/TableHeaderRow",
  component: TableHeaderRow,
  parameters: {
    layout: "padded",
  },
} satisfies Meta<typeof TableHeaderRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    columns: auditColumns,
  },
  render: (args) => (
    <div className="mx-auto w-full max-w-3xl min-w-0 overflow-x-auto">
      <table aria-label="Audit events" className="w-full caption-bottom text-sm">
        <TableHeaderRow {...args} />
        <tbody className="[&_tr:last-child]:border-0">
          <tr className="border-b border-border">
            <td className="p-2 whitespace-nowrap text-muted-foreground">Mar 14, 09:12</td>
            <td className="p-2 whitespace-nowrap">ops@example.com</td>
            <td className="p-2 whitespace-nowrap">Updated policy</td>
            <td className="p-2 font-mono text-xs whitespace-nowrap">pol_48a2c</td>
            <td className="p-2">Enabled audit logging</td>
          </tr>
          <tr className="border-b border-border">
            <td className="p-2 whitespace-nowrap text-muted-foreground">Mar 13, 18:40</td>
            <td className="p-2 whitespace-nowrap">admin@example.com</td>
            <td className="p-2 whitespace-nowrap">Rotated key</td>
            <td className="p-2 font-mono text-xs whitespace-nowrap">key_91f0b</td>
            <td className="p-2">Replaced expiring secret</td>
          </tr>
        </tbody>
      </table>
    </div>
  ),
  play: async ({ canvas }) => {
    const headers = canvas.getAllByRole("columnheader");
    await expect(headers).toHaveLength(5);
    await expect(headers.map((h) => h.textContent)).toEqual([
      "Time",
      "Actor",
      "Action",
      "Target",
      "Detail",
    ]);
    for (const header of headers) {
      await expect(header).toHaveAttribute("scope", "col");
      await expect(header).toHaveAttribute("data-align", "left");
    }
  },
};

export const AlignedWithActionColumn: Story = {
  args: {
    columns: batchColumns,
  },
  render: (args) => (
    <div className="mx-auto w-full max-w-3xl min-w-0 overflow-x-auto">
      <table aria-label="Batch runs" className="w-full caption-bottom text-sm">
        <TableHeaderRow {...args} />
        <tbody className="[&_tr:last-child]:border-0">
          <tr className="border-b border-border">
            <td className="p-2 font-mono text-xs whitespace-nowrap">bch_01j8k2</td>
            <td className="p-2 whitespace-nowrap">
              <StatusBadge status="done">Completed</StatusBadge>
            </td>
            <td className="p-2 text-right tabular-nums whitespace-nowrap">1,240 / 1,240</td>
            <td className="p-2 text-center tabular-nums whitespace-nowrap">42 s</td>
            <td className="p-2 text-right whitespace-nowrap">
              <Button size="sm" variant="ghost">
                Inspect
              </Button>
            </td>
          </tr>
          <tr className="border-b border-border">
            <td className="p-2 font-mono text-xs whitespace-nowrap">bch_01j8k3</td>
            <td className="p-2 whitespace-nowrap">
              <StatusBadge status="running">Running</StatusBadge>
            </td>
            <td className="p-2 text-right tabular-nums whitespace-nowrap">312 / 800</td>
            <td className="p-2 text-center tabular-nums whitespace-nowrap">14 s</td>
            <td className="p-2 text-right whitespace-nowrap">
              <Button size="sm" variant="ghost">
                Cancel
              </Button>
            </td>
          </tr>
          <tr className="border-b border-border">
            <td className="p-2 font-mono text-xs whitespace-nowrap">bch_01j8k4</td>
            <td className="p-2 whitespace-nowrap">
              <StatusBadge status="failed">Failed</StatusBadge>
            </td>
            <td className="p-2 text-right tabular-nums whitespace-nowrap">98 / 500</td>
            <td className="p-2 text-center tabular-nums whitespace-nowrap">19 s</td>
            <td className="p-2 text-right whitespace-nowrap">
              <Button size="sm" variant="ghost">
                Retry
              </Button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  ),
  play: async ({ canvas }) => {
    const requests = canvas.getByRole("columnheader", { name: "Requests" });
    const duration = canvas.getByRole("columnheader", { name: "Duration" });
    const actions = canvas.getByRole("columnheader", { name: "Actions" });

    await expect(requests).toHaveAttribute("data-align", "right");
    await expect(duration).toHaveAttribute("data-align", "center");
    await expect(actions).toHaveAttribute("data-sr-only", "true");
    await expect(actions.querySelector(".sr-only")).toHaveTextContent("Actions");
  },
};

export const LeadingSrOnlyHeader: Story = {
  args: {
    columns: summaryColumns,
  },
  render: (args) => (
    <div className="mx-auto w-full max-w-md min-w-0 overflow-x-auto">
      <table aria-label="Usage summary" className="w-full caption-bottom text-sm">
        <TableHeaderRow {...args} />
        <tbody className="[&_tr:last-child]:border-0">
          <tr className="border-b border-border">
            <th scope="row" className="p-2 text-left font-normal whitespace-nowrap">
              Completed runs
            </th>
            <td className="p-2 text-right tabular-nums whitespace-nowrap">148</td>
            <td className="p-2 text-right tabular-nums whitespace-nowrap">2,904</td>
          </tr>
          <tr className="border-b border-border">
            <th scope="row" className="p-2 text-left font-normal whitespace-nowrap">
              Failed runs
            </th>
            <td className="p-2 text-right tabular-nums whitespace-nowrap">3</td>
            <td className="p-2 text-right tabular-nums whitespace-nowrap">41</td>
          </tr>
        </tbody>
      </table>
    </div>
  ),
  play: async ({ canvas }) => {
    const metric = canvas.getByRole("columnheader", { name: "Metric" });
    const thisMonth = canvas.getByRole("columnheader", { name: "This month" });
    const allTime = canvas.getByRole("columnheader", { name: "All time" });

    await expect(metric).toHaveAttribute("data-sr-only", "true");
    await expect(thisMonth).toHaveAttribute("data-align", "right");
    await expect(allTime).toHaveAttribute("data-align", "right");
  },
};
