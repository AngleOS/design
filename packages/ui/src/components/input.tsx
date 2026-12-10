"use client";

import type * as React from "react";
import { useKeyboardEngine } from "../hooks/use-keyboard.js";
import { cn } from "../lib/utils.js";

type PresetAttributes = Pick<
  React.ComponentProps<"input">,
  "type" | "autoComplete" | "inputMode" | "autoCapitalize" | "autoCorrect" | "spellCheck"
>;

// What a field is for, as the attributes that tell the browser, the keyboard and the password manager: the keyboard's
// layout (type, inputMode), what autofill offers (autoComplete), and no capitals or corrections where they'd spoil the
// value. A preset never sets `name` or `id`, so a server-rendered form posts what it did before.
const inputPresets = {
  email: { type: "email", autoComplete: "email", autoCapitalize: "none", autoCorrect: "off", spellCheck: false },
  username: { type: "text", autoComplete: "username", autoCapitalize: "none", autoCorrect: "off", spellCheck: false },
  "current-password": { type: "password", autoComplete: "current-password" },
  "new-password": { type: "password", autoComplete: "new-password" },
  // Text, not a number: a code can start with 0, and type="number" drops it (and adds a spinner).
  "one-time-code": {
    type: "text",
    inputMode: "numeric",
    autoComplete: "one-time-code",
    autoCapitalize: "none",
    autoCorrect: "off",
    spellCheck: false,
  },
  tel: { type: "tel", autoComplete: "tel" },
  name: { type: "text", autoComplete: "name", autoCapitalize: "words", autoCorrect: "off", spellCheck: false },
  "street-address": { type: "text", autoComplete: "street-address", autoCapitalize: "words" },
  // Letters too (SW1A 1AA, K1A 0B1): a text keyboard, in capitals.
  "postal-code": {
    type: "text",
    autoComplete: "postal-code",
    autoCapitalize: "characters",
    autoCorrect: "off",
    spellCheck: false,
  },
} as const satisfies Record<string, PresetAttributes>;

type InputPreset = keyof typeof inputPresets;

type InputProps = React.ComponentProps<"input"> & {
  // What the field holds; it sets the type, autocomplete, keyboard and capitalisation together. Props given alongside
  // it win (`preset="email" autoComplete="username"` for a sign-in that takes an email address).
  preset?: InputPreset;
};

// A preset's attributes under the props given: one set to undefined counts as not given.
function withPreset(preset: InputPreset | undefined, props: React.ComponentProps<"input">) {
  if (!preset) return props;
  const merged: Record<string, unknown> = { ...props };
  for (const [key, value] of Object.entries(inputPresets[preset])) {
    if (merged[key] === undefined) merged[key] = value;
  }
  return merged as React.ComponentProps<"input">;
}

// A text field. On a phone it runs the keyboard engine, which brings it into view once the keyboard is up, 16 px clear
// of it (scroll-my-4). Its text is 16 px on a touch screen, under which iOS zooms the page in on focus.
function Input({ className, preset, ...props }: InputProps) {
  useKeyboardEngine();
  return (
    <input
      data-slot="input"
      className={cn(
        "h-(--control) w-full min-w-0 scroll-my-4 pointer-coarse:min-h-11 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:pointer-fine:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      {...withPreset(preset, props)}
    />
  );
}

export { Input, type InputPreset, type InputProps, inputPresets };
