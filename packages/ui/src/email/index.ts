// @angleos/ui/email: the components as email, for React Email (react-email). They render @angleos/ui's own recipes
// (@angleos/ui/recipes) with every class resolved to literal inline styles for a theme's values, and none that a
// mail client can't show (filter.ts). Brand-free: an email package passes its theme as EmailTokens.
export {
  Badge,
  type BadgeProps,
  Button,
  type ButtonProps,
  Callout,
  type CalloutProps,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  type CardProps,
  CardTitle,
  type CardTitleProps,
  Code,
  Divider,
  EmailDocument,
  type EmailDocumentProps,
  EmailSection,
  emailWidth,
  Footer,
  Heading,
  type HeadingProps,
  Image,
  type ImageProps,
  KeyValue,
  type KeyValueProps,
  type KeyValueRow,
  Link,
  Logo,
  type LogoProps,
  Text,
  type TextProps,
} from "./components.js";
export { emailClasses } from "./classes.js";
export { appliedVariants, classify, type DataAttributes, droppedUtilities, droppedVariants, rewrite, rewrittenUtilities } from "./filter.js";
export {
  createEmailStyles,
  emailProperties,
  type EmailStyles,
  recipeClasses,
  recipeVars,
  type ResolveContext,
  type Resolved,
  type Style,
  type Vars,
} from "./styles.js";
export {
  type EmailColor,
  type EmailColors,
  emailColors,
  type EmailTokens,
  emailTypeScale,
  radiusPx,
  radiusScale,
} from "./tokens.js";
