// The manager (Storybook's own UI) as "Angle Design": Angle chrome from the first paint, dark unless the visitor chose
// light (the dark-mode addon's 🌙 switches between chrome.ts's dark and light), and a sidebar badge for a component
// tagged `experimental` or `deprecated` (`tags` in its stories' meta; stable is the quiet default).
import React from "react";
import { addons } from "storybook/manager-api";
import { styled } from "storybook/theming";
import { dark, darkMode, light, title } from "./chrome.js";

const STATUS_TAGS = ["experimental", "deprecated"] as const;

const Badge = styled.span(({ theme }) => ({
  marginInlineStart: 6,
  padding: "0 4px",
  border: "1px solid currentColor",
  borderRadius: 4,
  fontSize: 10,
  fontWeight: theme.typography.weight.regular,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
}));

// The addon only learns its themes from `parameters.darkMode` once the preview has loaded; until then it would paint
// Storybook's stock (white) theme. So seed its store before the 🌙 mounts: dark, unless the visitor picked light with
// the 🌙 (as the addon itself decides).
const STORE = "sb-addon-themes-3";
const stored = JSON.parse(localStorage.getItem(STORE) ?? "{}");
const current = stored.userHasExplicitlySetTheTheme && stored.current === "light" ? "light" : darkMode.current;
localStorage.setItem(STORE, JSON.stringify({ ...stored, ...darkMode, current }));
document.documentElement.classList.add(current === "dark" ? darkMode.darkClass : darkMode.lightClass);

addons.setConfig({
  theme: current === "dark" ? dark : light,
  sidebar: {
    renderLabel: (item) => {
      const status = item.type === "component" ? STATUS_TAGS.find((tag) => item.tags.includes(tag)) : undefined;
      if (!status) return undefined;
      return (
        <span>
          {item.name}
          <Badge title={`Status: ${status}`}>{status}</Badge>
        </span>
      );
    },
  },
});

declare global {
  interface Window {
    __ANGLE_LOCKUP_SIZE__?: { width: number; height: number };
  }
}

// Keep Storybook's rendered chrome accessible and fast:
// 1. Mobile navigation button renders the active page title ("Welcome", etc.) with `aria-label="Open navigation menu"`,
//    which fails WCAG 2.5.3 (label-content-name-mismatch). Prefix the accessible name with the visible text.
// 2. Sidebar logo <img> is desktop LCP: apply fetchPriority="high" and explicit intrinsic dimensions to avoid
//    unsized-images / late priority warnings.
function syncManagerChrome() {
  const navBtn = document.querySelector<HTMLButtonElement>(
    'header.sb-bar button[aria-label="Open navigation menu"], header.sb-bar button[data-angle-nav-label="1"]',
  );
  if (navBtn) {
    const visible = navBtn.textContent?.trim();
    if (visible) {
      const next = `${visible} — Open navigation menu`;
      if (navBtn.getAttribute("aria-label") !== next) {
        navBtn.setAttribute("aria-label", next);
      }
      navBtn.dataset.angleNavLabel = "1";
    }
  }

  const logo = document.querySelector<HTMLImageElement>(`.sidebar-header img[alt="${title}"]`);
  if (logo) {
    if (logo.getAttribute("fetchpriority") !== "high") {
      logo.setAttribute("fetchpriority", "high");
      logo.decoding = "sync";
    }
    const size = window.__ANGLE_LOCKUP_SIZE__;
    if (size && (!logo.hasAttribute("width") || !logo.hasAttribute("height"))) {
      logo.setAttribute("width", String(size.width));
      logo.setAttribute("height", String(size.height));
    }
  }
}

if (typeof document !== "undefined") {
  syncManagerChrome();
  const root = document.getElementById("root") ?? document.body;
  if (root) {
    new MutationObserver(syncManagerChrome).observe(root, { childList: true, subtree: true, characterData: true });
  }
}
