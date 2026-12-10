import type { SectionCardProps } from "../layout-props.js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./card.js";

/** A titled card holding one section of a page, as a settings page is made of. Without a title, no h2 repeats the page's. */
export function SectionCard({ id, title, description, children }: SectionCardProps) {
  return (
    <Card id={id} data-section-card="">
      {(title || description) && (
        <CardHeader>
          {title && (
            <CardTitle>
              <h2>{title}</h2>
            </CardTitle>
          )}
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  );
}
