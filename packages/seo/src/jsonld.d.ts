/** An absolute http(s) URL. */
export type Url = string | URL;
/** A Date, or an ISO 8601 string such as `2024-01-05` or `2024-01-05T08:00:00+08:00`. */
export type IsoDate = string | Date;

/** Any schema.org node. */
export interface JsonLdNode {
  "@type"?: string | readonly string[];
  "@id"?: string;
  [property: string]: unknown;
}

/** A node or graph with its `@context`, ready for a `<script type="application/ld+json">`. */
export type JsonLdDocument = JsonLdNode & { "@context": string };

/** A pointer to a node described elsewhere in the same graph. */
export interface Reference {
  "@id": string;
}

export interface JsonLdIssue {
  severity: "error" | "warning";
  /** The node's types, e.g. `Organization` or `VideoGame/MobileApplication`. */
  type: string;
  /** Where, e.g. `BreadcrumbList.itemListElement[1].item`. */
  path: string;
  message: string;
}

export interface JsonLdValidation {
  errors: JsonLdIssue[];
  warnings: JsonLdIssue[];
}

/** A person or organization: a name, or an object. */
export type PersonInput =
  | string
  | {
      type?: "Person" | "Organization";
      name: string;
      url?: Url;
      sameAs?: Url | readonly Url[];
      jobTitle?: string;
    }
  | JsonLdNode;

/** An image: a URL, or an ImageObject's fields. */
export type ImageInput = Url | { url: Url; width?: number; height?: number; caption?: string };

export interface PostalAddressInput {
  streetAddress?: string;
  addressLocality?: string;
  /** The state or region, e.g. `OK`. */
  addressRegion?: string;
  postalCode?: string;
  /** A two-letter ISO 3166-1 code, e.g. `US`. */
  addressCountry?: string;
  postOfficeBoxNumber?: string;
}

export interface ContactPointInput {
  contactType?: string;
  email?: string;
  /** With the country code: `+1-405-555-0100`. */
  telephone?: string;
  url?: string;
  areaServed?: string | readonly string[];
  availableLanguage?: string | readonly string[];
}

interface NodeBase {
  /** Extra schema.org properties, merged in last. */
  extra?: Record<string, unknown>;
}

export interface OrganizationInput extends NodeBase {
  /** `Organization` by default; use the most specific type that fits (`Corporation`, `OnlineStore`, `NGO`…). */
  type?: string | readonly string[];
  /** Defaults to `<url>#organization`; `null` for none. Other nodes point at it with `ref()`. */
  id?: string | null;
  name: string;
  url: Url;
  alternateName?: string | readonly string[];
  legalName?: string;
  description?: string;
  /** What tells this organization apart from others with the same name, e.g. "Software engineering firm in Oklahoma". */
  disambiguatingDescription?: string;
  /** 112×112 px or larger, crawlable, and legible on white. */
  logo?: ImageInput;
  /** Profiles the organization controls: GitHub, LinkedIn, Wikipedia, Wikidata… */
  sameAs?: readonly Url[];
  address?: PostalAddressInput | readonly PostalAddressInput[];
  contactPoint?: ContactPointInput | readonly ContactPointInput[];
  email?: string;
  telephone?: string;
  foundingDate?: IsoDate;
  founder?: PersonInput | readonly PersonInput[];
  numberOfEmployees?: { value?: number; minValue?: number; maxValue?: number };
  naics?: string;
  /** ICD and identifier, e.g. `0060:123456789` (DUNS) or `0199:<LEI>`. */
  iso6523Code?: string;
  taxID?: string;
  vatID?: string;
  areaServed?: unknown;
  identifier?: unknown;
  knowsAbout?: unknown;
  parentOrganization?: Reference | JsonLdNode;
}

export interface WebSiteInput extends NodeBase {
  /** Defaults to `<url>#website`; `null` for none. */
  id?: string | null;
  /** The site name Google shows. */
  name: string;
  /** The home page of the domain or subdomain. */
  url: Url;
  /** Other names, most preferred first. */
  alternateName?: string | readonly string[];
  description?: string;
  inLanguage?: string;
  /** The organization() node (becomes a reference to its @id), or an @id. */
  publisher?: JsonLdNode | Reference | string;
}

export interface OfferInput {
  /** 0 for a free app. */
  price: number | string;
  /** ISO 4217, e.g. `USD`. Recommended when the price is above 0. */
  priceCurrency?: string;
  url?: string;
  availability?: string;
}

export interface RatingInput {
  ratingValue: number | string;
  bestRating?: number | string;
  worstRating?: number | string;
}

export interface AggregateRatingInput extends RatingInput {
  ratingCount?: number;
  reviewCount?: number;
}

export interface ReviewInput {
  author: PersonInput;
  reviewRating: RatingInput;
  reviewBody?: string;
  datePublished?: string;
}

