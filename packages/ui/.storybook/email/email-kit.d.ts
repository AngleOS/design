// `virtual:email-kit`, served by kit.ts's emailKit() plugin: every @angleos/email template as renderEmail() sends it.
declare module "virtual:email-kit" {
  import type { EmailTokens } from "../../src/email/tokens.js";

  export interface RenderedTemplate {
    /** Its key in `templates`: "sign-in". */
    name: string;
    /** A code template (renderEmail()) or a saved block template, templates/<name>.json (renderBlocks()). */
    kind: "code" | "blocks";
    subject: string;
    preheader: string;
    html: string;
    text: string;
    /** checkEmail()'s report on the HTML (@angleos/email/checks). */
    checks: { ok: boolean; problems: string[]; bytes: number; degraded: string[] };
  }

  export interface EmailKit {
    /** The theme the templates render in, which the component stories use too. */
    theme: {
      name: string;
      tokens: EmailTokens;
      logo: { src: string; darkSrc?: string; width: number; height: number; alt: string };
      url?: string;
    };
    templates: RenderedTemplate[];
    /** The size checkEmail() allows, in bytes. */
    maxBytes: number;
    /** The client features checkEmail() lets a client lack, and what that client shows instead. */
    allowed: Record<string, string>;
  }

  export const emailKit: EmailKit;
}
