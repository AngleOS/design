import assert from "node:assert/strict";
// CI path-filter demo for AngleOS/design#393: never merge.
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SeoError, formatTitle, headTags, organization, renderHead, robotsContent, website } from "../src/index.mjs";
import { JsonLd, SeoHead } from "../src/react.mjs";

const page = {
  title: "Pricing",
  titleTemplate: "%s · Angle",
  description: "Plans for teams of every size.",
  canonical: "https://anglehq.net/pricing",
  openGraph: { siteName: "Angle", image: { url: "https://anglehq.net/og/pricing.png", width: 1200, height: 630, alt: "Angle pricing" } },
  twitter: { site: "@angle" },
};

test("renderHead() writes a page's tags in order", () => {
  assert.equal(
    renderHead(page),
    [
      "<title>Pricing · Angle</title>",
      '<meta name="description" content="Plans for teams of every size.">',
      '<link rel="canonical" href="https://anglehq.net/pricing">',
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="Angle">',
      '<meta property="og:title" content="Pricing">',
      '<meta property="og:description" content="Plans for teams of every size.">',
      '<meta property="og:url" content="https://anglehq.net/pricing">',
      '<meta property="og:image" content="https://anglehq.net/og/pricing.png">',
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:image:alt" content="Angle pricing">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="twitter:site" content="@angle">',
    ].join("\n"),
  );
});

test("an indexable page gets no robots tag; noindex drops the canonical and hreflang", () => {
  assert.equal(headTags(page).some((t) => t.attrs?.name === "robots"), false);
  const hidden = headTags({ ...page, noindex: true, alternates: [{ hreflang: "en", href: "https://anglehq.net/pricing" }] });
  assert.deepEqual(hidden.find((t) => t.attrs?.name === "robots")?.attrs, { name: "robots", content: "noindex" });
  assert.equal(hidden.some((t) => t.attrs?.rel === "canonical" || t.attrs?.rel === "alternate"), false);
  assert.equal(headTags({ ...page, robots: "none" }).some((t) => t.attrs?.rel === "canonical"), false);
  // og:url still needs a URL to point at; without the canonical it's left out.
  assert.equal(hidden.some((t) => t.attrs?.property === "og:url"), false);
});

test("robotsContent() writes Google's directives", () => {
  assert.equal(robotsContent({}), undefined);
  assert.equal(robotsContent({ index: true, follow: true }), undefined);
  assert.equal(
    robotsContent({ follow: false, nosnippet: true, maxSnippet: -1, maxImagePreview: "large", maxVideoPreview: 0, unavailableAfter: "2027-01-01" }),
    "nofollow, nosnippet, max-snippet:-1, max-image-preview:large, max-video-preview:0, unavailable_after:2027-01-01",
  );
  assert.equal(robotsContent("noindex, nofollow"), "noindex, nofollow");
  assert.throws(() => robotsContent({ maxImagePreview: "huge" }), SeoError);
  assert.equal(headTags({ ...page, noindex: true, robots: { maxSnippet: 50 } }).find((t) => t.attrs?.name === "robots").attrs.content, "noindex, max-snippet:50");
});

test("formatTitle() takes a %s template or a function", () => {
  assert.equal(formatTitle("Home"), "Home");
  assert.equal(formatTitle("Docs", "%s | Angle"), "Docs | Angle");
  assert.equal(formatTitle("Docs", (t) => `${t.toUpperCase()}!`), "DOCS!");
  assert.throws(() => formatTitle("Docs", "Angle"), /must contain %s/);
});

