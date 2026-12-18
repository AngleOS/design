// Typed JSON-LD builders and a validator for the schema.org types Google documents rich results for
// (https://developers.google.com/search/docs/appearance/structured-data/search-gallery).
//
// validateJsonLd() reports Google's rules: a missing required property is an error, a missing recommended one a
// warning, and so is anything Google says it ignores or no longer shows. A malformed value (a relative URL, a date
// that isn't ISO 8601, a breadcrumb position out of order) is an error. The builders take what Angle requires on top
// (an Organization's name and url, an Article's headline, datePublished and author), shape the input into schema.org
// nodes, and throw a SeoError when validateJsonLd() finds an error. Warnings never throw: read them with
// validateJsonLd(), in a site's build test.
import { SeoError, absoluteUrl, compact, isAbsoluteUrl, isoDate, list, parseIsoDate } from "./util.mjs";

export const SCHEMA_ORG = "https://schema.org";

// Types Google treats as each rich result. LocalBusiness lists the common subtypes; schema.org has more
// (https://schema.org/LocalBusiness#subtypes), so a node can also opt in with `"@type": ["LocalBusiness", "..."]`.
const ORGANIZATION_TYPES = new Set([
  "Organization", "Corporation", "OnlineStore", "OnlineBusiness", "NGO", "EducationalOrganization",
  "GovernmentOrganization", "MedicalOrganization", "NewsMediaOrganization", "SportsOrganization", "Project",
]);
const LOCAL_BUSINESS_TYPES = new Set([
  "LocalBusiness", "ProfessionalService", "Store", "Restaurant", "FoodEstablishment", "CafeOrCoffeeShop", "Bakery",
  "BarOrPub", "LegalService", "Attorney", "AccountingService", "FinancialService", "HomeAndConstructionBusiness",
  "Electrician", "Plumber", "HVACBusiness", "GeneralContractor", "RoofingContractor", "AutomotiveBusiness",
  "AutoRepair", "HealthAndBeautyBusiness", "MedicalBusiness", "Dentist", "Physician", "LodgingBusiness", "Hotel",
  "RealEstateAgent", "TravelAgency", "SportsActivityLocation", "EntertainmentBusiness", "ChildCare", "Library",
  "EmploymentAgency", "InternetCafe", "SelfStorage", "ShoppingCenter", "TouristInformationCenter", "DryCleaningOrLaundry",
]);
const SOFTWARE_TYPES = new Set(["SoftwareApplication", "WebApplication", "MobileApplication", "VideoGame"]);
const ARTICLE_TYPES = new Set(["Article", "NewsArticle", "BlogPosting"]);
// https://developers.google.com/search/docs/appearance/structured-data/software-app#software-application
export const APPLICATION_CATEGORIES = Object.freeze([
  "GameApplication", "SocialNetworkingApplication", "TravelApplication", "ShoppingApplication", "SportsApplication",
  "LifestyleApplication", "BusinessApplication", "DesignApplication", "DeveloperApplication", "DriverApplication",
  "EducationalApplication", "HealthApplication", "FinanceApplication", "SecurityApplication", "BrowserApplication",
  "CommunicationApplication", "DesktopEnhancementApplication", "EntertainmentApplication", "MultimediaApplication",
  "HomeApplication", "UtilitiesApplication", "ReferenceApplication",
]);
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "PublicHolidays"];
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

// ---------------------------------------------------------------------------------------------------------------
// Validation

