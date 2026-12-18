// The <head> tags a page needs for search and link previews: title, description, robots, canonical, hreflang
// alternates, Open Graph, the X (Twitter) card and JSON-LD. headTags() returns them as plain descriptors that
// renderHead() turns into HTML (the Astro adapter) and src/react.mjs into React elements, so both emit the same tags.
//
// Defaults: Open Graph's title, description and url follow the page's; the X card is summary_large_image when there's
// an image (X reads og:title, og:description and og:image itself, so twitter:* repeats only what you override); no
// robots tag while the page is indexable; and a noindex page gets no canonical, since the two contradict each other.
import { jsonLd as graph, serializeJsonLd } from "./jsonld.mjs";
import { SeoError, escapeHtml, isAbsoluteUrl, isoDate, list } from "./util.mjs";

// ISO 639 language, an optional ISO 15924 script and an optional ISO 3166-1 region or UN M.49 area, or x-default.
const HREFLANG = /^(?:x-default|[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?)$/i;
const IMAGE_PREVIEW = ["none", "standard", "large"];

/** The title with the template applied: `"%s · Angle"` or a function of the title. */
export function formatTitle(title, template) {
  if (template === undefined) return title;
  if (typeof template === "function") return template(title);
  if (!template.includes("%s")) throw new SeoError(`titleTemplate must contain %s, got ${JSON.stringify(template)}`);
  return template.replace("%s", title);
}

/** The robots meta content for the directives, or undefined for an indexable page with no limits. */
export function robotsContent(robots) {
  if (robots === undefined) return undefined;
  if (typeof robots === "string") return robots.trim() || undefined;
  const { index = true, follow = true, noarchive, nosnippet, noimageindex, notranslate, maxSnippet, maxImagePreview, maxVideoPreview, unavailableAfter } = robots;
  if (maxImagePreview !== undefined && !IMAGE_PREVIEW.includes(maxImagePreview))
    throw new SeoError(`robots.maxImagePreview must be one of ${IMAGE_PREVIEW.join(", ")}, got ${JSON.stringify(maxImagePreview)}`);
  const directives = [
    !index && "noindex",
    !follow && "nofollow",
    noarchive && "noarchive",
    nosnippet && "nosnippet",
    noimageindex && "noimageindex",
    notranslate && "notranslate",
    maxSnippet !== undefined && `max-snippet:${maxSnippet}`,
    maxImagePreview !== undefined && `max-image-preview:${maxImagePreview}`,
    maxVideoPreview !== undefined && `max-video-preview:${maxVideoPreview}`,
    unavailableAfter !== undefined && `unavailable_after:${isoDate(unavailableAfter, "robots.unavailableAfter")}`,
  ].filter(Boolean);
  return directives.length > 0 ? directives.join(", ") : undefined;
}

const isNoindex = (content) => content !== undefined && /(^|[\s,])(noindex|none)([\s,]|$)/i.test(content);

function ogImages(image) {
  return list(image).map((img) => (typeof img === "string" || img instanceof URL ? { url: String(img) } : img));
}

/**
 * The page's head tags, in order, as `{ tag, attrs, text?, json? }` descriptors. Throws a SeoError listing every
 * problem: a missing title, a relative URL, a bad hreflang code, alternates that leave out the page itself.
 * @param {import("./head").HeadInput} input
 * @returns {import("./head").HeadTag[]}
 */
export function headTags(input) {
  const problems = [];
  const url = (value, what) => {
    if (value === undefined) return undefined;
    if (!isAbsoluteUrl(value)) problems.push(`${what} must be an absolute http(s) URL, got ${JSON.stringify(String(value))}`);
    return String(value);
  };
  const { title, titleTemplate, description, canonical, noindex, alternates, jsonLd } = input ?? {};
  if (typeof title !== "string" || title.trim() === "") problems.push("title is required");
  const robots = noindex ? robotsContent({ ...(typeof input.robots === "object" ? input.robots : {}), index: false }) : robotsContent(input?.robots);
  const hidden = isNoindex(robots);
  const canonicalUrl = hidden ? undefined : url(canonical, "canonical");
  if (canonicalUrl?.includes("#")) problems.push(`canonical must not have a #fragment, got ${JSON.stringify(canonicalUrl)}`);

  const tags = [];
  const meta = (key, name, content) => content !== undefined && content !== "" && tags.push({ tag: "meta", attrs: { [key]: name, content: String(content) } });
  const link = (attrs) => tags.push({ tag: "link", attrs });

  if (typeof title === "string") tags.push({ tag: "title", text: formatTitle(title, titleTemplate) });
  meta("name", "description", description);
  meta("name", "robots", robots);
  if (canonicalUrl) link({ rel: "canonical", href: canonicalUrl });

  if (alternates !== undefined && !hidden) {
    const seen = new Set();
    for (const alt of alternates) {
      if (!HREFLANG.test(alt?.hreflang ?? "")) problems.push(`hreflang ${JSON.stringify(alt?.hreflang)} isn't a language code such as en, en-US or x-default`);
      else if (/-uk$/i.test(alt.hreflang)) problems.push(`hreflang ${JSON.stringify(alt.hreflang)}: the United Kingdom's ISO 3166-1 code is GB`);
      const key = String(alt?.hreflang).toLowerCase();
      if (seen.has(key)) problems.push(`hreflang ${JSON.stringify(alt.hreflang)} is listed twice`);
      seen.add(key);
      link({ rel: "alternate", hreflang: alt?.hreflang, href: url(alt?.href, `alternates[${alt?.hreflang}].href`) });
    }
    // Google ignores a set of alternates that doesn't name the page it's on.
    if (canonicalUrl && alternates.length > 0 && !alternates.some((a) => a?.href === canonicalUrl))
      problems.push(`alternates must include the page itself (${canonicalUrl}): every language version lists all of them, its own too`);
  }

  if (input?.openGraph !== false) {
    const og = input?.openGraph ?? {};
    meta("property", "og:type", og.type ?? "website");
    meta("property", "og:site_name", og.siteName);
    meta("property", "og:title", og.title ?? title);
    meta("property", "og:description", og.description ?? description);
    meta("property", "og:url", url(og.url, "openGraph.url") ?? canonicalUrl);
    meta("property", "og:locale", og.locale);
    for (const locale of list(og.alternateLocale)) meta("property", "og:locale:alternate", locale);
    for (const img of ogImages(og.image)) {
      meta("property", "og:image", url(img.url, "openGraph.image.url"));
      meta("property", "og:image:type", img.type);
      meta("property", "og:image:width", img.width);
      meta("property", "og:image:height", img.height);
      meta("property", "og:image:alt", img.alt);
    }
    if (og.article) {
      const a = og.article;
      meta("property", "article:published_time", a.publishedTime === undefined ? undefined : isoDate(a.publishedTime, "openGraph.article.publishedTime"));
      meta("property", "article:modified_time", a.modifiedTime === undefined ? undefined : isoDate(a.modifiedTime, "openGraph.article.modifiedTime"));
      for (const author of list(a.author)) meta("property", "article:author", author);
      meta("property", "article:section", a.section);
      for (const tag of list(a.tag)) meta("property", "article:tag", tag);
    }
  }

  if (input?.twitter !== false) {
    const tw = input?.twitter ?? {};
    const hasImage = tw.image !== undefined || (input?.openGraph !== false && list(input?.openGraph?.image).length > 0);
    meta("name", "twitter:card", tw.card ?? (hasImage ? "summary_large_image" : "summary"));
    meta("name", "twitter:site", tw.site);
    meta("name", "twitter:creator", tw.creator);
    meta("name", "twitter:title", tw.title);
    meta("name", "twitter:description", tw.description);
    meta("name", "twitter:image", url(tw.image, "twitter.image"));
    meta("name", "twitter:image:alt", tw.imageAlt);
  }

  // One script: a document as given, or the nodes (builder output) in one @graph.
  const nodes = list(jsonLd).filter(Boolean);
  if (nodes.length > 0) {
    const data = nodes.length === 1 && nodes[0]["@context"] ? nodes[0] : graph(...nodes);
    tags.push({ tag: "script", attrs: { type: "application/ld+json" }, json: serializeJsonLd(data) });
  }

  if (problems.length > 0) throw new SeoError(`Invalid head tags:\n${problems.map((p) => `  - ${p}`).join("\n")}`, problems);
  return tags;
}

/** One descriptor as HTML. */
export function renderTag({ tag, attrs = {}, text, json }) {
  const attributes = Object.entries(attrs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ` ${k}="${escapeHtml(v)}"`)
    .join("");
  if (tag === "title") return `<title>${escapeHtml(text)}</title>`;
  if (tag === "script") return `<script${attributes}>${json}</script>`;
  return `<${tag}${attributes}>`;
}

/** The head tags as HTML, one per line, for Astro's `<Fragment set:html>` or any string template. */
export function renderHead(input) {
  return headTags(input).map(renderTag).join("\n");
}
