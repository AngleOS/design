import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  SeoError,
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
} from "../src/index.mjs";

// Google's own examples, copied verbatim from the page in each fixture's "source".
const google = (name) => JSON.parse(readFileSync(new URL(`./fixtures/google/${name}.json`, import.meta.url), "utf8")).data;
const clone = (value) => structuredClone(value);
const paths = (issues) => issues.map((i) => i.path);

for (const name of ["organization", "website", "software-app", "article", "breadcrumb", "local-business"]) {
  test(`Google's ${name} example passes with no errors or warnings`, () => {
    assert.deepEqual(validateJsonLd(google(name)), { errors: [], warnings: [] });
  });
}

test("organization() reproduces Google's example", () => {
  const built = organization({
    id: null,
    url: "https://www.example.com",
    sameAs: ["https://example.net/profile/example1234", "https://example.org/example1234"],
    logo: "https://www.example.com/images/logo.png",
    name: "Example Corporation",
    description: "The example corporation is well-known for producing high-quality widgets",
    email: "contact@example.com",
    telephone: "+47-99-999-9999",
    address: { streetAddress: "Rue Improbable 99", addressLocality: "Paris", addressCountry: "FR", addressRegion: "Ile-de-France", postalCode: "75001" },
    vatID: "FR12345678901",
    iso6523Code: "0199:724500PMK2A2M1SQQ228",
  });
  assert.deepEqual(jsonLd(built), google("organization"));
});

test("website() reproduces Google's example", () => {
  assert.deepEqual(jsonLd(website({ id: null, name: "Example", url: "https://example.com/" })), google("website"));
});

test("softwareApplication() reproduces Google's example", () => {
  const built = softwareApplication({
    name: "Angry Birds",
    operatingSystem: "ANDROID",
    applicationCategory: "GameApplication",
    aggregateRating: { ratingValue: 4.6, ratingCount: 8864 },
    offers: { price: 1.0, priceCurrency: "USD" },
  });
  assert.deepEqual(jsonLd(built), google("software-app"));
});

test("article() reproduces Google's example", () => {
  const built = article({
    type: "NewsArticle",
    headline: "Title of a News Article",
    image: ["https://example.com/photos/1x1/photo.jpg", "https://example.com/photos/4x3/photo.jpg", "https://example.com/photos/16x9/photo.jpg"],
    datePublished: "2024-01-05T08:00:00+08:00",
    dateModified: "2024-02-05T09:20:00+08:00",
    author: [
      { name: "Jane Doe", url: "https://example.com/profile/janedoe123" },
      { name: "John Doe", url: "https://example.com/profile/johndoe123" },
    ],
  });
  assert.deepEqual(jsonLd(built), google("article"));
});

test("breadcrumbList() reproduces Google's example", () => {
  const built = breadcrumbList([
    { name: "Books", url: "https://example.com/books" },
    { name: "Science Fiction", url: "https://example.com/books/sciencefiction" },
    { name: "Award Winners" },
  ]);
  assert.deepEqual(jsonLd(built), google("breadcrumb"));
});

test("localBusiness() reproduces Google's example", () => {
  const example = google("local-business");
  const built = localBusiness({
    type: "Restaurant",
    id: null,
    image: example.image,
    name: "Dave's Steak House",
    address: { streetAddress: "148 W 51st St", addressLocality: "New York", addressRegion: "NY", postalCode: "10019", addressCountry: "US" },
    review: example.review,
    geo: { latitude: 40.761293, longitude: -73.982294 },
    url: "https://www.example.com/restaurant-locations/manhattan",
    telephone: "+12122459600",
    servesCuisine: "American",
    priceRange: "$$$",
    openingHours: [
      { dayOfWeek: ["Monday", "Tuesday"], opens: "11:30", closes: "22:00" },
      { dayOfWeek: ["Wednesday", "Thursday", "Friday"], opens: "11:30", closes: "23:00" },
      { dayOfWeek: "Saturday", opens: "16:00", closes: "23:00" },
      { dayOfWeek: "Sunday", opens: "16:00", closes: "22:00" },
    ],
    menu: "https://www.example.com/menu",
  });
  assert.deepEqual(jsonLd(built), example);
});

