// Type-checked by `npm run typecheck` (tsc --noEmit), never run: the declarations accept what the builders take and
// reject what they'd throw on.
import {
  type HeadInput,
  type JsonLdDocument,
  type JsonLdValidation,
  article,
  breadcrumbList,
  headTags,
  jsonLd,
  localBusiness,
  organization,
  renderHead,
  robotsTxt,
  sitemap,
  softwareApplication,
  validateJsonLd,
  website,
} from "@angleos/seo";
import { JsonLd, SeoHead } from "@angleos/seo/react";

const org = organization({ name: "Angle", url: "https://anglehq.net/", founder: { name: "A. Founder" }, disambiguatingDescription: "Software company" });
const site = website({ name: "Angle", url: new URL("https://anglehq.net/"), publisher: org });
const doc: JsonLdDocument = jsonLd(org, site, false);
const result: JsonLdValidation = validateJsonLd(doc);
result.errors[0]?.severity satisfies "error" | "warning" | undefined;

article({ type: "BlogPosting", headline: "x", datePublished: new Date(), author: ["Jane", { name: "John", url: "https://a.example/" }] });
softwareApplication({ name: "App", offers: { price: 0 }, applicationCategory: "DeveloperApplication" });
breadcrumbList([{ name: "Home", url: "https://a.example/" }, { name: "Docs" }]);
localBusiness({ type: "ProfessionalService", name: "Angle", address: { addressCountry: "US" }, openingHours: { dayOfWeek: ["Monday"], opens: "09:00", closes: "17:00" } });

// @ts-expect-error organization() needs a url
organization({ name: "Angle" });
// @ts-expect-error article() needs an author
article({ headline: "x", datePublished: "2026-01-01" });
// @ts-expect-error softwareApplication() needs offers
softwareApplication({ name: "App" });
// @ts-expect-error dayOfWeek is a schema.org day
localBusiness({ name: "Angle", address: {}, openingHours: { dayOfWeek: "Mon", opens: "09:00", closes: "17:00" } });

const head: HeadInput = { title: "Pricing", titleTemplate: "%s · Angle", canonical: "https://anglehq.net/pricing", jsonLd: [org, site], twitter: false };
headTags(head).forEach((tag) => (tag.tag === "script" ? tag.json.length : tag.tag));
renderHead(head) satisfies string;
// @ts-expect-error title is required
renderHead({ canonical: "https://anglehq.net/" });
// @ts-expect-error maxImagePreview takes none, standard or large
renderHead({ title: "x", robots: { maxImagePreview: "huge" } });

sitemap(["/", { loc: "/pricing", lastmod: new Date(), alternates: [{ hreflang: "en", href: "/pricing" }] }], { baseUrl: "https://anglehq.net" }) satisfies string;
robotsTxt({ rules: [{ userAgent: "*", allow: ["/"] }], sitemaps: ["https://anglehq.net/sitemap.xml"] }) satisfies string;

SeoHead(head);
JsonLd({ data: [org, site] });
// @ts-expect-error SeoHead takes HeadInput
SeoHead({ canonical: "https://anglehq.net/" });
