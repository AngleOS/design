import type { ComponentRef } from "react";
import { type Text as NativeText, View } from "react-native";
import type { SectionCardOwnProps } from "../layout-props.js";
import { Heading } from "./heading.js";
import { space } from "./space.js";
import { Text } from "./text.js";
import { useTheme } from "./theme.js";

export type SectionCardProps = SectionCardOwnProps<ComponentRef<typeof NativeText>>;

/** A titled card holding one section of a screen, as a settings screen is made of. Without a title, no heading repeats the page's. */
export function SectionCard({ id, title, description, headingRef, children }: SectionCardProps) {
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
            <Heading
              ref={headingRef}
              level={2}
              style={{ color: colors["card-foreground"], fontSize: 16, lineHeight: 22, fontWeight: "500" }}
            >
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
