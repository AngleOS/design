// schema.org JSON-LD script renderer and brand-agnostic structured-data builders.
// React HTML-escapes text children, which <script> doesn't decode; serializing raw JSON and escaping "<" as "\u003c"
// keeps JSON valid while preventing any quoted value from closing the <script> element.

const SCHEMA_CONTEXT = "https://schema.org";

export function serializeJsonLd(data: object): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}

export interface OrganizationInput {
  name: string;
  url: string;
  logo?: string;
  sameAs?: readonly string[];
}

export function organizationFields({ name, url, logo, sameAs }: OrganizationInput) {
  return {
    "@type": "Organization" as const,
    name,
    url,
    ...(logo ? { logo } : {}),
    ...(sameAs && sameAs.length > 0 ? { sameAs: [...sameAs] } : {}),
  };
}

export function organizationJsonLd(org: OrganizationInput) {
  return { "@context": SCHEMA_CONTEXT, ...organizationFields(org) };
}

export function webPageJsonLd({
  name,
  description,
  url,
  publisher,
}: {
  name: string;
  description: string;
  url: string;
  publisher?: OrganizationInput;
}) {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "WebPage" as const,
    name,
    description,
    url,
    ...(publisher ? { publisher: organizationFields(publisher) } : {}),
  };
}

export function faqPageJsonLd(faqs: readonly { question: string; answer: string }[]) {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "FAQPage" as const,
    mainEntity: faqs.map(({ question, answer }) => ({
      "@type": "Question" as const,
      name: question,
      acceptedAnswer: { "@type": "Answer" as const, text: answer },
    })),
  };
}

export interface OfferInput {
  name: string;
  description?: string;
  url?: string;
  price: string | number;
  priceCurrency?: string;
  /** UN/CEFACT unit code for recurring billing, e.g. `"MON"` (month) or `"ANN"` (year). */
  unitCode?: string;
}

export function softwareApplicationJsonLd({
  name,
  url,
  description,
  applicationCategory = "UtilitiesApplication",
  operatingSystem = "Web",
  offers,
}: {
  name: string;
  url: string;
  description: string;
  applicationCategory?: string;
  operatingSystem?: string;
  offers?: readonly OfferInput[];
}) {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "SoftwareApplication" as const,
    name,
    url,
    description,
    applicationCategory,
    operatingSystem,
    ...(offers && offers.length > 0
      ? {
          offers: offers.map(({ name: offerName, description: offerDesc, url: offerUrl, price, priceCurrency = "USD", unitCode }) => {
            const amount = String(price).replace(/^\$/, "");
            return {
              "@type": "Offer" as const,
              name: offerName,
              ...(offerDesc ? { description: offerDesc } : {}),
              ...(offerUrl ? { url: offerUrl } : {}),
              price: amount,
              priceCurrency,
              ...(unitCode
                ? {
                    priceSpecification: {
                      "@type": "UnitPriceSpecification" as const,
                      price: amount,
                      priceCurrency,
                      unitCode,
                    },
                  }
                : {}),
            };
          }),
        }
      : {}),
  };
}

export function blogPostingJsonLd({
  headline,
  description,
  datePublished,
  dateModified,
  url,
  image,
  author,
  publisher,
}: {
  headline: string;
  description: string;
  datePublished: string;
  dateModified?: string;
  url: string;
  image?: string;
  author?: OrganizationInput;
  publisher?: OrganizationInput;
}) {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "BlogPosting" as const,
    headline,
    description,
    datePublished,
    ...(dateModified ? { dateModified } : {}),
    url,
    ...(image ? { image } : {}),
    ...(author ? { author: organizationFields(author) } : {}),
    ...(publisher ? { publisher: organizationFields(publisher) } : {}),
  };
}
