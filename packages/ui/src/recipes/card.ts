import { recipe } from "./recipe.js";

// A card and its parts. --card-spacing is the card's padding and the gap between its parts: 16 px, 12 px at
// size="sm" (Card sets data-size). A footer sits flush with the card's bottom edge.
export const cardVariants = recipe(
  "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-xl bg-card py-(--card-spacing) text-sm text-card-foreground ring-1 ring-foreground/10 [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl",
);

export const cardHeaderVariants = recipe(
  "group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-xl px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
);

export const cardTitleVariants = recipe(
  "font-heading text-base leading-snug font-medium group-data-[size=sm]/card:text-sm",
);

export const cardDescriptionVariants = recipe("text-sm text-muted-foreground");

export const cardActionVariants = recipe("col-start-2 row-span-2 row-start-1 self-start justify-self-end");

export const cardContentVariants = recipe("px-(--card-spacing)");

export const cardFooterVariants = recipe("flex items-center rounded-b-xl border-t bg-muted/50 p-(--card-spacing)");
