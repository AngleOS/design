import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_SITEMAP_URLS, SeoError, latestLastmod, robotsTxt, sitemap, sitemapIndex } from "../src/index.mjs";

const now = new Date("2026-12-18T12:00:00Z");

test("sitemap() writes urls with lastmod, resolving paths against baseUrl", () => {
  const xml = sitemap(
    ["/", { loc: "/pricing", lastmod: "2026-12-01" }, { loc: "https://anglehq.net/blog?tag=a&b", lastmod: new Date("2026-12-02T10:00:00Z") }, { loc: "/about", lastmod: null }],
    { baseUrl: "https://anglehq.net", now },
  );
  assert.equal(
    xml,
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://anglehq.net/</loc>
  </url>
  <url>
    <loc>https://anglehq.net/pricing</loc>
    <lastmod>2026-12-01</lastmod>
  </url>
  <url>
    <loc>https://anglehq.net/blog?tag=a&amp;b</loc>
    <lastmod>2026-12-02T10:00:00Z</lastmod>
  </url>
  <url>
    <loc>https://anglehq.net/about</loc>
  </url>
</urlset>
`,
  );
  assert.equal(sitemap([], { now }), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n');
});

test("sitemap() writes hreflang alternates as xhtml:link", () => {
  const alternates = [
    { hreflang: "en", href: "/docs" },
    { hreflang: "es", href: "/es/docs" },
  ];
  const xml = sitemap([{ loc: "/docs", alternates }, { loc: "/es/docs", alternates }], { baseUrl: "https://anglehq.net", now });
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/);
  assert.equal(xml.match(/<xhtml:link rel="alternate" hreflang="es" href="https:\/\/anglehq\.net\/es\/docs"\/>/g).length, 2);
  assert.throws(() => sitemap([{ loc: "/fr/docs", alternates }], { baseUrl: "https://anglehq.net", now }), /must include https:\/\/anglehq\.net\/fr\/docs itself/);
});

test("sitemap() lists every problem at once", () => {
  try {
    sitemap(
      [
        "pricing",
        "https://anglehq.net/a",
        "https://anglehq.net/a",
        "https://ai.anglehq.net/",
        { loc: "https://anglehq.net/b", lastmod: "2027-02-01" },
        { loc: "https://anglehq.net/c", lastmod: "2026-12-01T10:00:00" },
        { loc: "https://anglehq.net/d", lastmod: "last week" },
        { lastmod: "2026-01-01" },
        { loc: "https://anglehq.net/e", alternates: [{ hreflang: "en-UK!", href: "https://anglehq.net/e" }] },
      ],
      { now },
    );
    assert.fail("expected a SeoError");
  } catch (e) {
    assert.ok(e instanceof SeoError);
    assert.deepEqual(
      e.issues.map((p) => p.replace(/ .*/, "")),
      [
        "entries[0].loc",
        "https://anglehq.net/a",
        "https://anglehq.net/b",
        "https://anglehq.net/c",
        "https://anglehq.net/d",
        "entries[7]",
        "https://anglehq.net/e",
        "sitemap()",
      ],
    );
    assert.match(e.message, /listed twice/);
    assert.match(e.message, /in the future/);
    assert.match(e.message, /no zone/);
    assert.match(e.message, /on 2 hosts/);
  }
  assert.throws(() => sitemap(Array.from({ length: MAX_SITEMAP_URLS + 1 }, (_, i) => `https://a.example/${i}`)), /sitemapIndex/);
  assert.throws(() => sitemap(["/"], { baseUrl: "/relative" }), /baseUrl must be an absolute/);
  assert.throws(() => sitemap(["ftp://anglehq.net/file"]), /http\(s\)/);
  assert.throws(() => sitemap(`https://anglehq.net/`), /takes an array/);
});

test("a lastmod up to a day ahead passes, for clocks that disagree", () => {
  assert.doesNotThrow(() => sitemap([{ loc: "https://anglehq.net/", lastmod: "2026-12-19T06:00:00Z" }], { now }));
  assert.throws(() => sitemap([{ loc: "https://anglehq.net/", lastmod: new Date("2026-12-20T00:00:00Z") }], { now }), /future/);
});

test("sitemapIndex() lists sitemaps", () => {
  const xml = sitemapIndex(["/sitemap-pages.xml", { loc: "/sitemap-blog.xml", lastmod: "2026-12-10" }], { baseUrl: "https://anglehq.net", now });
  assert.equal(
    xml,
    `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>https://anglehq.net/sitemap-pages.xml</loc>
  </sitemap>
  <sitemap>
    <loc>https://anglehq.net/sitemap-blog.xml</loc>
    <lastmod>2026-12-10</lastmod>
  </sitemap>
</sitemapindex>
`,
  );
  assert.throws(() => sitemapIndex([]), SeoError);
  assert.throws(() => sitemapIndex(["https://a.example/s.xml", "https://a.example/s.xml"]), /listed twice/);
});

test("latestLastmod() returns the newest value as given", () => {
  const d = new Date("2026-12-05T00:00:00Z");
  assert.equal(latestLastmod("2026-12-01", [d, null], undefined, "2026-11-30T23:00:00-05:00"), d);
  assert.equal(latestLastmod("2026-12-06", d), "2026-12-06");
  assert.equal(latestLastmod(), undefined);
  assert.throws(() => latestLastmod("yesterday"), SeoError);
});

test("robotsTxt() lets every crawler in by default and lists sitemaps", () => {
  assert.equal(robotsTxt(), "User-agent: *\nAllow: /\n");
  assert.equal(
    robotsTxt({
      rules: [
        { userAgent: "*", allow: ["/"], disallow: ["/admin/", "/*.json$"] },
        { userAgent: ["GPTBot", "CCBot"], disallow: ["/private/"], crawlDelay: 10 },
      ],
      sitemaps: ["/sitemap.xml", "https://anglehq.net/sitemap-blog.xml"],
      baseUrl: "https://anglehq.net",
    }),
    `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /*.json$

User-agent: GPTBot
User-agent: CCBot
Disallow: /private/
Crawl-delay: 10

Sitemap: https://anglehq.net/sitemap.xml
Sitemap: https://anglehq.net/sitemap-blog.xml
`,
  );
  assert.throws(() => robotsTxt({ rules: [{ userAgent: "*", disallow: ["admin"] }] }), /must start with \//);
  assert.throws(() => robotsTxt({ rules: [{ userAgent: "", allow: ["/"] }] }), /needs a userAgent/);
  assert.throws(() => robotsTxt({ rules: [{ userAgent: "*" }] }), /needs allow or disallow/);
  assert.throws(() => robotsTxt({ rules: [] }), /at least one group/);
  assert.throws(() => robotsTxt({ sitemaps: ["/sitemap.xml"] }), /absolute URL/);
});
