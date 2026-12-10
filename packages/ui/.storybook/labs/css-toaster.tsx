// design#147's toast prototype: one popover="manual" region in the top layer, toasts that enter with @starting-style
// and leave on a transition, and no injected <style> (sonner's breaks a CSP without 'unsafe-inline' styles, design#71).
// Storybook only: no swipe to dismiss, no stacked deck, no promise toasts.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "../../src/components/button.js";
import "./css-toaster.css";

type LabToast = { id: number; message: string; action?: { label: string; onClick: () => void }; closing?: boolean };

let toasts: LabToast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const empty: LabToast[] = [];

export function labToast(message: string, options: { action?: LabToast["action"] } = {}): number {
  const id = nextId++;
  toasts = [...toasts, { id, message, ...options }];
  emit();
  return id;
}

export function dismissLabToast(id: number) {
  toasts = toasts.map((toast) => (toast.id === id ? { ...toast, closing: true } : toast));
  emit();
}

function removeLabToast(id: number) {
  toasts = toasts.filter((toast) => toast.id !== id);
  emit();
}

// For a story's cleanup.
export function clearLabToasts() {
  toasts = [];
  emit();
}

const durationMs = 4000;

export function LabToaster() {
  const list = useSyncExternalStore(subscribe, () => toasts, () => empty);
  const region = useRef<HTMLElement>(null);
  const paused = useRef(false);

  // Shown again for every new toast: a popover shown last is on top of the top layer, above a dialog or menu that
  // opened after the toaster did. Without the Popover API the region is a fixed box and this does nothing.
  const newest = list.at(-1)?.id;
  useEffect(() => {
    const el = region.current;
    if (!el?.showPopover || newest === undefined) return;
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
  }, [newest]);
  useEffect(() => {
    if (list.length === 0 && region.current?.matches?.(":popover-open")) region.current.hidePopover();
  }, [list.length]);

  return (
    <section
      ref={region}
      popover="manual"
      aria-label="Notifications"
      className="lab-toaster"
      onPointerEnter={() => (paused.current = true)}
      onPointerLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)}
      onBlur={() => (paused.current = false)}
    >
      <ol>
        {list.map((toast) => (
          <ToastItem key={toast.id} toast={toast} paused={paused} />
        ))}
      </ol>
    </section>
  );
}

function ToastItem({ toast, paused }: { toast: LabToast; paused: React.RefObject<boolean> }) {
  // Counts down only while the pointer and focus are elsewhere.
  useEffect(() => {
    // A transition that never runs (the region hidden, transitions off) sends no transitionend.
    if (toast.closing) {
      const fallback = window.setTimeout(() => removeLabToast(toast.id), 400);
      return () => window.clearTimeout(fallback);
    }
    let left = durationMs;
    const tick = 250;
    const interval = window.setInterval(() => {
      if (paused.current) return;
      left -= tick;
      if (left <= 0) dismissLabToast(toast.id);
    }, tick);
    return () => window.clearInterval(interval);
  }, [toast.id, toast.closing, paused]);

  return (
    <li
      className="lab-toast"
      data-closing={toast.closing ? "" : undefined}
      onTransitionEnd={(event) => {
        if (toast.closing && event.propertyName === "opacity") removeLabToast(toast.id);
      }}
    >
      {/* A status per toast: screen readers read each as it is added. */}
      <p role="status">{toast.message}</p>
      {toast.action ? (
        // The default size is the --control height: 44 px on a touch screen.
        <Button
          onClick={() => {
            toast.action?.onClick();
            dismissLabToast(toast.id);
          }}
        >
          {toast.action.label}
        </Button>
      ) : null}
    </li>
  );
}
