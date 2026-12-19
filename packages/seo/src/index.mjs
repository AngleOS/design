// @angleos/seo: typed JSON-LD, head tags, sitemaps and robots.txt for every Angle site. The React adapter is
// @angleos/seo/react and the Astro one @angleos/seo/astro; everything else is here.
export { SeoError, isAbsoluteUrl, parseIsoDate } from "./util.mjs";
export {
  APPLICATION_CATEGORIES,
  SCHEMA_ORG,
  article,
  breadcrumbList,
  faqPage,
  jsonLd,
  jsonLdScript,
  localBusiness,
  organization,
  ref,
  serializeJsonLd,
  softwareApplication,
  validateJsonLd,
  website,
} from "./jsonld.mjs";
export { formatTitle, headTags, renderHead, renderTag, robotsContent } from "./head.mjs";
export { MAX_SITEMAP_BYTES, MAX_SITEMAP_URLS, latestLastmod, robotsTxt, sitemap, sitemapIndex } from "./sitemap.mjs";
