// Types for @angleos/brand/angle-games/godot (lib/angle-games-godot.js): Angle Games' Godot 4 resources.
/** The font file (Geist or Nunito) each font role in the themes loads, from `<resPath>fonts/`. */
export const FONT_FILES: Record<string, string>;
/** The Theme resource (.tres, text format 3) for `name`, loading its fonts from `resPath` + "fonts/". */
export function themeTres(name: "cream" | "dusk", resPath?: string): string;
/** The tokens as plain data, the source of angle_games_tokens.json. */
export function tokenData(): Record<string, unknown>;
/** The tokens as a Godot ConfigFile (angle_games_tokens.cfg). */
export function tokenCfg(): string;
