import type { SectionCardOwnProps } from "../layout-props.js";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./card.js";

export type SectionCardProps = SectionCardOwnProps<HTMLHeadingElement>;

/**
 * A titled card holding one section of a page, as a settings page is made of. Without a title, no h2 repeats the
 * page's. Pass `headingRef` to focus the heading programmatically (from a URL hash or after an action): it adds
 * `tabIndex={-1}` so the heading takes focus without becoming a tab stop.
 */
export function SectionCard({ id, title, description, headingRef, children }: SectionCardProps) {
  return (
    <Card id={id} data-section-card="">
      {(title || description) && (
        <CardHeader>
          {title && (
            <CardTitle>
              <h2
                ref={headingRef}
                tabIndex={headingRef ? -1 : undefined}
                className={headingRef ? "scroll-mt-16 outline-none" : undefined}
              >
                {title}
              </h2>
            </CardTitle>
          )}
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  );
}