test("organization() carries founder, disambiguatingDescription and a default @id", () => {
  const org = organization({
    name: "Angle",
    url: "https://anglehq.net/",
    description: "Angle builds software.",
    disambiguatingDescription: "Software company in Oklahoma City",
    logo: { url: "https://anglehq.net/logo.png", width: 512, height: 512 },
    sameAs: ["https://github.com/AngleOS"],
    founder: { name: "A. Founder", url: "https://anglehq.net/about" },
    foundingDate: new Date("2024-03-01T00:00:00Z"),
    address: { addressLocality: "Oklahoma City", addressRegion: "OK", addressCountry: "US" },
    extra: { knowsAbout: ["Software engineering"] },
  });
  assert.equal(org["@id"], "https://anglehq.net/#organization");
  assert.equal(org.disambiguatingDescription, "Software company in Oklahoma City");
  assert.deepEqual(org.founder, { "@type": "Person", name: "A. Founder", url: "https://anglehq.net/about" });
  assert.deepEqual(org.logo, { "@type": "ImageObject", url: "https://anglehq.net/logo.png", width: 512, height: 512 });
  assert.equal(org.foundingDate, "2024-03-01");
  assert.equal(org.address["@type"], "PostalAddress");
  assert.deepEqual(org.knowsAbout, ["Software engineering"]);
  assert.equal(Object.hasOwn(org, "extra"), false);
  assert.deepEqual(validateJsonLd(org), { errors: [], warnings: [] });
});

test("website() points its publisher at the organization by @id, and the graph holds both", () => {
  const org = organization({ name: "Angle", url: "https://anglehq.net/" });
  const site = website({ name: "Angle", url: "https://anglehq.net/", publisher: org, alternateName: ["AngleHQ"] });
  assert.deepEqual(site.publisher, { "@id": "https://anglehq.net/#organization" });
  const doc = jsonLd(org, site, false, null);
  assert.equal(doc["@context"], "https://schema.org");
  assert.deepEqual(doc["@graph"].map((n) => n["@type"]), ["Organization", "WebSite"]);
  assert.deepEqual(ref("https://anglehq.net/#website"), { "@id": "https://anglehq.net/#website" });
  assert.throws(() => ref({ "@type": "Thing" }), SeoError);
});

test("article() turns Dates into ISO strings and string authors into People", () => {
  const post = article({
    type: "BlogPosting",
    headline: "Shipping",
    datePublished: new Date("2026-01-02T03:04:05Z"),
    author: "Jane Doe",
    publisher: "https://anglehq.net/#organization",
  });
  assert.equal(post.datePublished, "2026-01-02T03:04:05.000Z");
  assert.deepEqual(post.author, { "@type": "Person", name: "Jane Doe" });
  assert.deepEqual(post.publisher, { "@id": "https://anglehq.net/#organization" });
  // A name with no url or sameAs is allowed, but Google recommends one.
  assert.deepEqual(paths(validateJsonLd(post).warnings), ["BlogPosting.image", "BlogPosting.dateModified", "BlogPosting.author.url"]);
});

test("faqPage() builds Questions with accepted Answers", () => {
  const faq = faqPage([{ question: "Is it free?", answer: "Yes." }], { url: "https://example.com/faq" });
  assert.deepEqual(faq, {
    "@type": "FAQPage",
    url: "https://example.com/faq",
    mainEntity: [{ "@type": "Question", name: "Is it free?", acceptedAnswer: { "@type": "Answer", text: "Yes." } }],
  });
  assert.throws(() => faqPage([]), /mainEntity needs at least one Question/);
  assert.throws(() => faqPage([{ question: "Why?" }]), /acceptedAnswer\.text is required/);
});

test("builders throw a SeoError listing every problem", () => {
  assert.throws(() => organization({ name: "Angle" }), /organization\(\) needs url/);
  assert.throws(() => organization({ name: "Angle", url: "/about" }), /absolute/);
  assert.throws(() => website({ name: "Angle", url: "anglehq.net" }), SeoError);
  assert.throws(() => softwareApplication({ name: "App", offers: { price: "free" } }), /offers\.price must be a number/);
  assert.throws(() => article({ headline: "x", datePublished: "January 5", author: "Jane" }), /ISO 8601/);
  assert.throws(() => article({ headline: "x", datePublished: "2024-02-01", dateModified: "2024-01-01", author: "Jane" }), /dateModified is before datePublished/);
  assert.throws(() => breadcrumbList([{ name: "Home", url: "https://example.com/" }]), /at least two ListItems/);
  assert.throws(() => breadcrumbList([{ name: "Home" }, { name: "Docs" }]), /itemListElement\[0\]\.item is required/);
  assert.throws(() => localBusiness({ name: "Shop" }), /localBusiness\(\) needs address/);
  const error = (() => {
    try {
      localBusiness({ name: "Shop", address: {}, geo: { latitude: 100, longitude: 0 }, openingHours: { dayOfWeek: "Mon", opens: "9am", closes: "17:00" } });
    } catch (e) {
      return e;
    }
  })();
  assert.ok(error instanceof SeoError);
  assert.deepEqual(paths(error.issues), ["LocalBusiness.geo.latitude", "LocalBusiness.openingHoursSpecification[0].dayOfWeek", "LocalBusiness.openingHoursSpecification[0].opens"]);
});

