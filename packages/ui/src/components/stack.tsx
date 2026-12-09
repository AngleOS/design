import type * as React from "react";
import {
  type Align,
  alignClasses,
  type BoxProps,
  boxClasses,
  type Direction,
  directionClasses,
  type Justify,
  justifyClasses,
  type LayoutElement,
} from "../lib/layout-classes.js";
import { type Responsive, responsive } from "../lib/space.js";
import { cn } from "../lib/utils.js";

// The layout layer (design#75): an app composes a page from these and the spacing scale, and never writes flex, gap or
// padding classes itself. Server components: no hooks, no "use client", and every class comes from a literal map.

export interface FlexProps extends BoxProps {
  /** Where children sit across the stack: `items-*`. */
  align?: Align;
  /** How children share the space along the stack: `justify-*`. */
  justify?: Justify;
}

/** A layout component's props: its own, then those of the element it renders as (`as`, a `div` unless set). */
export type LayoutProps<T extends LayoutElement, Own> = Own & { as?: T } & Omit<React.ComponentProps<T>, keyof Own | "as">;

export type StackProps<T extends LayoutElement = "div"> = LayoutProps<
  T,
  FlexProps & {
    /** `column` (the default) or `row`, or one per breakpoint: `{ base: "column", md: "row" }`. */
    direction?: Responsive<Direction>;
  }
>;

/** Children in a column or a row, `gap` apart; `direction` can change at a breakpoint. */
export function Stack<T extends LayoutElement = "div">({
  as,
  direction = "column",
  gap,
  padding,
  paddingX,
  paddingY,
  align,
  justify,
  grow,
  className,
  ...props
}: StackProps<T>) {
  const Component = (as ?? "div") as React.ElementType;
  return (
    <Component
      data-slot="stack"
      className={cn(
        "flex",
        responsive(direction, directionClasses),
        boxClasses({ gap, padding, paddingX, paddingY, grow }),
        align && alignClasses[align],
        justify && justifyClasses[justify],
        className,
      )}
      {...props}
    />
  );
}

export type VStackProps<T extends LayoutElement = "div"> = LayoutProps<T, FlexProps>;

/** Children in a column, each as wide as the stack unless `align` says otherwise. */
export function VStack<T extends LayoutElement = "div">(props: VStackProps<T>) {
  return <Stack {...(props as StackProps<T>)} direction="column" />;
}

/** Children in a row, centred on one line unless `align` says otherwise. */
export function HStack<T extends LayoutElement = "div">({ align = "center", ...props }: VStackProps<T>) {
  return <Stack {...(props as StackProps<T>)} align={align} direction="row" />;
}

/** Children in a row that wraps onto more lines when it runs out of room: tags, chips, a toolbar on a phone. */
export function Wrap<T extends LayoutElement = "div">({ align = "center", className, ...props }: VStackProps<T>) {
  return <Stack {...(props as StackProps<T>)} align={align} direction="row" className={cn("flex-wrap", className)} />;
}

/** Takes the space left in a stack, pushing what follows it to the far end. */
export function Spacer({ className, ...props }: Omit<React.ComponentProps<"div">, "children">) {
  return <div data-slot="spacer" aria-hidden="true" className={cn("grow", className)} {...props} />;
}
