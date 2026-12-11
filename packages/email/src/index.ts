// @angleos/email: Angle's transactional emails, built from @angleos/ui/email and rendered with React Email.
export {
  type Block,
  type BlockData,
  type BlockDocument,
  blockLimits,
  blockPlaceholders,
  type BlockProblem,
  BlocksError,
  blocksSchema,
  blockTemplates,
  type BlockType,
  blockTypes,
  renderBlocks,
  validateBlocks,
} from "./blocks.js";
export { blocksJsonSchema } from "./blocks-schema.js";
export { Layout, LayoutFooter, LayoutHeader, type LayoutProps } from "./layout.js";
export { type RenderedEmail, renderEmail, type TemplateName, templates } from "./render.js";
export { digest, type DigestItem, type DigestProps, type DigestSection } from "./templates/digest.js";
export { invite, type InviteProps } from "./templates/invite.js";
export { notification, type NotificationProps } from "./templates/notification.js";
export { receipt, type ReceiptLine, type ReceiptProps } from "./templates/receipt.js";
export { type SecurityAlertProps, securityAlert, type SecurityEvent } from "./templates/security-alert.js";
export { signIn, type SignInProps } from "./templates/sign-in.js";
export { verifyEmail, type VerifyEmailProps } from "./templates/verify-email.js";
export { welcome, type WelcomeProps, type WelcomeStep } from "./templates/welcome.js";
export type { Template } from "./templates/template.js";
export {
  angleTheme,
  createTheme,
  type EmailLogo,
  type EmailTheme,
  minContrast,
  safeDark,
  safeLight,
  type ThemeInput,
} from "./theme.js";
