// Types for @angleos/brand/signature (lib/signature.js).

export type SignatureLogo = "chip" | "night" | "light";

export interface SignaturePhone {
  label: string;
  number: string;
}

/** What people enter. `phones` may also be "Label: number" strings; `logo` defaults to "chip". */
export interface SignatureInput {
  name?: string;
  title?: string;
  email?: string;
  phones?: Array<SignaturePhone | string>;
  logo?: SignatureLogo | string;
}

export interface SignatureFields {
  name: string;
  title: string;
  email: string;
  phones: SignaturePhone[];
  logo: SignatureLogo;
}

export const SIGNATURE: {
  site: { label: string; url: string };
  tagline: string[];
  logos: Record<SignatureLogo, { file: string; width: number; height: number }>;
  cdn: string;
  installer: string;
  page: string;
};

export const SIGNATURE_INK: { name: string; text: string; rule: string };

export function escapeHtml(value: unknown): string;
export function normalizeSignature(input?: SignatureInput): SignatureFields;
export function signatureProblems(input?: SignatureInput): string[];
export function telHref(number: string): string;
export function signatureHtml(input?: SignatureInput): string;
export function signatureText(input?: SignatureInput): string;
export function renderSignature(input?: SignatureInput): { html: string; text: string };
export function clipboardPayload(input?: SignatureInput): { "text/html": string; "text/plain": string };
export function encodeSignatureConfig(input?: SignatureInput): string;
export function decodeSignatureConfig(config: string): Record<string, unknown>;
export function macInstallCommand(input?: SignatureInput): string;