test("validateJsonLd() flags what Google says it ignores or no longer shows", () => {
  const site = { ...google("website"), url: "https://example.com/blog/", potentialAction: { "@type": "SearchAction", target: "https://example.com/?q={q}" } };
  assert.deepEqual(paths(validateJsonLd(site).warnings), ["WebSite.url", "WebSite.potentialAction"]);

  const game = { ...google("software-app"), "@type": "VideoGame" };
  assert.deepEqual(paths(validateJsonLd(game).warnings), ["VideoGame.@type"]);
  assert.deepEqual(validateJsonLd({ ...game, "@type": ["VideoGame", "MobileApplication"] }).warnings, []);

  const unrated = clone(google("software-app"));
  delete unrated.aggregateRating;
  unrated.applicationCategory = "Games";
  assert.deepEqual(validateJsonLd(unrated).errors, []);
  assert.deepEqual(paths(validateJsonLd(unrated).warnings), ["SoftwareApplication.aggregateRating", "SoftwareApplication.applicationCategory"]);
});

test("validateJsonLd() reports malformed values as errors", () => {
  const app = clone(google("software-app"));
  app.aggregateRating = { "@type": "AggregateRating", ratingValue: 6 };
  delete app.offers;
  assert.deepEqual(paths(validateJsonLd(app).errors), ["SoftwareApplication.offers", "SoftwareApplication.aggregateRating.ratingCount", "SoftwareApplication.aggregateRating.ratingValue"]);

  const crumbs = clone(google("breadcrumb"));
  crumbs.itemListElement[1].position = 3;
  crumbs.itemListElement[0].item = "/books";
  delete crumbs.itemListElement[1].name;
  assert.deepEqual(paths(validateJsonLd(crumbs).errors), ["BreadcrumbList.itemListElement[0].item", "BreadcrumbList.itemListElement[1].position", "BreadcrumbList.itemListElement[1].name"]);

  const news = clone(google("article"));
  news.datePublished = "2024-01-05T08:00:00";
  news.author[1] = { "@type": "Person" };
  news.image[0] = "photos/1x1.jpg";
  assert.deepEqual(paths(validateJsonLd(news).errors), ["NewsArticle.image[0]", "NewsArticle.author[1].name"]);
  assert.deepEqual(paths(validateJsonLd(news).warnings), ["NewsArticle.datePublished"]);

  const org = clone(google("organization"));
  org.telephone = "99-999-9999";
  org.address.addressCountry = "France";
  org.logo = "logo.png";
  assert.deepEqual(paths(validateJsonLd(org).errors), ["Organization.logo"]);
  assert.deepEqual(paths(validateJsonLd(org).warnings), ["Organization.telephone", "Organization.address.addressCountry"]);

  const shop = clone(google("local-business"));
  delete shop.address;
  shop.geo.longitude = -73.98;
  shop.openingHoursSpecification[0].closes = "24:00";
  assert.deepEqual(paths(validateJsonLd(shop).errors), ["Restaurant.address", "Restaurant.openingHoursSpecification[0].closes"]);
  assert.deepEqual(paths(validateJsonLd(shop).warnings), ["Restaurant.geo.longitude"]);
});

test("validateJsonLd() reads @graph documents, lists and references", () => {
  const doc = { "@context": "https://schema.org", "@graph": [google("organization"), { "@id": "https://www.example.com/#org" }, { name: "no type" }] };
  assert.deepEqual(validateJsonLd(doc).errors, [{ severity: "error", type: "node", path: "node.@type", message: "is required" }]);
  assert.deepEqual(validateJsonLd([google("website"), google("breadcrumb")]), { errors: [], warnings: [] });
  assert.deepEqual(paths(validateJsonLd({ ...google("website"), "@context": "http://example.com" }).warnings), ["@context"]);
  assert.deepEqual(paths(validateJsonLd("nope").errors), ["document"]);
  // Types without rich-result rules pass unchecked.
  assert.deepEqual(validateJsonLd({ "@type": "Event" }), { errors: [], warnings: [] });
});

test("serializeJsonLd() can't close its script element", () => {
  const node = { "@type": "Thing", name: "</script><script>alert(1)</script> &  " };
  const json = serializeJsonLd(node);
  assert.equal(json.includes("<"), false);
  assert.equal(json.includes(">"), false);
  assert.equal(json.includes("&"), false);
  assert.equal(json.includes(" "), false);
  assert.deepEqual(JSON.parse(json), node);
  assert.equal(jsonLdScript(node), `<script type="application/ld+json">${json}</script>`);
});

test("jsonLd() needs a node and drops nested @context", () => {
  assert.throws(() => jsonLd(), SeoError);
  assert.deepEqual(jsonLd([google("website")]), google("website"));
  assert.equal(jsonLd(google("website"), google("breadcrumb"))["@graph"][0]["@context"], undefined);
});
