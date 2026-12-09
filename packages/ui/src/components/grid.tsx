import type * as React from "react";
import {
  alignClasses,
  type BoxProps,
  boxClasses,
  type Columns,
  columnsClasses,
  type JustifyItems,
  justifyItemsClasses,
  type LayoutElement,
} from "../lib/layout-classes.js";
import { type Responsive, responsive } from "../lib/space.js";
import { cn } from "../lib/utils.js";
import type { LayoutProps } from "./stack.js";

export type GridProps<T extends LayoutElement = "div"> = LayoutProps<
  T,
  BoxProps & {
    /** How many equal columns, or one count per breakpoint: `{ base: 1, md: 3 }`. */
    columns?: Responsive<Columns>;
    /** Where each child sits in its cell, top to bottom: `items-*`. */
    align?: "start" | "center" | "end" | "stretch";
    /** Where each child sits in its cell, side to side: `justify-items-*`. */
    justify?: JustifyItems;
  }
>;

/** Children in equal columns, `gap` apart; the count can change at a breakpoint. A server component. */
export function Grid<T extends LayoutElement = "div">({
  as,
  columns = 1,
  gap,
  padding,
  paddingX,
  paddingY,
  align,
  justify,
  grow,
  className,
  ...props
}: GridProps<T>) {
  const Component = (as ?? "div") as React.ElementType;
  return (
    <Component
      data-slot="grid"
      className={cn(
        "grid",
        responsive(columns, columnsClasses),
        boxClasses({ gap, padding, paddingX, paddingY, grow }),
        align && alignClasses[align],
        justify && justifyItemsClasses[justify],
        className,
      )}
      {...props}
    />
  );
}
