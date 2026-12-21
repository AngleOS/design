// Drifts from mod.js on purpose: an extra key (INK.name), a wrong type (INK.text), a renamed key (LOGOS.*.width), a
// value for a function (render), a declared export with no runtime value (extra), a missing declaration
// (undeclared), and an extra union member (Logo's "light").
export type Logo = "chip" | "night" | "light";
export const INK: { name: string; text: number; rule: string };
export const LOGOS: Record<"chip" | "night", { file: string; width?: number }> & { night: { width: number } };
export const render: string;
export const extra: number;
