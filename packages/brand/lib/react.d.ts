// Types for @angleos/brand/react (lib/react.js).
import type { ReactElement, SVGProps } from "react";
import type { LogoOptions, MotifOptions } from "./index.js";

type SvgProps = Omit<SVGProps<SVGSVGElement>, "dangerouslySetInnerHTML" | "children" | "width" | "height" | "color">;

export function Logo(props: LogoOptions & SvgProps & { title?: string | null }): ReactElement;
export function Mark(props: Omit<LogoOptions, "lockup"> & SvgProps & { title?: string | null }): ReactElement;
export function Wordmark(props: Omit<LogoOptions, "lockup"> & SvgProps & { title?: string | null }): ReactElement;
export function Motif(props: MotifOptions & SvgProps): ReactElement;
