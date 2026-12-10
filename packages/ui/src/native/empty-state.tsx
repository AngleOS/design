import { Linking, Pressable, View } from "react-native";
import type { EmptyAction, EmptyStateProps } from "../layout-props.js";
import { Heading } from "./heading.js";
import { useShell } from "./shell.js";
import { space } from "./space.js";
import { Text } from "./text.js";
import { useTheme } from "./theme.js";

export type { EmptyAction };

/** A screen with nothing on it yet, or a section of one: its title, why it's empty, and the next step. */
export function EmptyState({ title, level = 1, mark = false, action, children }: EmptyStateProps) {
  // byClock is the web's, for a title the server rendered at another time; a native screen renders on the device.
  const { mark: Mark } = useShell();
  return (
    // The web's m-auto max-w-md text-center: in the middle of what holds it, 448 points at most.
    <View style={{ width: "100%", maxWidth: 448, alignSelf: "center", marginVertical: "auto", alignItems: "center" }}>
      {mark && Mark && (
        <View style={{ marginBottom: space.md }}>
          <Mark />
        </View>
      )}
      <Heading level={level} variant="title" style={{ textAlign: "center" }}>
        {title}
      </Heading>
      <Text tone="muted" style={{ marginTop: space.xs, fontSize: 16, lineHeight: 24, textAlign: "center" }}>
        {children}
      </Text>
      {action && <ActionButton action={action} />}
    </View>
  );
}

function ActionButton({ action }: { action: EmptyAction }) {
  const { colors, radius } = useTheme();
  const { navigate } = useShell();
  const disabled = "onClick" in action && action.disabled === true;
  const onPress = () => {
    if ("onClick" in action) action.onClick();
    else if (navigate) navigate(action.href);
    else void Linking.openURL(action.href);
  };
  return (
    <Pressable
      role={"href" in action ? "link" : "button"}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        marginTop: space.lg,
        minHeight: 44,
        paddingHorizontal: space.md,
        justifyContent: "center",
        borderRadius: radius,
        backgroundColor: colors.primary,
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      <Text variant="callout" style={{ color: colors["primary-foreground"] }}>
        {action.label}
      </Text>
    </Pressable>
  );
}
