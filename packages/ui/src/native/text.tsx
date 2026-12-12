import { type ComponentProps, createContext, useContext } from "react";
import { Text as NativeText, type TextStyle } from "react-native";
import type { TextOwnProps, TextTone, TextVariant } from "../layout-props.js";
import { type NativeColor, useTheme } from "./theme.js";

// The type scale on React Native: the web build's six sizes (src/components/text.tsx's Tailwind classes), in points.

/** Each variant's size, line height and weight: text-2xl, text-lg, text-sm and text-xs, and their weights. */
export const textStyles: Record<TextVariant, TextStyle> = {
  title: { fontSize: 24, lineHeight: 32, fontWeight: "600", letterSpacing: -0.6 },
  headline: { fontSize: 18, lineHeight: 28, fontWeight: "600" },
  body: { fontSize: 14, lineHeight: 20 },
  callout: { fontSize: 14, lineHeight: 20, fontWeight: "500" },
  footnote: { fontSize: 12, lineHeight: 16 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
};

const toneColors: Record<Exclude<TextTone, "default">, NativeColor> = {
  muted: "muted-foreground",
  danger: "destructive",
  success: "success",
};

// Text inside a Text takes its colour, as a span takes its paragraph's on the web.
const InText = createContext(false);

export type TextProps = TextOwnProps & Omit<ComponentProps<typeof NativeText>, keyof TextOwnProps>;

/** App copy at one of the six sizes, in one of the tones. */
export function Text({ variant = "body", tone = "default", truncate = false, style, ...props }: TextProps) {
  const { colors } = useTheme();
  const inText = useContext(InText);
  const color = tone === "default" ? (inText ? undefined : colors.foreground) : colors[toneColors[tone]];
  return (
    <InText value={true}>
      <NativeText
        {...(truncate ? { numberOfLines: 1, ellipsizeMode: "tail" as const } : {})}
        style={[textStyles[variant], color !== undefined && { color }, style]}
        {...props}
      />
    </InText>
  );
}
