// The layout layer's two builds take the same props (design#78): for each component, the props the web build adds to a
// DOM element's are exactly the ones the React Native build adds to its View's, Text's or ScrollView's, and both are
// src/layout-props.ts's. A prop added to one build alone, or typed differently, fails `npm run typecheck`
// (tsconfig.native.json checks this file).
import type { ComponentProps, ComponentRef } from "react";
import type { themes } from "@angleos/brand";
import type { ScrollViewProps, Text as RNText, ViewProps } from "react-native";
import type { EmptyState as WebEmptyState } from "../src/components/empty-state.js";
import type { GridProps as WebGridProps } from "../src/components/grid.js";
import type { HeadingProps as WebHeadingProps } from "../src/components/heading.js";
import type { PageProps as WebPageProps } from "../src/components/page.js";
import type { SectionCard as WebSectionCard } from "../src/components/section-card.js";
import type { StackProps as WebStackProps, VStackProps as WebVStackProps } from "../src/components/stack.js";
import type { TextProps as WebTextProps } from "../src/components/text.js";
import type {
  EmptyStateProps,
  FlexProps,
  GridOwnProps,
  HeadingOwnProps,
  PageOwnProps,
  SectionCardOwnProps,
  StackOwnProps,
  TextOwnProps,
} from "../src/layout-props.js";
import type {
  EmptyState,
  Grid,
  NativeTheme,
  Heading,
  HStack,
  Page,
  SectionCard,
  Stack,
  Text,
  VStack,
  Wrap,
} from "../src/native/index.js";

type Assert<T extends true> = T;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** A component's props less its host element's: what the layout layer adds. */
type Own<P, Host> = Pick<P, Exclude<keyof P, keyof Host | "as">>;
/** The shared props, as a plain object type to compare with. */
type Shared<P> = Pick<P, keyof P>;

type Div = ComponentProps<"div">;
type Heading2 = Omit<ComponentProps<"h2">, "color">;
type Paragraph = Omit<ComponentProps<"p">, "color">;
type RNTextProps = ComponentProps<typeof RNText>;

export type Checks = [
  // Stack, VStack, HStack, Wrap
  Assert<Equal<Own<WebStackProps, Div>, Shared<StackOwnProps>>>,
  Assert<Equal<Own<ComponentProps<typeof Stack>, ViewProps>, Shared<StackOwnProps>>>,
  Assert<Equal<Own<WebVStackProps, Div>, Shared<FlexProps>>>,
  Assert<Equal<Own<ComponentProps<typeof VStack>, ViewProps>, Shared<FlexProps>>>,
  Assert<Equal<Own<ComponentProps<typeof HStack>, ViewProps>, Shared<FlexProps>>>,
  Assert<Equal<Own<ComponentProps<typeof Wrap>, ViewProps>, Shared<FlexProps>>>,
  // Grid
  Assert<Equal<Own<WebGridProps, Div>, Shared<GridOwnProps>>>,
  Assert<Equal<Own<ComponentProps<typeof Grid>, ViewProps>, Shared<GridOwnProps>>>,
  // Text, Heading
  Assert<Equal<Own<WebTextProps, Paragraph>, Shared<TextOwnProps>>>,
  Assert<Equal<Own<ComponentProps<typeof Text>, RNTextProps>, Shared<TextOwnProps>>>,
  Assert<Equal<Own<WebHeadingProps, Heading2>, Shared<HeadingOwnProps>>>,
  Assert<Equal<Own<ComponentProps<typeof Heading>, RNTextProps>, Shared<HeadingOwnProps>>>,
  // Page
  Assert<Equal<Own<WebPageProps, Div>, Shared<PageOwnProps>>>,
  Assert<Equal<Own<ComponentProps<typeof Page>, ScrollViewProps>, Shared<PageOwnProps>>>,
  // SectionCard, EmptyState: no host props on either build (SectionCard's headingRef targets its host's heading)
  Assert<Equal<ComponentProps<typeof WebSectionCard>, SectionCardOwnProps<HTMLHeadingElement>>>,
  Assert<Equal<ComponentProps<typeof SectionCard>, SectionCardOwnProps<ComponentRef<typeof RNText>>>>,
  Assert<Equal<ComponentProps<typeof WebEmptyState>, EmptyStateProps>>,
  Assert<Equal<ComponentProps<typeof EmptyState>, EmptyStateProps>>,
];

// A brand's themes, as its package exports them, are what ThemeProvider takes.
export type BrandTheme = Assert<(typeof themes)[keyof typeof themes] extends NativeTheme ? true : false>;