export interface SoftwareApplicationInput extends NodeBase {
  type?: "SoftwareApplication" | "WebApplication" | "MobileApplication" | readonly string[];
  id?: string;
  name: string;
  offers: OfferInput | readonly OfferInput[];
  /** One of `APPLICATION_CATEGORIES`, e.g. `DeveloperApplication`. */
  applicationCategory?: string;
  /** E.g. `Android`, `iOS`, `Windows 11`, `Web`. */
  operatingSystem?: string;
  /** From real reviews only. Google shows the rich result only with this or `review`. */
  aggregateRating?: AggregateRatingInput;
  review?: ReviewInput | readonly ReviewInput[];
  url?: Url;
  description?: string;
  image?: ImageInput | readonly ImageInput[];
  screenshot?: ImageInput | readonly ImageInput[];
  softwareVersion?: string;
  downloadUrl?: string;
  installUrl?: string;
  publisher?: PersonInput;
  author?: PersonInput | readonly PersonInput[];
  sameAs?: readonly string[];
}

export interface ArticleInput extends NodeBase {
  type?: "Article" | "BlogPosting" | "NewsArticle";
  id?: string;
  headline: string;
  datePublished: IsoDate;
  dateModified?: IsoDate;
  /** Each author on their own, with a url or sameAs. */
  author: PersonInput | readonly PersonInput[];
  /** Several, ideally 16×9, 4×3 and 1×1, each at least 50,000 pixels (width × height). */
  image?: ImageInput | readonly ImageInput[];
  /** The organization() node (becomes a reference), an @id, or an organization's fields. */
  publisher?: JsonLdNode | Reference | string | { name: string; url?: Url; logo?: ImageInput };
  url?: Url;
  mainEntityOfPage?: Url;
  description?: string;
  inLanguage?: string;
  keywords?: string | readonly string[];
}

export interface BreadcrumbInput {
  name: string;
  /** Required on every item but the last. */
  url?: Url;
}

export interface FaqInput {
  /** The question's full text, as the page shows it. */
  question: string;
  /** The answer's full text; may contain basic HTML (links, lists, bold). */
  answer: string;
}

export type DayOfWeek = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday" | "PublicHolidays";

export interface OpeningHoursInput {
  dayOfWeek: DayOfWeek | readonly DayOfWeek[];
  /** `hh:mm` or `hh:mm:ss`. */
  opens: string;
  closes: string;
  validFrom?: string;
  validThrough?: string;
}

export interface LocalBusinessInput extends NodeBase {
  /** The most specific LocalBusiness subtype, e.g. `ProfessionalService`, `Restaurant`. */
  type?: string | readonly string[];
  /** Defaults to `<url>#localbusiness` when there's a url; `null` for none. */
  id?: string | null;
  name: string;
  address: PostalAddressInput | readonly PostalAddressInput[];
  /** This location's own page. */
  url?: Url;
  telephone?: string;
  email?: string;
  description?: string;
  image?: ImageInput | readonly ImageInput[];
  logo?: ImageInput;
  /** At least 5 decimal places. */
  geo?: { latitude: number; longitude: number };
  openingHours?: OpeningHoursInput | readonly OpeningHoursInput[];
  /** Under 100 characters, e.g. `$$`. */
  priceRange?: string;
  sameAs?: readonly Url[];
  areaServed?: unknown;
  parentOrganization?: Reference | JsonLdNode;
  department?: JsonLdNode | readonly JsonLdNode[];
}

export declare const SCHEMA_ORG: "https://schema.org";
/** The applicationCategory values Google supports for software apps. */
export declare const APPLICATION_CATEGORIES: readonly string[];

/** Checks JSON-LD (a node, nodes, or a document with `@graph`) against Google's documented rich-result rules. */
export declare function validateJsonLd(data: unknown): JsonLdValidation;
/** `{"@id": …}` for a node with an @id, or for the id itself. */
export declare function ref(nodeOrId: JsonLdNode | string): Reference;
export declare function organization(input: OrganizationInput): JsonLdNode;
export declare function website(input: WebSiteInput): JsonLdNode;
export declare function softwareApplication(input: SoftwareApplicationInput): JsonLdNode;
export declare function article(input: ArticleInput): JsonLdNode;
export declare function breadcrumbList(items: readonly BreadcrumbInput[], options?: { id?: string }): JsonLdNode;
/** Google stopped showing FAQ rich results on 2026-05-07; the markup is still valid schema.org. */
export declare function faqPage(items: readonly FaqInput[], options?: { id?: string; url?: Url }): JsonLdNode;
export declare function localBusiness(input: LocalBusinessInput): JsonLdNode;
/** One document: the node with `@context`, or a `@graph` of several. Falsy entries are skipped. */
export declare function jsonLd(...nodes: ReadonlyArray<JsonLdNode | readonly JsonLdNode[] | false | null | undefined>): JsonLdDocument;
/** JSON safe inside `<script type="application/ld+json">`. */
export declare function serializeJsonLd(data: unknown): string;
/** The whole `<script type="application/ld+json">…</script>` element. */
export declare function jsonLdScript(data: unknown): string;