test("hreflang alternates include the page and use valid codes", () => {
  const alternates = [
    { hreflang: "en-US", href: "https://anglehq.net/pricing" },
    { hreflang: "es", href: "https://anglehq.net/es/pricing" },
    { hreflang: "x-default", href: "https://anglehq.net/pricing" },
  ];
  const links = headTags({ ...page, alternates }).filter((t) => t.attrs?.rel === "alternate");
  assert.deepEqual(links.map((l) => l.attrs), alternates.map((a) => ({ rel: "alternate", ...a })));
  assert.throws(() => headTags({ ...page, alternates: alternates.slice(1, 2) }), /must include the page itself/);
  assert.throws(() => headTags({ ...page, alternates: [...alternates, { hreflang: "en-UK", href: "https://anglehq.net/uk/pricing" }] }), /code is GB/);
  assert.throws(() => headTags({ ...page, alternates: [...alternates, { hreflang: "english", href: "https://anglehq.net/en" }] }), /isn't a language code/);
  assert.throws(() => headTags({ ...page, alternates: [...alternates, { hreflang: "ES", href: "https://anglehq.net/es2" }] }), /listed twice/);
});

test("headTags() lists every problem at once", () => {
  try {
    headTags({ title: " ", canonical: "/pricing", openGraph: { image: "og.png" }, twitter: { image: "x.png" } });
    assert.fail("expected a SeoError");
  } catch (e) {
    assert.ok(e instanceof SeoError);
    assert.equal(e.issues.length, 4);
    assert.match(e.message, /title is required/);
    assert.match(e.message, /canonical must be an absolute/);
    assert.match(e.message, /openGraph\.image\.url/);
    assert.match(e.message, /twitter\.image/);
  }
  assert.throws(() => headTags({ title: "x", canonical: "https://anglehq.net/#top" }), /#fragment/);
});

test("Open Graph and X tags can be switched off or overridden", () => {
  const bare = headTags({ title: "x", openGraph: false, twitter: false });
  assert.deepEqual(bare, [{ tag: "title", text: "x" }]);
  const post = headTags({
    title: "Shipping",
    canonical: "https://anglehq.net/blog/shipping",
    openGraph: { type: "article", article: { publishedTime: new Date("2026-01-02T00:00:00Z"), author: ["Jane", "John"], tag: "news" } },
    twitter: { card: "summary", title: "Shipping, fast" },
  });
  const content = (key) => post.filter((t) => t.attrs?.property === key || t.attrs?.name === key).map((t) => t.attrs.content);
  assert.deepEqual(content("og:type"), ["article"]);
  assert.deepEqual(content("article:published_time"), ["2026-01-02T00:00:00.000Z"]);
  assert.deepEqual(content("article:author"), ["Jane", "John"]);
  assert.deepEqual(content("twitter:card"), ["summary"]);
  assert.deepEqual(content("twitter:title"), ["Shipping, fast"]);
});

test("JSON-LD nodes become one escaped @graph script", () => {
  const org = organization({ name: "Angle", url: "https://anglehq.net/", description: "</script><b>" });
  const site = website({ name: "Angle", url: "https://anglehq.net/", publisher: org });
  const scripts = headTags({ ...page, jsonLd: [org, site, false] }).filter((t) => t.tag === "script");
  assert.equal(scripts.length, 1);
  assert.deepEqual(JSON.parse(scripts[0].json)["@graph"].map((n) => n["@type"]), ["Organization", "WebSite"]);
  const html = renderHead({ ...page, jsonLd: org });
  assert.equal(html.includes("</script><b>"), false);
  assert.match(html, /<script type="application\/ld\+json">\{"@context":"https:\/\/schema\.org","@type":"Organization"/);
});

test("attribute values are escaped", () => {
  const html = renderHead({ title: `"Quotes" & <tags>`, description: `a "b" <c>`, openGraph: false, twitter: false });
  assert.equal(html, '<title>&quot;Quotes&quot; &amp; &lt;tags&gt;</title>\n<meta name="description" content="a &quot;b&quot; &lt;c&gt;">');
});

test("the React adapter renders the same tags", () => {
  const input = { ...page, alternates: [{ hreflang: "en", href: "https://anglehq.net/pricing" }], jsonLd: organization({ name: "Angle", url: "https://anglehq.net/" }) };
  const markup = renderToStaticMarkup(createElement(SeoHead, input));
  // React closes void tags with "/>" and spells hreflang "hrefLang" (HTML attribute names are case-insensitive), so
  // compare tag by tag, ignoring case in attribute names.
  const lower = markup.replace(/ ([a-zA-Z:-]+)="/g, (_, name) => ` ${name.toLowerCase()}="`);
  for (const tag of headTags(input)) {
    if (tag.tag === "title") assert.ok(markup.includes(`<title>${tag.text}</title>`));
    else if (tag.tag === "script") assert.ok(markup.includes(`<script type="application/ld+json">${tag.json}</script>`));
    else for (const [k, v] of Object.entries(tag.attrs)) assert.ok(lower.includes(`${k}="${v}"`), `${k}="${v}" in ${markup}`);
  }
  assert.equal((markup.match(/<(title|meta|link|script)\b/g) ?? []).length, headTags(input).length);
  const script = renderToStaticMarkup(createElement(JsonLd, { data: [organization({ name: "A", url: "https://a.example/" }), null] }));
  assert.match(script, /^<script type="application\/ld\+json">\{"@context":"https:\/\/schema\.org","@type":"Organization"/);
});
