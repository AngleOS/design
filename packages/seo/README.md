# @angleos/seo

Search markup for Angle sites: schema.org JSON-LD builders checked against Google's rich-result rules, the `<head>`
tags a page needs (title, description, canonical, robots, hreflang, Open Graph, X cards), and `sitemap.xml` and
`robots.txt` builders. The same code runs in Node, browsers, Workers, and Astro and React server renders. It has no
runtime dependencies.

```sh
npm install @angleos/seo
```

Angle projects install from `https://packages.anglehq.net/` (`@angleos:registry` in `.npmrc`), like
`@angleos/brand`.

## JSON-LD

Every builder takes plain input and returns a schema.org node. When the node breaks one of Google's documented rules,
the builder throws a `SeoError` whose `issues` list every problem. Wrap the nodes with `jsonLd()` into one document:
a single node with `@context`, or a `@graph` when there are several.

```js
import { jsonLd, organization, website } from "@angleos/seo";

const org = organization({
  name: "Angle",
  url: "https://anglehq.net/",
  logo: "https://anglehq.net/logo.png",
  description: "Software for small teams.",
  disambiguatingDescription: "Software company in Oklahoma City, not the geometry term",
  sameAs: ["https://github.com/AngleOS", "https://www.linkedin.com/company/anglehq"],
  founder: { name: "Jane Doe", url: "https://anglehq.net/about" },
  address: { addressLocality: "Oklahoma City", addressRegion: "OK", addressCountry: "US" },
});
const site = website({ name: "Angle", url: "https://anglehq.net/", publisher: org });

jsonLd(org, site); // { "@context": "https://schema.org", "@graph": [ … ] }
```

