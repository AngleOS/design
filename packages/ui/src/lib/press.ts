// The press treatment (design#139) and its haptic defaults (design#180): what a control or a row does under a finger,
// defined once here and used by every pressable component. The press treatment is touch only: `press:` (styles.css) is
// `:active` under `pointer: coarse`, so a mouse or trackpad keeps hover alone and never scales. The press lands at once
// (0 ms) and lets go over --duration-fast with ease-out; a mouse keeps Tailwind's default curve over the same 150 ms,
// as before. data-press="off" on an element or any ancestor turns it off.
//
// Only colours, opacity, shadow and scale transition, never layout: a press never moves anything around it.

import type { HapticEffect, HapticsLevel } from "./haptics.js";

/** A control (Button, Toggle, Tab, Switch, Checkbox, Radio): shrinks to --press-scale under a finger. */
export const pressControl =
  "transition-[color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,opacity,box-shadow,scale] duration-(--duration-fast) pointer-coarse:ease-out press:scale-(--press-scale) press:duration-0";

/**
 * A row (Item, a menu or command item, a sidebar or section-nav link): lights rather than shrinks, after --press-delay,
 * so a finger that starts a scroll on it doesn't flash it. The component adds the colour, its hover colour:
 * `cn(pressRow, "hover:bg-muted press:bg-muted")`. Its transition is touch only too, so a menu's highlight still
 * follows a mouse at once.
 */
export const pressRow =
  "pointer-coarse:transition-[color,background-color,border-color,outline-color,opacity,box-shadow] pointer-coarse:duration-(--duration-fast) pointer-coarse:ease-out press:delay-(--press-delay) press:duration-0";

/**
 * What a pressable element is, for the haptic that goes with its press (design#180):
 * - `"selection"`: marks a choice or setting change (Switch, Toggle, ToggleGroupItem, SegmentedControl, Checkbox,
 *   RadioGroupItem, TabsTrigger, sheet detents and snaps) — on by default (`level="selection"` and `"all"`).
 * - `"control"`: an action button (Button, IconAction, SidebarGroupAction, SidebarMenuAction) — off by default, on
 *   under `level="all"`.
 * - `"row"`: a menu item, command item or row (DropdownMenu items, CommandItem, BottomSheetRow, link Item, sidebar and
 *   section-nav links, SiteHeader menu links, `@angleos/ui/ai` triggers) — off by default, on under `level="all"`
 *   (`DocsCard` in `@angleos/ui/docs` is exempt so static docs stay free of client JS).
 */
export type PressKind = "selection" | "control" | "row";

/** Default haptic level and effect for each pressable kind. */
export const pressHaptic: Record<PressKind, { level: Exclude<HapticsLevel, "off">; effect: HapticEffect }> = {
  selection: { level: "selection", effect: "selection" },
  control: { level: "all", effect: "light" },
  row: { level: "all", effect: "light" },
};

/**
 * Whether a pressable element gives a haptic under `level`, given its `kind` and its own `haptics` prop.
 * `level === "off"` (the app's off switch) silences everything; otherwise the component's own `haptics` prop wins over
 * the level; with no prop, `"selection"` plays at `"selection"` and `"all"`, while `"control"` and `"row"` wait for
 * `"all"`.
 */
export function pressHasHaptic(kind: PressKind, level: HapticsLevel, own?: boolean): boolean {
  if (level === "off") return false;
  if (own !== undefined) return own;
  return pressHaptic[kind].level === "selection" || level === "all";
}
