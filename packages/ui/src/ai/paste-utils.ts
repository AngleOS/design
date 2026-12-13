/** When a paste is long enough to become a chip: more characters than chars, or more lines than lines. */
export type PasteLimits = { chars?: number; lines?: number };

const defaultChars = 2000;
const defaultLines = 40;

/** Whether a paste is longer than limits allow in the message box, so it goes as a chip instead. */
export function isLongPaste(text: string, { chars = defaultChars, lines = defaultLines }: PasteLimits = {}): boolean {
  return text.length > chars || lineCount(text) > lines;
}

/** A paste's name on its chip: "Pasted text", then "Pasted text 2" and on. */
export function pasteLabel(index: number): string {
  return index === 0 ? "Pasted text" : `Pasted text ${index + 1}`;
}

/** What a chip says of a paste's size: its lines, or its characters where it is one long line. */
export function pasteSize(text: string): string {
  const lines = lineCount(text);
  if (lines > 1) return `${lines.toLocaleString("en")} lines`;
  return `${text.length.toLocaleString("en")} characters`;
}

function lineCount(text: string): number {
  return text.split("\n").length;
}

export type Paste = { key: number; text: string };
