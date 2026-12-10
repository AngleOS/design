// @angleos/email: Angle's transactional emails, built from @angleos/ui/email and rendered with React Email.
export { Layout, type LayoutProps } from "./layout.js";
export { type RenderedEmail, renderEmail, type TemplateName, templates } from "./render.js";
export { invite, type InviteProps } from "./templates/invite.js";
export { signIn, type SignInProps } from "./templates/sign-in.js";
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
