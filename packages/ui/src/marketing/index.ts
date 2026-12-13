// @angleos/ui/marketing: brand-agnostic marketing site building blocks.
export { createMdxComponents, mdxComponents, type MdxComponentMap } from "../docs/mdx.js";
export { Cta, type CtaProps } from "./cta.js";
export { DeviceFrame, type DeviceFrameProps, type DeviceKind } from "./device-frame.js";
export { type Fact, FactList, type FactListProps } from "./fact-list.js";
export { FaqList, type FaqItem, type FaqListProps } from "./faq-list.js";
export { FeatureGrid, type FeatureGridProps, type FeatureItem } from "./feature-grid.js";
export { Hero, type HeroProps } from "./hero.js";
export {
  blogPostingJsonLd,
  faqPageJsonLd,
  JsonLd,
  type OfferInput,
  organizationFields,
  type OrganizationInput,
  organizationJsonLd,
  serializeJsonLd,
  softwareApplicationJsonLd,
  webPageJsonLd,
} from "./json-ld.js";
export {
  type FeedLinks,
  formatPostDate,
  PostArticle,
  type PostArticleProps,
  PostCard,
  type PostCardProps,
  PostIndex,
  type PostIndexProps,
  type PostItem,
  PostList,
  type PostListProps,
} from "./posts.js";
export {
  type ComparisonColumn,
  type ComparisonRow,
  ComparisonTable,
  type ComparisonTableProps,
  PricingCard,
  type PricingCardProps,
  PricingGrid,
  type PricingGridProps,
  type PricingPlan,
} from "./pricing.js";
export {
  Screenshot,
  type ScreenshotProps,
  type ScreenshotSource,
  type ScreenshotVariant,
  type ScreenSourcesOptions,
  screenSources,
} from "./screenshot.js";
export { Section, type SectionPattern, type SectionProps, type SectionRule, type SectionTone } from "./section.js";
export { type FooterColumn, SiteFooter, type SiteFooterProps } from "./site-footer.js";
export { type ObserveHeaderOverHeroOptions, observeHeaderOverHero } from "./over-hero.js";
export { SiteHeader, type SiteHeaderProps } from "./site-header.js";
export { type StepItem, Steps, type StepsProps } from "./steps.js";
export { type ScopeTheme, ThemeScope, type ThemeScopeProps } from "./theme-scope.js";
export type { ContainerWidth, LinkComponent, NavLink } from "./types.js";
