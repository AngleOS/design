/**
 * Keeps a sticky `SiteHeader` in the `.dark` palette while it overlaps an inverse hero band, then drops `.dark` once
 * scrolled past it so light-mode pages transition seamlessly to a frosted light header (while dark-mode pages stay dark
 * via `:root.dark`).
 *
 * Safe to import from a tiny Astro `<script>` without bundling React: it uses only DOM APIs and passive scroll/resize
 * listeners scheduled on `requestAnimationFrame`.
 */
export interface ObserveHeaderOverHeroOptions {
  /** Explicit hero element to track. Defaults to `[data-hero]` or the band wrapping `[data-slot="hero"]`. */
  hero?: HTMLElement | null;
  /** CSS selector checked when `hero` isn't passed (defaults to `[data-hero]`). */
  selector?: string;
}

function findHero(options?: ObserveHeaderOverHeroOptions): HTMLElement | null {
  if (options?.hero) return options.hero;
  const selector = options?.selector ?? "[data-hero]";
  const explicit = document.querySelector<HTMLElement>(selector);
  if (explicit) return explicit;
  const heroSlot = document.querySelector<HTMLElement>('[data-slot="hero"]');
  return heroSlot?.closest<HTMLElement>('[data-slot="section"]') ?? heroSlot;
}

export function observeHeaderOverHero(
  header: HTMLElement | null,
  options?: ObserveHeaderOverHeroOptions,
): () => void {
  if (!header || typeof window === "undefined") return () => {};
  const heroEl = findHero(options);
  if (!heroEl) return () => {};

  let raf = 0;
  const sync = () => {
    raf = 0;
    const pastHero = heroEl.getBoundingClientRect().bottom <= header.offsetHeight;
    if (pastHero) {
      header.classList.remove("dark");
      header.removeAttribute("data-over-hero");
    } else {
      header.classList.add("dark");
      header.setAttribute("data-over-hero", window.scrollY <= 4 ? "top" : "scroll");
    }
  };
  const schedule = () => {
    if (!raf) raf = window.requestAnimationFrame(sync);
  };

  if (window.scrollY > 0) sync();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  return () => {
    if (raf) window.cancelAnimationFrame(raf);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
  };
}
