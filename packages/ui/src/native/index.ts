// @angleos/ui on React Native (design#78): the package's `react-native` export condition resolves here, so an Expo app
// imports `@angleos/ui` and gets the layout layer on View, Text, ScrollView and SafeAreaView, with the web build's
// names and props (src/layout-props.ts). The rest of the library is the web's alone. Colours come from the app's
// ThemeProvider (a brand's theme as JS values); the spacing and type scales are the library's.
export { type EmptyAction, EmptyState } from "./empty-state.js";
export { Grid, type GridProps } from "./grid.js";
export { Heading, HeadingLevelProvider, type HeadingProps, useHeadingLevel } from "./heading.js";
export { Page, type PageProps } from "./page.js";
export { SectionCard, type SectionCardProps } from "./section-card.js";
export { type Shell, ShellProvider, useShell } from "./shell.js";
export { atWidth, breakpointWidths, space, useResponsive } from "./space.js";
export { HStack, Spacer, Stack, type StackProps, VStack, type VStackProps, Wrap } from "./stack.js";
export { Text, type TextProps, textStyles } from "./text.js";
export { type NativeColor, type NativeTheme, ThemeProvider, useTheme } from "./theme.js";
export type {
  Align,
  BoxProps,
  Columns,
  Direction,
  EmptyStateProps,
  FlexProps,
  GridOwnProps,
  HeadingLevel,
  HeadingOwnProps,
  Justify,
  JustifyItems,
  PageLayout,
  PageOwnProps,
  PageWidth,
  SectionCardOwnProps,
  StackOwnProps,
  TextOwnProps,
  TextTone,
  TextVariant,
} from "../layout-props.js";
export { pageMaxWidths } from "../layout-props.js";
export type { Breakpoint, Responsive, Space } from "../lib/space.js";
