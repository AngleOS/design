import { ScrollView, type ScrollViewProps, useWindowDimensions, View } from "react-native";
import { type Edge, SafeAreaView } from "react-native-safe-area-context";
import { type PageLayout, type PageOwnProps, type PageWidth, pageMaxWidths } from "../layout-props.js";
import { breakpointWidths, space } from "./space.js";
import { useTheme } from "./theme.js";

// A screen's container on React Native: the web Page's widths, gutters and rhythm (src/components/page.tsx) in a
// ScrollView on the theme's ground. A column page sits under the app's own header and above its tab bar, which keep
// the top and the foot clear; a center or document page is a screen of its own and keeps every edge clear of the
// notch, the rounded corners and the home indicator.

const defaultWidths: Record<PageLayout, PageWidth> = { column: "narrow", center: "narrow", document: "reading" };
const edges: Record<PageLayout, Edge[]> = {
  column: ["left", "right"],
  center: ["top", "right", "bottom", "left"],
  document: ["top", "right", "bottom", "left"],
};

export type PageProps = PageOwnProps & Omit<ScrollViewProps, keyof PageOwnProps>;

/** A screen's container: its width, its gutters and the vertical rhythm between its blocks, scrolling when it's long. */
export function Page({ width, layout = "column", contentContainerStyle, style, children, ...props }: PageProps) {
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const sm = screen >= breakpointWidths.sm;
  // The web's: a column's gutters are PageColumn's (16, 24 from md), the others' Page's own (16, 24 from sm).
  const gutter = screen >= breakpointWidths[layout === "column" ? "md" : "sm"] ? space.lg : space.md;
  const gap = { column: sm ? space.lg : space.md, center: sm ? space.xl : space.lg, document: space.xl }[layout];
  return (
    <SafeAreaView edges={edges[layout]} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={style}
        contentContainerStyle={[
          {
            flexGrow: 1,
            alignItems: "center",
            paddingHorizontal: gutter,
            paddingVertical: layout === "document" && sm ? space.xl : gutter,
          },
          layout === "center" && { justifyContent: "center" },
          contentContainerStyle,
        ]}
        {...props}
      >
        <View style={{ width: "100%", maxWidth: pageMaxWidths[width ?? defaultWidths[layout]], gap }}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
