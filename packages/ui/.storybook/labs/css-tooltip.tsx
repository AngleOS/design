// design#147's tooltip prototype: a popover="hint" placed by CSS anchor positioning, and no JavaScript positioning.
// lab-tooltip.tsx puts it behind a feature check with Radix's Tooltip as the fallback. Storybook only.
import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import "./css-tooltip.css";

export type Side = "top" | "bottom" | "left" | "right";

// What the CSS version needs: popovers, position-area and position-try-fallbacks (anchor-name comes with them).
export function supportsCssTooltip(): boolean {
  return (
    Object.hasOwn(HTMLElement.prototype, "popover") &&
    CSS.supports("position-area: top") &&
    CSS.supports("position-try-fallbacks: flip-block")
  );
}

// popover="hint" (Chrome 151, Firefox 153, Safari 27.3) closes on Escape and doesn't close an open menu. Where it's
// missing the attribute reads back as "manual" and the tooltip handles Escape itself.
export function supportsHint(): boolean {
  const probe = document.createElement("div");
  probe.setAttribute("popover", "hint");
  return probe.popover === "hint";
}

const noSubscribe = () => () => {};

export type TriggerProps = {
  style?: CSSProperties;
  "aria-describedby"?: string;
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (event: PointerEvent<HTMLElement>) => void;
  onPointerDown?: (event: PointerEvent<HTMLElement>) => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
};

// The pointer's way from the trigger onto the tooltip (WCAG 1.4.13: hoverable): it closes this long after leaving.
const graceMs = 100;

/** `children` is the trigger: one element that takes a style, ARIA and pointer and focus handlers (a Button). */
export function CssTooltip({
  content,
  side = "top",
  children,
}: {
  content: ReactNode;
  side?: Side;
  children: ReactElement<TriggerProps>;
}) {
  const id = useId();
  const anchor = `--lab-tip${id.replace(/[^\w-]/g, "")}`;
  const tip = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const hint = useSyncExternalStore(noSubscribe, supportsHint, () => true);

  const show = () => {
    window.clearTimeout(timer.current);
    tip.current?.showPopover();
  };
  const hide = (delay = 0) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => tip.current?.hidePopover(), delay);
  };

  // A manual popover doesn't close on Escape; a hint does.
  useEffect(() => {
    if (hint) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && tip.current?.matches(":popover-open")) tip.current.hidePopover();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hint]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const props = children.props;
  const trigger = cloneElement(children, {
    style: { ...props.style, anchorName: anchor } as CSSProperties,
    "aria-describedby": [props["aria-describedby"], id].filter(Boolean).join(" "),
    onPointerEnter: (event) => {
      props.onPointerEnter?.(event);
      // As Radix: a touch opens no tooltip; the tap goes to the control.
      if (event.pointerType !== "touch") show();
    },
    onPointerLeave: (event) => {
      props.onPointerLeave?.(event);
      hide(graceMs);
    },
    onPointerDown: (event) => {
      props.onPointerDown?.(event);
      hide();
    },
    onFocus: (event) => {
      props.onFocus?.(event);
      if (event.currentTarget.matches(":focus-visible")) show();
    },
    onBlur: (event) => {
      props.onBlur?.(event);
      hide();
    },
  });

  // Not portalled: in a native modal dialog or popover the tooltip must stay inside it, or it is inert.
  return (
    <>
      {trigger}
      <div
        ref={tip}
        id={id}
        role="tooltip"
        popover={hint ? "hint" : "manual"}
        data-side={side}
        className="lab-tooltip"
        style={{ positionAnchor: anchor } as CSSProperties}
        onPointerEnter={() => window.clearTimeout(timer.current)}
        onPointerLeave={() => hide(graceMs)}
      >
        {content}
      </div>
    </>
  );
}
