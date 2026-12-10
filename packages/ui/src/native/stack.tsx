import { View, type ViewProps, type ViewStyle } from "react-native";
import type { Align, FlexProps, Justify, StackOwnProps } from "../layout-props.js";
import { boxStyle, useResponsive } from "./space.js";

// The stacks on React Native (design#78): the web build's names and props (src/layout-props.ts) on a View, with the
// spacing scale in points. A responsive value follows the window's width.

export const alignItems: Record<Align, ViewStyle["alignItems"]> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
  baseline: "baseline",
};

const justifyContent: Record<Justify, ViewStyle["justifyContent"]> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  between: "space-between",
  around: "space-around",
  evenly: "space-evenly",
};

export type StackProps = StackOwnProps & Omit<ViewProps, keyof StackOwnProps>;

/** Children in a column or a row, `gap` apart; `direction` can change at a breakpoint. */
export function Stack({
  direction = "column",
  gap,
  padding,
  paddingX,
  paddingY,
  align,
  justify,
  grow,
  style,
  ...props
}: StackProps) {
  const at = useResponsive();
  return (
    <View
      style={[
        { flexDirection: at(direction) ?? "column" },
        boxStyle({ gap, padding, paddingX, paddingY, grow }, at),
        align && { alignItems: alignItems[align] },
        justify && { justifyContent: justifyContent[justify] },
        style,
      ]}
      {...props}
    />
  );
}

export type VStackProps = FlexProps & Omit<ViewProps, keyof FlexProps>;

/** Children in a column, each as wide as the stack unless `align` says otherwise. */
export function VStack(props: VStackProps) {
  return <Stack {...props} direction="column" />;
}

/** Children in a row, centred on one line unless `align` says otherwise. */
export function HStack({ align = "center", ...props }: VStackProps) {
  return <Stack {...props} align={align} direction="row" />;
}

/** Children in a row that wraps onto more lines when it runs out of room: tags, chips, a toolbar on a phone. */
export function Wrap({ align = "center", style, ...props }: VStackProps) {
  return <Stack {...props} align={align} direction="row" style={[{ flexWrap: "wrap" }, style]} />;
}

/** Takes the space left in a stack, pushing what follows it to the far end. */
export function Spacer({ style, ...props }: Omit<ViewProps, "children">) {
  return <View aria-hidden style={[{ flexGrow: 1 }, style]} {...props} />;
}