/** The node's types without a schema.org prefix. */
function typesOf(node) {
  return list(node?.["@type"]).map((t) => String(t).replace(/^https?:\/\/schema\.org\//, ""));
}

const has = (value) => value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0);
const text = (value) => (typeof value === "string" ? value : value?.name ?? value?.["@id"]);

/** Collects issues for one node. */
function reporter(issues, type) {
  return {
    error: (path, message) => issues.push({ severity: "error", type, path: `${type}.${path}`, message }),
    warning: (path, message) => issues.push({ severity: "warning", type, path: `${type}.${path}`, message }),
  };
}

function checkUrl(r, path, value, { severity = "error" } = {}) {
  for (const [i, v] of list(value).entries()) {
    const url = typeof v === "object" && v !== null ? v.url ?? v.contentUrl ?? v["@id"] : v;
    if (url === undefined) continue;
    if (!isAbsoluteUrl(url)) r[severity](list(value).length > 1 ? `${path}[${i}]` : path, `must be an absolute URL, got ${JSON.stringify(url)}`);
  }
}

function checkDate(r, path, value) {
  if (value === undefined) return null;
  const parsed = parseIsoDate(value);
  if (!parsed) r.error(path, `must be an ISO 8601 date, got ${JSON.stringify(value)}`);
  return parsed;
}

function checkTelephone(r, path, value) {
  if (typeof value === "string" && !value.trim().startsWith("+"))
    r.warning(path, `should start with + and the country code (Google: "include country code and area code"), got ${JSON.stringify(value)}`);
}

function checkAddress(r, path, address, { recommend }) {
  for (const [i, a] of list(address).entries()) {
    const p = list(address).length > 1 ? `${path}[${i}]` : path;
    if (typeof a !== "object" || a === null) {
      r.error(p, "must be a PostalAddress object");
      continue;
    }
    if (a.addressCountry !== undefined && !/^[A-Z]{2}$/.test(String(text(a.addressCountry))))
      r.warning(`${p}.addressCountry`, `should be a two-letter ISO 3166-1 code such as "US", got ${JSON.stringify(a.addressCountry)}`);
    for (const key of recommend) if (!has(a[key])) r.warning(`${p}.${key}`, "is recommended");
  }
}

function checkOrganization(node, r) {
  for (const key of ["name", "url", "logo", "description", "sameAs"]) if (!has(node[key])) r.warning(key, "is recommended");
  checkUrl(r, "url", node.url);
  checkUrl(r, "logo", node.logo);
  checkUrl(r, "sameAs", node.sameAs);
  checkDate(r, "foundingDate", node.foundingDate);
  checkTelephone(r, "telephone", node.telephone);
  for (const [i, c] of list(node.contactPoint).entries()) checkTelephone(r, `contactPoint[${i}].telephone`, c?.telephone);
  if (has(node.address)) checkAddress(r, "address", node.address, { recommend: [] });
  for (const [i, f] of list(node.founder).entries()) if (typeof f === "object" && !has(f.name) && !has(f["@id"])) r.error(`founder[${i}].name`, "is required");
}

function checkWebSite(node, r) {
  if (!has(node.name)) r.error("name", "is required for the site name");
  if (!has(node.url)) r.error("url", "is required for the site name");
  else if (!isAbsoluteUrl(node.url)) r.error("url", `must be an absolute URL, got ${JSON.stringify(node.url)}`);
  else if (new URL(node.url).pathname !== "/")
    r.warning("url", "should be the home page of a domain or subdomain: Google doesn't take site names from subdirectories");
  for (const action of list(node.potentialAction))
    if (typesOf(action).includes("SearchAction"))
      r.warning("potentialAction", "SearchAction does nothing: Google retired the sitelinks search box in November 2024");
}

function checkSoftware(node, r, types) {
  if (!has(node.name)) r.error("name", "is required");
  const offers = list(node.offers);
  if (offers.length === 0) r.error("offers", "is required, with offers.price (0 for a free app)");
  for (const [i, offer] of offers.entries()) {
    const p = offers.length > 1 ? `offers[${i}]` : "offers";
    if (!has(offer?.price)) r.error(`${p}.price`, "is required (0 for a free app)");
    else if (!Number.isFinite(Number(offer.price))) r.error(`${p}.price`, `must be a number, got ${JSON.stringify(offer.price)}`);
    else if (Number(offer.price) > 0 && !has(offer.priceCurrency)) r.warning(`${p}.priceCurrency`, "is recommended when the price is above 0");
  }
  // Google requires one of the two for the rich result. A warning rather than an error: the markup still describes the
  // app without them, and ratings must come from real reviews (playbook: no fake or incentivised reviews).
  if (!has(node.aggregateRating) && !has(node.review))
    r.warning("aggregateRating", "or review is required for Google's software app rich result; add them only from real reviews");
  if (has(node.aggregateRating)) checkRating(r, "aggregateRating", node.aggregateRating, { aggregate: true });
  for (const [i, review] of list(node.review).entries()) checkReview(r, `review[${i}]`, review);
  if (!has(node.applicationCategory)) r.warning("applicationCategory", "is recommended");
  else {
    const category = String(node.applicationCategory).replace(/^https?:\/\/schema\.org\//, "");
    if (!APPLICATION_CATEGORIES.includes(category))
      r.warning("applicationCategory", `isn't one Google supports (${JSON.stringify(node.applicationCategory)}); see APPLICATION_CATEGORIES`);
  }
  if (!has(node.operatingSystem)) r.warning("operatingSystem", "is recommended");
  if (types.length === 1 && types[0] === "VideoGame")
    r.warning("@type", 'VideoGame alone gets no rich result: co-type it, e.g. ["VideoGame", "MobileApplication"]');
  checkUrl(r, "url", node.url);
}

function checkRating(r, path, rating, { aggregate }) {
  if (!has(rating?.ratingValue)) r.error(`${path}.ratingValue`, "is required");
  else if (!Number.isFinite(Number(rating.ratingValue))) r.error(`${path}.ratingValue`, "must be a number");
  if (aggregate && !has(rating?.ratingCount) && !has(rating?.reviewCount)) r.error(`${path}.ratingCount`, "or reviewCount is required");
  const best = has(rating?.bestRating) ? Number(rating.bestRating) : 5;
  const worst = has(rating?.worstRating) ? Number(rating.worstRating) : 1;
  if (has(rating?.ratingValue) && (Number(rating.ratingValue) > best || Number(rating.ratingValue) < worst))
    r.error(`${path}.ratingValue`, `must be between worstRating (${worst}) and bestRating (${best})`);
}

function checkReview(r, path, review) {
  if (!has(review?.author)) r.error(`${path}.author`, "is required");
  if (!has(review?.reviewRating)) r.error(`${path}.reviewRating`, "is required");
  else checkRating(r, `${path}.reviewRating`, review.reviewRating, { aggregate: false });
}

function checkArticle(node, r) {
  for (const key of ["headline", "image", "datePublished", "dateModified", "author"]) if (!has(node[key])) r.warning(key, "is recommended");
  checkUrl(r, "image", node.image);
  const published = checkDate(r, "datePublished", node.datePublished);
  const modified = checkDate(r, "dateModified", node.dateModified);
  for (const [key, parsed] of [["datePublished", published], ["dateModified", modified]])
    if (parsed?.hasTime && !parsed.hasZone) r.warning(key, "has no time zone; Google then assumes Googlebot's");
  if (published && modified && modified.date < published.date) r.error("dateModified", "is before datePublished");
  for (const [i, author] of list(node.author).entries()) {
    const p = list(node.author).length > 1 ? `author[${i}]` : "author";
    if (typeof author === "string") r.warning(p, "should be a Person or Organization with a name and url, not a string");
    else if (!has(author?.name) && !has(author?.["@id"])) r.error(`${p}.name`, "is required");
    else if (!has(author?.["@id"]) && !has(author?.url) && !has(author?.sameAs)) r.warning(`${p}.url`, "(or sameAs) is recommended");
  }
}

function checkBreadcrumbs(node, r) {
  const items = list(node.itemListElement);
  if (items.length < 2) r.error("itemListElement", "needs at least two ListItems");
  items.forEach((item, i) => {
    const p = `itemListElement[${i}]`;
    if (!Number.isInteger(item?.position)) r.error(`${p}.position`, "is required, an integer");
    else if (item.position !== i + 1) r.error(`${p}.position`, `is ${item.position}; positions run 1, 2, 3… in trail order`);
    const named = has(item?.name) || (typeof item?.item === "object" && has(item?.item?.name));
    if (!named) r.error(`${p}.name`, "is required");
    if (!has(item?.item)) {
      if (i < items.length - 1) r.error(`${p}.item`, "is required on every item but the last");
    } else checkUrl(r, `${p}.item`, item.item);
  });
}

function checkFaq(node, r) {
  const questions = list(node.mainEntity);
  if (questions.length === 0) r.error("mainEntity", "needs at least one Question");
  questions.forEach((q, i) => {
    const p = `mainEntity[${i}]`;
    if (!typesOf(q).includes("Question")) r.error(`${p}.@type`, "must be Question");
    if (!has(q?.name)) r.error(`${p}.name`, "is required, the question's full text");
    if (!has(q?.acceptedAnswer?.text)) r.error(`${p}.acceptedAnswer.text`, "is required, the answer's full text");
  });
}

function checkLocalBusiness(node, r) {
  if (!has(node.name)) r.error("name", "is required");
  if (!has(node.address)) r.error("address", "is required");
  else
    checkAddress(r, "address", node.address, {
      recommend: ["streetAddress", "addressLocality", "addressRegion", "postalCode", "addressCountry"],
    });
  for (const key of ["url", "telephone", "geo", "openingHoursSpecification"]) if (!has(node[key])) r.warning(key, "is recommended");
  checkUrl(r, "url", node.url);
  checkUrl(r, "menu", node.menu);
  checkUrl(r, "image", node.image);
  checkTelephone(r, "telephone", node.telephone);
  if (has(node.geo)) {
    for (const [key, limit] of [["latitude", 90], ["longitude", 180]]) {
      const value = Number(node.geo[key]);
      if (!Number.isFinite(value) || Math.abs(value) > limit) r.error(`geo.${key}`, `must be a number within ±${limit}`);
      else if ((String(node.geo[key]).split(".")[1] ?? "").length < 5) r.warning(`geo.${key}`, "should have at least 5 decimal places");
    }
  }
  if (typeof node.priceRange === "string" && node.priceRange.length >= 100) r.warning("priceRange", "must be under 100 characters or Google drops it");
  list(node.openingHoursSpecification).forEach((spec, i) => {
    const p = `openingHoursSpecification[${i}]`;
    for (const day of list(spec?.dayOfWeek)) {
      const name = String(day).replace(/^https?:\/\/schema\.org\//, "");
      if (!DAYS.includes(name)) r.error(`${p}.dayOfWeek`, `${JSON.stringify(day)} isn't a schema.org DayOfWeek`);
    }
    for (const key of ["opens", "closes"]) if (has(spec?.[key]) && !TIME.test(spec[key])) r.error(`${p}.${key}`, `must be hh:mm or hh:mm:ss, got ${JSON.stringify(spec[key])}`);
    for (const key of ["validFrom", "validThrough"]) checkDate(r, `${p}.${key}`, spec?.[key]);
  });
}

/** Checks one node against every rule its types match. */
function checkNode(node, issues) {
  const types = typesOf(node);
  const label = types.join("/") || "node";
  const r = reporter(issues, label);
  if (types.length === 0) {
    // A bare {"@id": …} reference points at a node described elsewhere.
    if (!has(node?.["@id"])) r.error("@type", "is required");
    return;
  }
  if (types.some((t) => LOCAL_BUSINESS_TYPES.has(t))) checkLocalBusiness(node, r);
  else if (types.some((t) => ORGANIZATION_TYPES.has(t))) checkOrganization(node, r);
  if (types.includes("WebSite")) checkWebSite(node, r);
  if (types.some((t) => SOFTWARE_TYPES.has(t))) checkSoftware(node, r, types);
  if (types.some((t) => ARTICLE_TYPES.has(t))) checkArticle(node, r);
  if (types.includes("BreadcrumbList")) checkBreadcrumbs(node, r);
  if (types.includes("FAQPage")) checkFaq(node, r);
}

/**
 * Checks JSON-LD against Google's documented rules: a single node, a list of them, or a `{"@context", "@graph"}`
 * document, as built here or parsed from a page. Types without rich-result rules pass unchecked.
 * @returns {{ errors: JsonLdIssue[], warnings: JsonLdIssue[] }}
 */
export function validateJsonLd(data) {
  const issues = [];
  const documents = list(data);
  for (const doc of documents) {
    if (typeof doc !== "object" || doc === null) {
      issues.push({ severity: "error", type: "document", path: "document", message: "must be a JSON object" });
      continue;
    }
    const context = doc["@context"];
    if (context !== undefined && !/^https?:\/\/schema\.org\/?$/.test(String(context)))
      issues.push({ severity: "warning", type: "document", path: "@context", message: `should be "${SCHEMA_ORG}", got ${JSON.stringify(context)}` });
    for (const node of doc["@graph"] ? list(doc["@graph"]) : [doc]) checkNode(node, issues);
  }
  return { errors: issues.filter((i) => i.severity === "error"), warnings: issues.filter((i) => i.severity === "warning") };
}

/** Throws a SeoError listing every error in `node`; returns the node. */
function assertNode(node) {
  const { errors } = validateJsonLd(node);
  if (errors.length > 0) throw new SeoError(`Invalid ${typesOf(node).join("/")} JSON-LD:\n${errors.map((e) => `  - ${e.path} ${e.message}`).join("\n")}`, errors);
  return node;
}

function need(input, keys, type) {
  const missing = keys.filter((k) => !has(input?.[k]));
  if (missing.length > 0) throw new SeoError(`${type} needs ${missing.join(", ")}`);
}

// ---------------------------------------------------------------------------------------------------------------
// Builders

/** `{"@id": …}` for a node that has one (or the id itself), to point at a node described elsewhere in the graph. */
export function ref(nodeOrId) {
  const id = typeof nodeOrId === "string" ? nodeOrId : nodeOrId?.["@id"];
  if (!has(id)) throw new SeoError("ref() needs a node with an @id, or the @id itself");
  return { "@id": id };
}

/** A node given whole stays whole; a node with an @id that's also in the graph becomes a reference. */
function entity(value, defaultType) {
  if (value === undefined) return undefined;
  if (typeof value === "string") return { "@type": defaultType, name: value };
  if (value["@type"] || value["@id"]) return value;
  const { type = defaultType, ...rest } = value;
  return { "@type": type, ...compact(rest) };
}

function people(value) {
  const all = list(value).map((p) => entity(p, "Person"));
  return all.length === 0 ? undefined : all.length === 1 ? all[0] : all;
}

function image(value, what) {
  if (value === undefined) return undefined;
  const one = (v) => {
    if (typeof v === "string" || v instanceof URL) return absoluteUrl(v, what);
    if (v["@type"]) return v;
    const { url, ...rest } = v;
    return { "@type": "ImageObject", url: absoluteUrl(url, what), ...compact(rest) };
  };
  return Array.isArray(value) ? value.map(one) : one(value);
}

function urls(value, what) {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value.map((v) => absoluteUrl(v, what)) : absoluteUrl(value, what);
}

function address(value) {
  if (value === undefined) return undefined;
  const one = (a) => (a["@type"] ? a : { "@type": "PostalAddress", ...compact(a) });
  return Array.isArray(value) ? value.map(one) : one(value);
}

function typed(value, type) {
  if (value === undefined) return undefined;
  const one = (v) => (v["@type"] ? v : { "@type": type, ...compact(v) });
  return Array.isArray(value) ? value.map(one) : one(value);
}

/** The default @id: the url with a fragment, e.g. https://anglehq.net/#organization. */
function defaultId(id, url, fragment) {
  if (id === null) return undefined;
  if (id !== undefined) return String(id);
  // A relative url gets no default; the builder then rejects the url itself.
  return isAbsoluteUrl(url) ? new URL(`#${fragment}`, url).href : undefined;
}

function head(type, id) {
  return compact({ "@type": type, "@id": id });
}

/**
 * An Organization (or a subtype: `type: "Corporation"`). `id` defaults to `<url>#organization`; pass `null` for none.
 * Google: no required properties; name, url, logo (112×112 px or larger), description and sameAs recommended.
 */
export function organization(input) {
  need(input, ["name", "url"], "organization()");
  const { type = "Organization", id, name, url, logo, sameAs, address: addr, founder, contactPoint, foundingDate, extra, ...rest } = input;
  return assertNode({
    ...head(type, defaultId(id, url, "organization")),
    name,
    url: absoluteUrl(url, "organization().url"),
    ...compact({
      ...rest,
      logo: image(logo, "organization().logo"),
      sameAs: urls(sameAs, "organization().sameAs"),
      address: address(addr),
      founder: people(founder),
      contactPoint: typed(contactPoint, "ContactPoint"),
      foundingDate: foundingDate === undefined ? undefined : isoDate(foundingDate, "organization().foundingDate", { dateOnly: true }),
    }),
    ...extra,
  });
}

/**
 * A WebSite, for Google's site name. Put it on the home page. `id` defaults to `<url>#website`; `publisher` takes the
 * organization() node (it becomes a reference) or an @id.
 */
export function website(input) {
  need(input, ["name", "url"], "website()");
  const { id, name, url, publisher, extra, ...rest } = input;
  return assertNode({
    ...head("WebSite", defaultId(id, url, "website")),
    name,
    url: absoluteUrl(url, "website().url"),
    ...compact({ ...rest, publisher: publisher === undefined ? undefined : publisher["@id"] || typeof publisher === "string" ? ref(publisher) : publisher }),
    ...extra,
  });
}

/**
 * A SoftwareApplication (or `type: "WebApplication"`, `"MobileApplication"`, or a list). Google requires name,
 * offers.price (0 when free) and aggregateRating or review; applicationCategory and operatingSystem are recommended.
 */
export function softwareApplication(input) {
  need(input, ["name", "offers"], "softwareApplication()");
  const { type = "SoftwareApplication", id, name, offers, aggregateRating, review, url, image: img, screenshot, publisher, author, extra, ...rest } = input;
  return assertNode({
    ...head(type, id ?? undefined),
    name,
    ...compact({
      ...rest,
      url: url === undefined ? undefined : absoluteUrl(url, "softwareApplication().url"),
      image: image(img, "softwareApplication().image"),
      screenshot: image(screenshot, "softwareApplication().screenshot"),
      offers: typed(offers, "Offer"),
      aggregateRating: typed(aggregateRating, "AggregateRating"),
      review: review === undefined ? undefined : list(review).map((rv) => (rv["@type"] ? rv : { "@type": "Review", ...compact({ ...rv, author: people(rv.author), reviewRating: typed(rv.reviewRating, "Rating") }) })),
      publisher: people(publisher),
      author: people(author),
    }),
    ...extra,
  });
}

/**
 * An Article, BlogPosting or NewsArticle (`type`). Angle requires headline, datePublished and author; Google
 * recommends image too (several, 16×9, 4×3 and 1×1, each at least 50,000 pixels) and dateModified. Date objects
 * become UTC ISO strings; give strings with a zone to keep the local one.
 */
export function article(input) {
  need(input, ["headline", "datePublished", "author"], "article()");
  const { type = "Article", id, headline, image: img, datePublished, dateModified, author, publisher, url, mainEntityOfPage, extra, ...rest } = input;
  return assertNode({
    ...head(type, id ?? undefined),
    headline,
    ...compact({
      ...rest,
      image: image(img, "article().image"),
      datePublished: isoDate(datePublished, "article().datePublished"),
      dateModified: dateModified === undefined ? undefined : isoDate(dateModified, "article().dateModified"),
      author: people(author),
      publisher: publisher === undefined ? undefined : publisher["@id"] || typeof publisher === "string" ? ref(publisher) : entity(publisher, "Organization"),
      url: url === undefined ? undefined : absoluteUrl(url, "article().url"),
      mainEntityOfPage: mainEntityOfPage === undefined ? undefined : absoluteUrl(mainEntityOfPage, "article().mainEntityOfPage"),
    }),
    ...extra,
  });
}

/**
 * A BreadcrumbList from the trail in order, `[{ name, url }, …]`. Every item but the last needs a url; Google uses the
 * page's own URL for a last item without one.
 */
export function breadcrumbList(items, { id } = {}) {
  if (!Array.isArray(items)) throw new SeoError("breadcrumbList() takes an array of { name, url }");
  return assertNode({
    ...head("BreadcrumbList", id ?? undefined),
    itemListElement: items.map(({ name, url }, i) =>
      compact({ "@type": "ListItem", position: i + 1, name, item: url === undefined ? undefined : absoluteUrl(url, `breadcrumbList()[${i}].url`) }),
    ),
  });
}

/**
 * An FAQPage from `[{ question, answer }, …]`. Google stopped showing FAQ rich results on 2026-05-07; the markup is
 * still valid schema.org for other consumers. Mark up only questions and answers the page shows.
 */
export function faqPage(items, { id, url } = {}) {
  if (!Array.isArray(items)) throw new SeoError("faqPage() takes an array of { question, answer }");
  return assertNode({
    ...head("FAQPage", id ?? undefined),
    ...compact({ url: url === undefined ? undefined : absoluteUrl(url, "faqPage().url") }),
    mainEntity: items.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
  });
}

/**
 * A LocalBusiness or a subtype (`type: "ProfessionalService"`; use the most specific). Google requires name and
 * address; url, telephone, geo (5+ decimals) and openingHoursSpecification are recommended. `openingHours` takes
 * `[{ dayOfWeek, opens: "09:00", closes: "17:00" }]`.
 */
export function localBusiness(input) {
  need(input, ["name", "address"], "localBusiness()");
  const { type = "LocalBusiness", id, name, address: addr, url, image: img, logo, geo, openingHours, sameAs, extra, ...rest } = input;
  return assertNode({
    ...head(type, defaultId(id, url, "localbusiness")),
    name,
    address: address(addr),
    ...compact({
      ...rest,
      url: url === undefined ? undefined : absoluteUrl(url, "localBusiness().url"),
      image: image(img, "localBusiness().image"),
      logo: image(logo, "localBusiness().logo"),
      geo: typed(geo, "GeoCoordinates"),
      openingHoursSpecification: openingHours === undefined ? undefined : list(openingHours).map((spec) => typed(spec, "OpeningHoursSpecification")),
      sameAs: urls(sameAs, "localBusiness().sameAs"),
    }),
    ...extra,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Output

/**
 * One JSON-LD document from any number of nodes: the node itself with `@context` when there's one, a `@graph` when
 * there are several. Falsy entries are skipped, so `jsonLd(org, isHome && site)` works.
 */
export function jsonLd(...nodes) {
  const all = nodes.flat().filter(Boolean);
  if (all.length === 0) throw new SeoError("jsonLd() needs at least one node");
  if (all.length === 1) {
    const { "@context": _context, ...node } = all[0];
    return { "@context": SCHEMA_ORG, ...node };
  }
  return { "@context": SCHEMA_ORG, "@graph": all.map(({ "@context": _context, ...node }) => node) };
}

/**
 * JSON for a `<script type="application/ld+json">`: `<`, `>`, `&`, U+2028 and U+2029 escaped, so text such as
 * `</script>` in a description can't end the element.
 */
export function serializeJsonLd(data) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** The whole `<script type="application/ld+json">…</script>` element. */
export function jsonLdScript(data) {
  return `<script type="application/ld+json">${serializeJsonLd(data)}</script>`;
}