| Builder | Google's rich result | Angle requires | Notes |
|---|---|---|---|
| `organization()` | [Organization](https://developers.google.com/search/docs/appearance/structured-data/organization) | `name`, `url` | `@id` defaults to `<url>#organization`. Takes `type` for a subtype (`Corporation`, `NGO`…). |
| `website()` | [Site names](https://developers.google.com/search/docs/appearance/site-names) | `name`, `url` | Put it on the home page only. `publisher: org` becomes `{"@id": …}`. |
| `softwareApplication()` | [Software app](https://developers.google.com/search/docs/appearance/structured-data/software-app) | `name`, `offers.price` | `0` for a free app. Takes `type: "WebApplication"` or `"MobileApplication"`. |
| `article()` | [Article](https://developers.google.com/search/docs/appearance/structured-data/article) | `headline`, `datePublished`, `author` | `type: "BlogPosting"` or `"NewsArticle"`. A `Date` becomes a UTC ISO string. |
| `breadcrumbList(items)` | [Breadcrumb](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb) | 2+ items, each with a `url` but the last | Positions are numbered for you. |
| `faqPage(items)` | none since 2026-05-07 | 1+ `{ question, answer }` | Google dropped FAQ rich results. The markup is still valid schema.org. |
| `localBusiness()` | [Local business](https://developers.google.com/search/docs/appearance/structured-data/local-business) | `name`, `address` | Use the most specific `type` (`ProfessionalService`, `Restaurant`…). `openingHours: [{ dayOfWeek, opens, closes }]`. |

Each builder takes `extra` for properties it doesn't name. Unknown input keys also pass through unchanged, so any
schema.org property works. `ref(node)` returns `{"@id": …}` for pointing at a node elsewhere in the graph.

### Errors and warnings

`validateJsonLd(data)` checks a node, a list of nodes, or a parsed `<script>` document and returns
`{ errors, warnings }`. Each issue is `{ severity, type, path, message }`, for example
`{ path: "Article.author[1].name", message: "is required" }`.

- **Errors** are what Google can't use: a missing required property, a relative URL, a date that isn't ISO 8601, a
  rating outside its scale, breadcrumb positions out of order. Builders throw on these.
- **Warnings** are a missing recommended property, or markup Google ignores. A WebSite `SearchAction` is one: Google
  retired the sitelinks search box in November 2024. A `VideoGame` without a second app type is another. Builders
  never throw on warnings. To fail a build on them, run `validateJsonLd()` in the site's tests.

A `SoftwareApplication` without `aggregateRating` or `review` gets a warning, not an error. Google shows the rich
result only with one of them, but they must come from real reviews, so leave them off until there are some.

The tests run every builder against Google's own examples (`tests/fixtures/google/`). Each example validates with no
errors or warnings, and the builders reproduce it exactly.

## Head tags

`headTags(input)` returns the tags in order as `{ tag, attrs, text?, json? }`. `renderHead(input)` returns them as
HTML. Both throw a `SeoError` listing every problem: an empty title, a relative URL, a canonical with a `#fragment`, a
bad or repeated hreflang code (`en-UK` instead of `en-GB`), or alternates that leave out the page itself.

```js
renderHead({
  title: "Pricing",
  titleTemplate: "%s · Angle",
  description: "Plans for teams of every size.",
  canonical: "https://anglehq.net/pricing",
  alternates: [
    { hreflang: "en", href: "https://anglehq.net/pricing" },
    { hreflang: "es", href: "https://anglehq.net/es/pricing" },
    { hreflang: "x-default", href: "https://anglehq.net/pricing" },
  ],
  openGraph: { siteName: "Angle", image: { url: "https://anglehq.net/og/pricing.png", width: 1200, height: 630, alt: "" } },
  twitter: { site: "@angle" },
  jsonLd: [org, site],
});
```

Defaults:

- `og:title`, `og:description` and `og:url` repeat the page's title (without the template), description and
  canonical. `og:type` is `website`.
- `twitter:card` is `summary_large_image` when there's an image, else `summary`. X reads `og:*` for the rest, so
  `twitter.title`, `description` and `image` are only for overrides.
- An indexable page gets no robots tag. `noindex: true` writes `noindex` and drops the canonical and hreflang links,
  since those contradict it. `robots` takes Google's directives as an object
  (`{ maxSnippet: -1, maxImagePreview: "large" }`) or a string.
- `jsonLd` takes a document, a node, or a list of nodes. They become one `<script type="application/ld+json">` with a
  `@graph`, escaped so text like `</script>` in a description can't end the element.
- `openGraph: false` and `twitter: false` leave those tags out.

### Astro

```astro
---
import Head from "@angleos/seo/astro";
import { organization, website } from "@angleos/seo";

const org = organization({ name: "Angle", url: "https://anglehq.net/" });
const site = website({ name: "Angle", url: "https://anglehq.net/", publisher: org });
---
<head>
  <meta charset="utf-8" />
  <Head title="Pricing" titleTemplate="%s · Angle" canonical={new URL(Astro.url.pathname, Astro.site)} jsonLd={[org, site]} />
</head>
```

`<Head>` takes the same props as `renderHead()`.

### React

```jsx
import { SeoHead, JsonLd } from "@angleos/seo/react";

<SeoHead title="Pricing" titleTemplate="%s · Angle" canonical="https://anglehq.net/pricing" />
<JsonLd data={[org, site]} />
```

React 19 moves `<title>`, `<meta>` and `<link>` into `<head>` wherever they render. The JSON-LD `<script>` stays where
it renders, and Google reads it in `<body>` too. `react` is an optional peer dependency (19 or later) that only
`@angleos/seo/react` needs.

## Sitemaps and robots.txt

```js
import { robotsTxt, sitemap } from "@angleos/seo";

sitemap(
  [
    { loc: "/", lastmod: "2026-12-01" },
    { loc: "/pricing", lastmod: pricingUpdatedAt }, // a Date is written in UTC
    "/about", // no lastmod
  ],
  { baseUrl: "https://anglehq.net" },
);

robotsTxt({
  rules: [{ userAgent: "*", allow: ["/"], disallow: ["/admin/"] }],
  sitemaps: ["/sitemap.xml"],
  baseUrl: "https://anglehq.net",
});
```

`sitemap()` throws a `SeoError` listing every problem:

- a URL listed twice, or URLs on more than one host
- a URL that isn't http(s), or is 2,048 characters or longer
- a `lastmod` that isn't W3C Datetime, has a time but no zone, or is more than a day in the future
- more than 50,000 URLs (`MAX_SITEMAP_URLS`) or 50 MB (`MAX_SITEMAP_BYTES`)

Above those limits, split the URLs over several sitemaps and list them with `sitemapIndex()`. `latestLastmod(...values)`
picks the newest date, for an index entry or a section page.

Give `lastmod` the date the page's content last changed, never the build time. Google uses lastmod only "if it's
consistently and verifiably (for example by comparing to the last modification of the page) accurate"
([Build a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap#xml)).
Leave `lastmod` out when the real date isn't known. A page's frontmatter, CMS record or data file is a better source
than git history, which shallow CI checkouts don't have. The builders don't offer `<priority>` or `<changefreq>`,
which Google ignores.

`robotsTxt()` with no arguments lets every crawler in (`User-agent: *` / `Allow: /`). Paths must start with `/` or `*`.

## Types

TypeScript declarations ship with the package, covering every builder's input (`OrganizationInput`, `ArticleInput`…),
`HeadInput`, `SitemapEntry`, `RobotsInput` and `JsonLdIssue`. `tests/types.ts` checks that they accept valid input and
reject invalid input.
