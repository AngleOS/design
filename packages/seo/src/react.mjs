// React adapter: the same tags headTags() describes, as React elements. React 19 hoists <title>, <meta> and <link>
// into the document's <head> wherever they render; the JSON-LD <script> stays where it renders, which Google reads
// as well in <body> as in <head>.
import { Fragment, createElement } from "react";
import { headTags } from "./head.mjs";
import { jsonLd, serializeJsonLd } from "./jsonld.mjs";

// HTML attribute names React spells differently.
const REACT_ATTRS = { hreflang: "hrefLang", charset: "charSet" };

function element({ tag, attrs = {}, text, json }, key) {
  const props = { key };
  for (const [name, value] of Object.entries(attrs)) props[REACT_ATTRS[name] ?? name] = value;
  if (tag === "script") return createElement("script", { ...props, dangerouslySetInnerHTML: { __html: json } });
  return createElement(tag, props, text);
}

/** `<SeoHead title="…" canonical="…" … />`: every head tag for the page. Takes what headTags() takes. */
export function SeoHead(props) {
  return createElement(Fragment, null, headTags(props).map((tag, i) => element(tag, `${tag.tag}-${i}`)));
}

/** `<JsonLd data={organization(…)} />`: one `<script type="application/ld+json">` for a node, nodes or document. */
export function JsonLd({ data }) {
  const nodes = (Array.isArray(data) ? data : [data]).filter(Boolean);
  const doc = nodes.length === 1 && nodes[0]["@context"] ? nodes[0] : jsonLd(...nodes);
  return createElement("script", { type: "application/ld+json", dangerouslySetInnerHTML: { __html: serializeJsonLd(doc) } });
}
