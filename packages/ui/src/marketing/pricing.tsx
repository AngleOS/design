import { Check, Minus } from "lucide-react";
import type * as React from "react";
import { Grid } from "../components/grid.js";
import { HStack, VStack } from "../components/stack.js";
import { Text } from "../components/text.js";
import type { Columns } from "../lib/layout-classes.js";
import type { Responsive } from "../lib/space.js";
import { cn } from "../lib/utils.js";

export interface PricingPlan {
  id: string;
  name: string;
  summary?: React.ReactNode;
  /** Primary price text, e.g. `"$20"`, `"Free"`, `"Custom"`. */
  price: React.ReactNode;
  /** Billing period rendered beside `price`, e.g. `"/ month"`. */
  period?: React.ReactNode;
  /** Optional pill badge in the card header (e.g. `"Recommended"`). */
  badge?: React.ReactNode;
  /** Visually emphasizes the card with the theme's primary border. */
  highlight?: boolean;
  /** Short plan limit or usage summary rendered below the price. */
  note?: React.ReactNode;
  /** Included features list. */
  features?: readonly React.ReactNode[];
  /** CTA button or link slot at the bottom of the card. */
  action?: React.ReactNode;
}

export interface PricingCardProps extends React.ComponentProps<"section"> {
  plan: PricingPlan;
  headingAs?: "h2" | "h3";
}

export function PricingCard({ plan, headingAs: Heading = "h3", className, ...props }: PricingCardProps) {
  const headingId = `plan-${plan.id}`;
  return (
    <VStack
      as="section"
      data-slot="pricing-card"
      data-highlighted={plan.highlight || undefined}
      aria-labelledby={headingId}
      justify="between"
      gap="lg"
      padding="lg"
      className={cn(
        "h-full rounded-xl border bg-card text-card-foreground",
        plan.highlight ? "border-primary ring-1 ring-primary" : "border-border",
        className,
      )}
      {...props}
    >
      <VStack gap="md">
        <VStack gap="xs">
          <HStack justify="between" gap="xs">
            <Heading id={headingId} className="text-lg font-semibold tracking-tight text-card-foreground">
              {plan.name}
            </Heading>
            {plan.badge && (
              <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                {plan.badge}
              </span>
            )}
          </HStack>
          {plan.summary && <Text tone="muted">{plan.summary}</Text>}
        </VStack>
        <HStack align="baseline" gap="xs">
          <span className="text-3xl font-semibold tracking-tight text-card-foreground">{plan.price}</span>
          {plan.period && (
            <Text as="span" tone="muted">
              {plan.period}
            </Text>
          )}
        </HStack>
        {plan.note && <Text>{plan.note}</Text>}
        {plan.features && plan.features.length > 0 && (
          <VStack as="ul" gap="xs" className="text-sm text-muted-foreground">
            {plan.features.map((feature, index) => (
              <HStack as="li" key={typeof feature === "string" ? feature : index} align="start" gap="xs">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{feature}</span>
              </HStack>
            ))}
          </VStack>
        )}
      </VStack>
      {plan.action && <div className="pt-2">{plan.action}</div>}
    </VStack>
  );
}

export interface PricingGridProps extends React.ComponentProps<"div"> {
  plans: readonly PricingPlan[];
  headingAs?: "h2" | "h3";
}

const columnsForPlans = (count: number): Responsive<Columns> => {
  if (count <= 1) return 1;
  if (count === 2) return { base: 1, sm: 2 };
  if (count === 3) return { base: 1, sm: 3 };
  return { base: 1, sm: 2, lg: 4 };
};

export function PricingGrid({ plans, headingAs = "h3", className, ...props }: PricingGridProps) {
  return (
    <Grid
      data-slot="pricing-grid"
      columns={columnsForPlans(plans.length)}
      gap="md"
      className={cn(plans.length <= 1 && "max-w-md", className)}
      {...props}
    >
      {plans.map((plan) => (
        <PricingCard key={plan.id} plan={plan} headingAs={headingAs} />
      ))}
    </Grid>
  );
}

export interface ComparisonColumn {
  id: string;
  label: React.ReactNode;
  highlight?: boolean;
}

export interface ComparisonRow {
  id?: string;
  label: React.ReactNode;
  /** Cell values matching `columns` order; booleans render accessible check/minus indicators. */
  cells: readonly (React.ReactNode | boolean)[];
}

export interface ComparisonTableProps extends React.ComponentProps<"div"> {
  /** Accessible table caption describing what is being compared. */
  caption: string;
  /** Show the caption visibly above the table (defaults to screen-reader-only). */
  showCaption?: boolean;
  /** Header text for the row-label column (defaults to visually hidden `"Feature"`). */
  rowHeaderLabel?: string;
  columns: readonly ComparisonColumn[];
  rows: readonly ComparisonRow[];
  /** String cell values rendered in muted text (defaults to `["Not included", "—", "No"]`). */
  mutedValues?: readonly string[];
}

const DEFAULT_MUTED = ["Not included", "—", "No"];

export function ComparisonTable({
  caption,
  showCaption = false,
  rowHeaderLabel,
  columns,
  rows,
  mutedValues = DEFAULT_MUTED,
  className,
  ...props
}: ComparisonTableProps) {
  const muted = new Set(mutedValues);
  return (
    <div
      data-slot="comparison-table"
      className={cn("overflow-x-auto rounded-xl border border-border bg-card text-card-foreground", className)}
      {...props}
    >
      <table className="w-full border-collapse text-sm">
        <caption className={showCaption ? "px-4 py-3 text-left font-medium text-card-foreground" : "sr-only"}>
          {caption}
        </caption>
        <thead>
          <tr className="border-b border-border bg-muted/40">
            <th scope="col" className="px-4 py-3 text-left font-medium text-card-foreground">
              {rowHeaderLabel ?? <span className="sr-only">Feature</span>}
            </th>
            {columns.map((col) => (
              <th
                key={col.id}
                scope="col"
                className={cn(
                  "px-4 py-3 text-left font-medium text-card-foreground",
                  col.highlight && "border-b-2 border-b-primary",
                )}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, rowIndex) => (
            <tr key={row.id ?? (typeof row.label === "string" ? row.label : String(rowIndex))}>
              <th scope="row" className="px-4 py-3 text-left font-medium text-card-foreground">
                {row.label}
              </th>
              {row.cells.map((cell, colIndex) => {
                const col = columns[colIndex];
                const isMuted = typeof cell === "string" && muted.has(cell);
                return (
                  <td
                    key={col?.id ?? colIndex}
                    className={cn(
                      "px-4 py-3 text-left",
                      isMuted && "text-muted-foreground",
                    )}
                  >
                    {typeof cell === "boolean" ? (
                      cell ? (
                        <span className="inline-flex items-center">
                          <Check className="size-4 text-primary" aria-hidden="true" />
                          <span className="sr-only">Included</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center">
                          <Minus className="size-4 text-muted-foreground" aria-hidden="true" />
                          <span className="sr-only">Not included</span>
                        </span>
                      )
                    ) : (
                      cell
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
