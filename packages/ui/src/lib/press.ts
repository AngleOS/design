// The press treatment (design#139): what a control or a row does under a finger, defined once here and used by every
// pressable component. It is touch only: `press:` (styles.css) is `:active` under `pointer: coarse`, so a mouse or
// trackpad keeps hover alone and never scales. The press lands at once (0 ms) and lets go over --duration-fast with
// ease-out; a mouse keeps Tailwind's default curve over the same 150 ms, as before. data-press="off" on an element or
// any ancestor turns it off.
//
// Only colours, opacity, shadow and scale transition, never layout: a press never moves anything around it.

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
