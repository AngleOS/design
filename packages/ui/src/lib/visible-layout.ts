// Less than this is no keyboard: a desktop's horizontal scrollbar, which innerHeight counts and the visual viewport
// doesn't.
/** @deprecated The keyboard engine counts a keyboard only while a text field has focus: `KEYBOARD_SLACK_PX`. */
export const SMALLEST_KEYBOARD_PX = 100;

export type VisibleLayout = {
  visibleHeight: string;
  keyboardInset: string;
  sheetSafeBottom: string;
};

/**
 * Computes the CSS custom property values that {@link VisibleViewport} publishes for a layout viewport `innerHeight`
 * tall and the `visualViewport` inside it: the visible height, how far a software keyboard reaches up from the layout
 * viewport's bottom, and the bottom safe inset for sheets.
 *
 * Returns `undefined` while the page is pinch-zoomed (`scale !== 1`), because pinch zoom shrinks `visualViewport`
 * without opening a keyboard and the layout should stay put.
 *
 * @deprecated What the keyboard engine publishes is `keyboardLayout` (lib/keyboard.ts), which also reports Safari's
 * pan and counts a keyboard only while a text field has focus. Kept for apps that call it.
 */
export function visibleLayout(
  innerHeight: number,
  visible: Pick<VisualViewport, "height" | "offsetTop" | "scale">,
): VisibleLayout | undefined {
  if (Math.abs(visible.scale - 1) > 0.01) return undefined;
  const visibleHeight = Math.round(visible.height);
  const covered = Math.round(innerHeight - visible.height - visible.offsetTop);
  const keyboard = covered >= SMALLEST_KEYBOARD_PX ? covered : 0;
  const sheetSafeBottom = keyboard > 0 ? "0px" : "var(--safe-bottom, env(safe-area-inset-bottom, 0px))";
  return { visibleHeight: `${visibleHeight}px`, keyboardInset: `${keyboard}px`, sheetSafeBottom };
}
