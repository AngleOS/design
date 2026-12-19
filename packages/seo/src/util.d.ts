/** Thrown when input can't produce valid output. `issues` lists every problem found, not just the first. */
export declare class SeoError extends Error {
  readonly issues: readonly unknown[];
  constructor(message: string, issues?: readonly unknown[]);
}

/** An absolute http or https URL. */
export declare function isAbsoluteUrl(value: unknown): boolean;

export interface ParsedIsoDate {
  date: Date;
  hasTime: boolean;
  hasZone: boolean;
}

/** Parses an ISO 8601 year, month, date or date-time; null when it isn't one or names a day that doesn't exist. */
export declare function parseIsoDate(value: unknown): ParsedIsoDate | null;
