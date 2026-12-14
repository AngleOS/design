import type * as React from "react";
import { cn } from "../lib/utils.js";

/** Horizontal text alignment for a `TableHeaderRow` column cell. */
export type TableHeaderAlign = "left" | "center" | "right";

/** Full column definition for `TableHeaderRow`. */
export type TableHeaderColumn = {
  /** Stable React key when `label` isn't a unique string. */
  key?: string;
  /** Column header text or node. */
  label: React.ReactNode;
  /** Horizontal alignment of the column header cell (defaults to `"left"`). */
  align?: TableHeaderAlign;
  /** Render the label for screen readers only (`sr-only`), e.g. for an action or row-label column. */
  srOnly?: boolean;
  /** Extra classes merged onto the `<th>` cell. */
  className?: string;
};

/** Shorthand string label or full column definition accepted by `TableHeaderRow`. */
export type TableHeaderColumnInput = string | TableHeaderColumn;

export type TableHeaderRowProps = Omit<React.ComponentProps<"thead">, "children"> & {
  /** Ordered column definitions; plain strings render as left-aligned visible column headers. */
  columns: readonly TableHeaderColumnInput[];
  /** Extra classes merged onto the inner `<tr>` element. */
  rowClassName?: string;
  /** Extra classes merged onto every `<th>` cell (each column's own `className` takes precedence). */
  headClassName?: string;
};

const alignClasses: Record<TableHeaderAlign, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

type ResolvedColumn = TableHeaderColumn & { resolvedKey: string };

function resolveColumns(columns: readonly TableHeaderColumnInput[]): ResolvedColumn[] {
  const normalized = columns.map((column) =>
    typeof column === "string" ? { label: column } : column,
  );
  const labelCounts = new Map<string, number>();
  for (const col of normalized) {
    if (typeof col.label === "string") {
      labelCounts.set(col.label, (labelCounts.get(col.label) ?? 0) + 1);
    }
  }
  const seen = new Map<string, number>();
  return normalized.map((col) => {
    if (col.key !== undefined) return { ...col, resolvedKey: col.key };
    if (typeof col.label === "string" && labelCounts.get(col.label) === 1) {
      return { ...col, resolvedKey: col.label };
    }
    const base = typeof col.label === "string" ? col.label : "col";
    const occurrence = (seen.get(base) ?? 0) + 1;
    seen.set(base, occurrence);
    return { ...col, resolvedKey: `${base}-${occurrence}` };
  });
}

/**
 * Accessible, token-styled single-row table header (`<thead>` + `<tr>` + `<th scope="col">`).
 * Supports plain string labels, per-column `left` | `center` | `right` alignment, and
 * screen-reader-only headers (`srOnly`) for action or row-label columns.
 */
function TableHeaderRow({
  columns,
  className,
  rowClassName,
  headClassName,
  ...props
}: TableHeaderRowProps) {
  const resolved = resolveColumns(columns);

  return (
    <thead
      data-slot="table-header-row"
      className={cn("text-sm", className)}
      {...props}
    >
      <tr data-slot="table-row" className={cn("border-b border-border", rowClassName)}>
        {resolved.map((col) => {
          const align = col.align ?? "left";
          return (
            <th
              key={col.resolvedKey}
              scope="col"
              data-slot="table-head"
              data-align={align}
              data-sr-only={col.srOnly || undefined}
              className={cn(
                "h-10 px-2 align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
                col.srOnly && "relative",
                alignClasses[align],
                headClassName,
                col.className,
              )}
            >
              {col.srOnly ? <span className="sr-only">{col.label}</span> : col.label}
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

export { TableHeaderRow };
