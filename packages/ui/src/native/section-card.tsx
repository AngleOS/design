import { View } from "react-native";
import type { SectionCardProps } from "../layout-props.js";
import { space } from "./space.js";
import { Heading } from "./heading.js";
import { Text } from "./text.js";
import { useTheme } from "./theme.js";

/** A titled card holding one section of a screen, as a settings screen is made of. Without a title, no heading repeats the page's. */
export function SectionCard({ id, title, description, children }: SectionCardProps) {
  const { colors, radius } = useTheme();
  return (
    <View
      nativeID={id}
      style={{
        backgroundColor: colors.card,
        borderColor: colors.border,
        borderWidth: 1,
        // The web Card's rounded-xl: the theme's radius and 4.
        borderRadius: radius + 4,
        paddingVertical: space.md,
        gap: space.md,
      }}
    >
      {(title || description) && (
        <View style={{ paddingHorizontal: space.md, gap: space["2xs"] }}>
          {title && (
            // The web CardTitle's text-base, leading-snug and font-medium.
            <Heading level={2} style={{ color: colors["card-foreground"], fontSize: 16, lineHeight: 22, fontWeight: "500" }}>
              {title}
            </Heading>
          )}
          {description && <Text tone="muted">{description}</Text>}
        </View>
      )}
      <View style={{ paddingHorizontal: space.md }}>{children}</View>
    </View>
  );
}
