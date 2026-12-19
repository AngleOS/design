import type { ReactElement } from "react";
import type { HeadInput } from "./head.d.ts";
import type { JsonLdNode } from "./jsonld.d.ts";

/** Every head tag for the page; React 19 hoists title, meta and link into <head>. */
export declare function SeoHead(props: HeadInput): ReactElement;
/** One `<script type="application/ld+json">` for a node, nodes or document. */
export declare function JsonLd(props: { data: JsonLdNode | ReadonlyArray<JsonLdNode | false | null | undefined> }): ReactElement;
