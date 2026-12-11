import type * as React from "react";
import type { EmailTheme } from "../theme.js";

/** An email: its subject and preheader, its body as a React Email component, and props to preview it with. */
export interface Template<P> {
  name: string;
  subject(props: P, theme: EmailTheme): string;
  preheader(props: P, theme: EmailTheme): string;
  Email(props: P & { theme: EmailTheme }): React.ReactElement;
  /** Example props: the preview (`npm run dev`) and the snapshot tests render them. */
  sample: P;
}

/** A preheader cut to 140 characters, about the most an inbox shows beside the subject. */
export function clip(line: string): string {
  return line.length > 140 ? `${line.slice(0, 139).trimEnd()}…` : line;
}
