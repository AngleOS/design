// A small site's agent files config, for tests/agent.test.mjs and tests/agent.e2e.mjs.
export const site = {
  llms: {
    name: "Example Co",
    summary: "Example Co builds booking software for dental clinics in Ohio.",
    details: "Founded in 2019; 14 people.",
    baseUrl: "https://example.com",
    sections: [
      {
        title: "Product",
        links: [
          { title: "Booking", url: "/booking", description: "Online booking for patients." },
          { title: "Pricing", url: "/pricing" },
        ],
      },
      { title: "Empty", links: [] },
    ],
    optional: [{ title: "llms-full.txt", url: "/llms-full.txt", description: "Every page as Markdown." }],
  },
  llmsFull: {
    name: "Example Co",
    summary: "Example Co builds booking software for dental clinics in Ohio.",
    url: "/",
    baseUrl: "https://example.com",
    sections: [
      {
        title: "Booking",
        body: ["Patients book a visit online.", "Clinics confirm by text."],
        sections: [{ title: "Reminders", body: "A text the day before.", links: [{ title: "How reminders work", url: "/reminders" }] }],
      },
    ],
  },
  ard: {
    publisher: "example.com",
    baseUrl: "https://example.com",
    entries: [
      {
        name: "website",
        kind: "organization",
        displayName: "Example Co",
        type: "application/ld+json",
        data: { "@context": "https://schema.org", "@type": "Organization", name: "Example Co", url: "https://example.com/" },
        representativeQueries: ["Who makes booking software for dental clinics?", "Example Co"],
        tags: ["dental", "booking"],
      },
      {
        name: "website",
        kind: "price-list",
        displayName: "Example Co prices",
        type: "application/pdf",
        url: "/prices.pdf",
        representativeQueries: ["Example Co pricing", "How much does dental booking software cost?", "Example Co price list"],
        updatedAt: "2026-12-11T00:00:00Z",
      },
    ],
  },
};
