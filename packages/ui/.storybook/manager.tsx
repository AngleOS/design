// The manager (Storybook's own UI) as "Angle Design": Angle chrome from the first paint, dark unless the visitor chose
// light (the dark-mode addon's 🌙 switches between chrome.ts's dark and light), and a sidebar badge for a component
// tagged `experimental` or `deprecated` (`tags` in its stories' meta; stable is the quiet default).
import React from "react";
import { addons } from "storybook/manager-api";
import { styled } from "storybook/theming";
import { dark, darkMode, light } from "./chrome.js";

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
