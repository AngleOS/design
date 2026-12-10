import { recipe } from "./recipe.js";

// A link inside running text: the docs' prose and an email's paragraphs. Underlined at rest, so it never depends on
// colour alone to read as a link.
export const linkVariants = recipe(
  "font-medium text-foreground underline decoration-primary/70 underline-offset-4 transition-colors hover:decoration-primary",
);
