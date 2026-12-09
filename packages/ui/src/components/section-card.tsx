import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./card.js";

/** A titled card holding one section of a page, as a settings page is made of. Without a title, no h2 repeats the page's. */
export function SectionCard({
  id,
  title,
  description,
  children,
}: {
  /** Lets a link go to the section. */
  id?: string;
  title?: string;
  description?: ReactNode;
  children: ReactNode;
}) {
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
