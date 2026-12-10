import { Children, type ReactNode } from "react";
import { View, type ViewProps, type ViewStyle } from "react-native";
import type { GridOwnProps, JustifyItems } from "../layout-props.js";
import { boxStyle, space, useResponsive } from "./space.js";
import { alignItems } from "./stack.js";

// React Native lays out in flexbox alone, so a Grid is rows of equal cells: each row holds `columns` cells that share
// it equally, `gap` apart both ways, and the last row keeps empty cells so its children stay in their columns.

const justifyItems: Record<JustifyItems, ViewStyle["alignItems"]> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
};

export type GridProps = GridOwnProps & Omit<ViewProps, keyof GridOwnProps>;

/** Children in equal columns, `gap` apart; the count can change at a breakpoint. */
export function Grid({
  columns = 1,
  gap,
  padding,
  paddingX,
  paddingY,
  align,
  justify,
  grow,
  style,
  children,
  ...props
}: GridProps) {
  const at = useResponsive();
  const count = at(columns) ?? 1;
  const step = at(gap);
  const columnGap = step === undefined ? undefined : space[step];
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += count) rows.push(items.slice(i, i + count));
  return (
    <View style={[boxStyle({ gap, padding, paddingX, paddingY, grow }, at), style]} {...props}>
      {rows.map((row, r) => (
        <View
          // A row is its place in the grid: the cells in it are what change.
          key={r}
          style={{ flexDirection: "row", gap: columnGap, alignItems: alignItems[align ?? "stretch"] }}
        >
          {Array.from({ length: count }, (_, c) => (
            <View key={c} style={[{ flex: 1, minWidth: 0 }, justify && { alignItems: justifyItems[justify] }]}>
              {row[c]}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
