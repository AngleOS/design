// Generates the static Welcome landing page embedded into storybook-static/index.html (design#234).
//
// When a visitor opens `/` or `/?path=/docs/welcome--docs`, this static HTML renders the Angle Design Welcome page,
// searchable sidebar (built from Storybook's own index.json), inline SVG lockup, section cards, install snippets and
// live build.json footer with zero Storybook manager or preview JS downloaded. Clicking any component, foundation,
// block or email story (any other `?path=...`, or `&storybook=1`) synchronously clears the static shell and boots the
// full Storybook manager with all addons, controls and a11y checks.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { motifSvg, palette, themes, type } from "@angleos/brand";
import { fonts as brandFonts, preloadHtml } from "@angleos/brand/fonts";

const SECTION_ORDER = ["Foundations", "Components", "Marketing", "Docs", "Email", "Print & Merch"];
const EMAIL_SUB_ORDER = ["Components", "Templates"];
const STATUS_TAGS = ["experimental", "deprecated"];

export function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Extracts Storybook's manager globals script and module imports from the stock built index.html. */
export function parseStorybookIndexHtml(html) {
  const globalsMatch = html.match(/<script>\s*(window\['FEATURES'\]\s*=[\s\S]*?)<\/script>/);
  if (!globalsMatch) {
    throw new Error("welcome-page: could not locate Storybook window['FEATURES'] script in index.html");
  }
  const moduleMatch = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  if (!moduleMatch) {
    throw new Error("welcome-page: could not locate Storybook module boot script in index.html");
  }
  const imports = [...moduleMatch[1].matchAll(/import\s+['"]([^'"]+)['"]\s*;/g)].map((m) => m[1]);
  if (!imports.some((p) => p.includes("sb-manager/runtime.js"))) {
    throw new Error("welcome-page: Storybook module boot script missing sb-manager/runtime.js");
  }
  const managerCssMatch = html.match(/<style>(\/\* The brand's fonts[\s\S]*?)<\/style>/);
  const metaDescMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"\s*\/?>/i);
  const lockupSizeMatch = html.match(/window\.__ANGLE_LOCKUP_SIZE__\s*=\s*(\{[^}]+\})\s*;/);

  return {
    globalsScript: globalsMatch[1].trim(),
    imports,
    managerStyle: managerCssMatch ? managerCssMatch[1] : "",
    description: metaDescMatch
      ? metaDescMatch[1]
      : "Angle Design: @angleos/ui React components, foundations, themes, and email templates.",
    lockupSizeJson: lockupSizeMatch ? lockupSizeMatch[1] : null,
  };
}

/** Builds ordered sidebar navigation groups from Storybook's index.json entries. */
export function buildNavGroups(indexJson) {
  const byTitle = new Map();
  for (const entry of Object.values(indexJson.entries ?? {})) {
    const tags = Array.isArray(entry.tags) ? entry.tags : [];
    if (tags.includes("!dev") || entry.title === "Welcome") continue;
    // Pick the first story (or docs entry) per component title as its landing link.
    const existing = byTitle.get(entry.title);
    if (!existing || (existing.type === "docs" && entry.type === "story")) {
      const status = STATUS_TAGS.find((t) => tags.includes(t)) ?? null;
      byTitle.set(entry.title, {
        title: entry.title,
        id: entry.id,
        type: entry.type,
        status,
      });
    }
  }

  const groupMap = new Map();
  for (const item of byTitle.values()) {
    const parts = item.title.split("/");
    const top = parts[0];
    const sub = parts.length > 2 ? parts[1] : null;
    const label = parts.at(-1);
    const href = `./?path=/${item.type === "docs" ? "docs" : "story"}/${item.id}`;
    if (!groupMap.has(top)) groupMap.set(top, []);
    groupMap.get(top).push({ label, sub, href, status: item.status, search: item.title.toLowerCase() });
  }

  const orderIndex = (list, name) => {
    const idx = list.indexOf(name);
    return idx === -1 ? list.length : idx;
  };

  return [...groupMap.entries()]
    .sort(([a], [b]) => orderIndex(SECTION_ORDER, a) - orderIndex(SECTION_ORDER, b) || a.localeCompare(b))
    .map(([name, items]) => ({
      name,
      items: items.sort((a, b) => {
        if (name === "Email" && a.sub !== b.sub) {
          return orderIndex(EMAIL_SUB_ORDER, a.sub ?? "") - orderIndex(EMAIL_SUB_ORDER, b.sub ?? "");
        }
        return a.label.localeCompare(b.label);
      }),
    }));
}

function renderSidebarNav(groups) {
  return groups
    .map((group) => {
      const itemsHtml = group.items
        .map((item) => {
          const badge = item.status
            ? ` <span class="nav-badge" title="Status: ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>`
            : "";
          const prefix = item.sub ? `<span class="nav-sub">${escapeHtml(item.sub)} / </span>` : "";
          return `<li data-search="${escapeHtml(item.search)}"><a href="${escapeHtml(item.href)}" class="nav-link">${prefix}<span>${escapeHtml(item.label)}</span>${badge}</a></li>`;
        })
        .join("");
      return `<section class="nav-group" data-group="${escapeHtml(group.name.toLowerCase())}">
        <p class="nav-group-title">${escapeHtml(group.name)}</p>
        <ul class="nav-list">${itemsHtml}</ul>
      </section>`;
    })
    .join("");
}

function buildThemeCss() {
  const paper = themes.paper.colors;
  const night = themes.night.colors;
  const sans = `"${type.sans.family}", "${type.sans.family} Fallback", ui-sans-serif, system-ui, -apple-system, sans-serif`;
  const mono = `"${type.mono.family}", "${type.mono.family} Fallback", ui-monospace, Menlo, Consolas, monospace`;
  const display = `"${type.display.family}", "${type.display.family} Fallback", "${type.sans.family}", sans-serif`;

  const vars = (c) =>
    Object.entries(c)
      .map(([k, v]) => `--${k}:${v};`)
      .join("");

  return `
:root{${vars(paper)}--font-sans:${sans};--font-mono:${mono};--font-display:${display};--radius:0.625rem;}
html.dark{${vars(night)}color-scheme:dark;}
html.light{color-scheme:light;}
*{box-sizing:border-box;}
html,body{margin:0;padding:0;min-height:100%;}
body{font-family:var(--font-sans);background:var(--background);color:var(--foreground);line-height:1.6;-webkit-font-smoothing:antialiased;}
#storybook-root[hidden]{display:none !important;}
.sb-only-root{min-height:100vh;}
html.angle-welcome-mode #root{display:none;}
html:not(.angle-welcome-mode) #angle-welcome{display:none;}
.skip-link{position:absolute;left:-9999px;top:0;z-index:50;padding:0.5rem 1rem;background:var(--primary);color:var(--primary-foreground);font-weight:600;border-radius:0 0 0.5rem 0;text-decoration:none;}
.skip-link:focus{left:0;}
.w-shell{display:grid;grid-template-columns:1fr;min-height:100svh;}
@media(min-width:960px){.w-shell{grid-template-columns:16.5rem minmax(0,1fr);}}
.w-sidebar{background:var(--sidebar);color:var(--sidebar-foreground);border-right:1px solid var(--sidebar-border);display:flex;flex-direction:column;position:fixed;inset:0 auto 0 0;width:16.5rem;z-index:40;transform:translateX(-100%);transition:transform 150ms ease-out;}
.w-sidebar[data-open="true"]{transform:translateX(0);}
@media(min-width:960px){.w-sidebar{position:sticky;top:0;height:100svh;transform:none;transition:none;}}
.w-backdrop{display:none;position:fixed;inset:0;background:color-mix(in srgb,${palette.night.hex} 65%,transparent);z-index:30;}
.w-backdrop[data-open="true"]{display:block;}
@media(min-width:960px){.w-backdrop{display:none !important;}}
.w-sidebar-head{padding:1rem 1rem 0.75rem;border-bottom:1px solid var(--sidebar-border);display:flex;align-items:center;justify-content:space-between;gap:0.5rem;}
.w-lockup{display:block;width:100%;max-width:13rem;line-height:0;}
.w-lockup svg{display:block;width:100%;height:auto;}
html.dark .w-lockup-light{display:none;}
html:not(.dark) .w-lockup-dark{display:none;}
.w-close-btn{display:inline-flex;align-items:center;justify-content:center;min-width:2rem;min-height:2rem;border:1px solid var(--sidebar-border);border-radius:0.375rem;background:transparent;color:var(--sidebar-foreground);font:inherit;font-size:0.875rem;cursor:pointer;}
@media(min-width:960px){.w-close-btn{display:none;}}
.w-search-wrap{padding:0.75rem 1rem 0.5rem;}
.w-search{width:100%;height:2.25rem;padding:0 0.75rem;border:1px solid var(--input);border-radius:0.375rem;background:var(--background);color:var(--foreground);font:inherit;font-size:0.875rem;}
.w-search::placeholder{color:var(--muted-foreground);}
.w-nav{flex:1;overflow-y:auto;padding:0.25rem 0.75rem 1.5rem;}
.nav-group{margin-top:0.875rem;}
.nav-group[hidden]{display:none;}
.nav-group-title{margin:0 0 0.25rem;padding:0.25rem 0.5rem;font-size:0.75rem;font-weight:600;color:var(--muted-foreground);}
.nav-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:0.125rem;}
.nav-list li[hidden]{display:none;}
.nav-link{display:flex;align-items:center;gap:0.375rem;padding:0.375rem 0.5rem;border-radius:0.375rem;color:var(--sidebar-foreground);text-decoration:none;font-size:0.875rem;line-height:1.35;}
.nav-link:hover{background:var(--sidebar-accent);color:var(--sidebar-accent-foreground);}
.nav-sub{color:var(--muted-foreground);font-size:0.75rem;}
.nav-badge{margin-left:auto;padding:0 0.25rem;border:1px solid currentColor;border-radius:0.25rem;font-size:0.625rem;letter-spacing:0.04em;text-transform:uppercase;color:var(--muted-foreground);}
.w-nav-empty{padding:0.75rem 0.5rem;font-size:0.875rem;color:var(--muted-foreground);}
.w-column{min-width:0;display:flex;flex-direction:column;}
.w-topbar{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:0.5rem;min-height:3.25rem;padding:0.5rem 1rem;background:var(--background);border-bottom:1px solid var(--border);}
@media(min-width:960px){.w-topbar{padding:0.5rem 2rem;}}
.w-menu-btn,.w-theme-btn{display:inline-flex;align-items:center;gap:0.375rem;min-height:2.25rem;padding:0 0.75rem;border:1px solid var(--border);border-radius:0.375rem;background:var(--card);color:var(--foreground);font:inherit;font-size:0.875rem;font-weight:500;cursor:pointer;}
.w-menu-btn:hover,.w-theme-btn:hover{background:var(--accent);color:var(--accent-foreground);}
@media(min-width:960px){.w-menu-btn{display:none;}}
.w-topbar-links{margin-left:auto;display:flex;align-items:center;gap:0.5rem;flex-wrap:nowrap;}
.w-top-link{color:var(--foreground);text-decoration:none;font-size:0.875rem;font-weight:500;padding:0.375rem 0.5rem;border-radius:0.375rem;white-space:nowrap;}
.w-top-link-desktop{display:none;}
@media(min-width:640px){.w-topbar-links{gap:0.75rem;}.w-top-link-desktop{display:inline-flex;}}
.w-top-link:hover{background:var(--accent);color:var(--accent-foreground);}
.w-main{width:100%;max-width:60rem;margin:0 auto;padding:2rem 1rem 3rem;}
@media(min-width:960px){.w-main{padding:2.5rem 2.5rem 4rem;}}
.w-main h1{margin:0 0 0.75rem;font-size:2rem;line-height:1.15;font-weight:700;letter-spacing:-0.02em;}
.w-main h2{margin:2.25rem 0 0.75rem;font-size:1.25rem;line-height:1.3;font-weight:600;letter-spacing:-0.01em;}
.w-lead{margin:0;max-width:65ch;font-size:1rem;color:var(--muted-foreground);}
.w-main a{color:var(--foreground);text-underline-offset:0.2em;}
.w-main code{font-family:var(--font-mono);font-size:0.875em;background:var(--muted);color:var(--foreground);padding:0.125rem 0.375rem;border-radius:0.25rem;}
.w-sections{position:relative;isolation:isolate;margin:2rem 0;overflow:hidden;border:1px solid var(--border);border-radius:0.875rem;background:var(--card);padding:1.25rem;}
@media(min-width:768px){.w-sections{padding:1.5rem;}}
.w-motif{pointer-events:none;position:absolute;right:-5rem;bottom:-5rem;z-index:-1;width:min(90vw,30rem);height:min(90vw,30rem);opacity:0.35;}
html.dark .w-motif-light{display:none;}
html:not(.dark) .w-motif-dark{display:none;}
.w-card-grid{list-style:none;margin:0;padding:0;display:grid;gap:1rem;grid-template-columns:1fr;}
@media(min-width:768px){.w-card-grid{grid-template-columns:repeat(3,minmax(0,1fr));}}
.w-card{display:flex;flex-direction:column;justify-content:space-between;gap:1rem;padding:1.25rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--background);color:var(--foreground);}
.w-card h2{margin:0 0 0.375rem;font-size:1rem;font-weight:600;}
.w-card h2 a{text-decoration:none;}
.w-card h2 a:hover{text-decoration:underline;}
.w-card p{margin:0;font-size:0.875rem;color:var(--muted-foreground);line-height:1.5;}
.w-preview{display:flex;align-items:flex-end;gap:0.75rem;flex-wrap:wrap;padding-top:0.25rem;}
.w-swatches{display:flex;gap:0.375rem;}
.w-swatch{width:1.75rem;height:1.75rem;border-radius:0.375rem;border:1px solid var(--border);}
.w-aa{font-family:var(--font-display);font-size:1.375rem;line-height:1;letter-spacing:0.04em;}
.w-btn-primary{display:inline-flex;align-items:center;height:1.75rem;padding:0 0.625rem;border-radius:0.375rem;background:var(--primary);color:var(--primary-foreground);font-size:0.75rem;font-weight:600;}
.w-btn-outline{display:inline-flex;align-items:center;height:1.75rem;padding:0 0.625rem;border-radius:0.375rem;border:1px solid var(--border);background:var(--background);color:var(--foreground);font-size:0.75rem;font-weight:500;}
.w-pill{display:inline-flex;align-items:center;height:1.375rem;padding:0 0.5rem;border-radius:999px;background:var(--secondary);color:var(--secondary-foreground);font-size:0.75rem;font-weight:500;}
.w-callout{width:100%;padding:0.625rem 0.75rem;border:1px solid var(--border);border-left:3px solid var(--primary);border-radius:0.375rem;background:var(--muted);font-size:0.8125rem;color:var(--foreground);}
.w-bullets{margin:0;padding-left:1.25rem;max-width:65ch;display:flex;flex-direction:column;gap:0.5rem;font-size:0.9375rem;}
.w-code-stack{display:grid;gap:1rem;margin-top:1rem;}
@media(min-width:768px){.w-code-stack{grid-template-columns:repeat(2,minmax(0,1fr));}}
.w-pre{margin:0;padding:1rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--muted);color:var(--foreground);font-family:var(--font-mono);font-size:0.8125rem;line-height:1.55;overflow-x:auto;}
.w-pre code{background:transparent;padding:0;font-size:inherit;}
.w-footer{margin-top:2.5rem;padding-top:1rem;border-top:1px solid var(--border);font-size:0.8125rem;color:var(--muted-foreground);display:flex;flex-wrap:wrap;gap:0.5rem 1rem;align-items:center;}
a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid var(--ring);outline-offset:2px;}
@media(prefers-reduced-motion:reduce){.w-sidebar{transition:none;}}
`.trim();
}

/** Renders the complete hybrid index.html: instant static Welcome at `/` and `/?path=/docs/welcome--docs`, full Storybook for all other paths. */
export function renderHybridIndexHtml({ stockHtml, indexJson, darkLockupSvg, lightLockupSvg, title }) {
  const sb = parseStorybookIndexHtml(stockHtml);
  const navGroups = buildNavGroups(indexJson);
  const sidebarHtml = renderSidebarNav(navGroups);
  const brandDir = dirname(fileURLToPath(import.meta.resolve("@angleos/brand/package.json")));
  const fontFaces = readFileSync(join(brandDir, "lib/fonts.css"), "utf8").replaceAll('url("../fonts/', 'url("./angle/fonts/');
  const criticalSansFaces = brandFonts
    .filter((f) => f.family === type.sans.family && f.subset === "latin" && (f.weight === 400 || f.weight === 600))
    .map((f) => f.name);
  const fontPreloads = preloadHtml({ critical: criticalSansFaces, base: "./angle/fonts/" });
  const darkMotif = motifSvg({ width: 680, height: 680, color: "pear", peak: 0.35 });
  const lightMotif = motifSvg({ width: 680, height: 680, color: "castleton", peak: 0.35 });
  const totalComponents = navGroups.reduce((sum, g) => sum + g.items.length, 0);

  return `<!DOCTYPE html>
<html lang="en" class="dark angle-welcome-mode">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="${escapeHtml(sb.description)}" />
    <meta name="theme-color" content="${palette.night.hex}" />
    <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
    ${fontPreloads}
    <script>
      (function () {
        var root = document.documentElement;
        var params = new URLSearchParams(location.search);
        var path = params.get("path");
        var forceSb = params.get("storybook") === "1";
        var isWelcome = !forceSb && (!path || path === "/docs/welcome--docs");
        if (!isWelcome) root.classList.remove("angle-welcome-mode");
        try {
          var stored = JSON.parse(localStorage.getItem("sb-addon-themes-3") || "{}");
          var isLight = stored.userHasExplicitlySetTheTheme && stored.current === "light";
          root.classList.toggle("dark", !isLight);
          root.classList.toggle("light", isLight);
        } catch (_) {}
      })();
    </script>
    <style>${fontFaces}
${buildThemeCss()}</style>
    ${sb.lockupSizeJson ? `<script>window.__ANGLE_LOCKUP_SIZE__=${sb.lockupSizeJson};</script>` : ""}
    <style>${sb.managerStyle}</style>
  </head>
  <body>
    <div id="root" class="sb-only-root"></div>
    <div id="angle-welcome">
      <a class="skip-link" href="#welcome-main">Skip to content</a>
      <div class="w-backdrop" id="w-backdrop" data-open="false" aria-hidden="true"></div>
      <div class="w-shell">
        <aside class="w-sidebar" id="w-sidebar" aria-label="Components and foundations" data-open="false">
          <div class="w-sidebar-head">
            <a class="w-lockup" href="/brand/" aria-label="${escapeHtml(title)} — Brand book">
              <span class="w-lockup-dark">${darkLockupSvg}</span>
              <span class="w-lockup-light">${lightLockupSvg}</span>
            </a>
            <button type="button" class="w-close-btn" id="w-close-nav" aria-label="Close navigation">Close</button>
          </div>
          <div class="w-search-wrap">
            <input type="search" id="w-search" class="w-search" aria-label="Filter components and foundations" placeholder="Find a component (${totalComponents})" autocomplete="off" />
          </div>
          <nav class="w-nav" id="w-nav" aria-label="Storybook sections">
            ${sidebarHtml}
            <p class="w-nav-empty" id="w-nav-empty" hidden>No matching components.</p>
          </nav>
        </aside>
        <div class="w-column">
          <header class="w-topbar">
            <button type="button" class="w-menu-btn" id="w-open-nav" aria-expanded="false" aria-controls="w-sidebar">Components</button>
            <div class="w-topbar-links">
              <a class="w-top-link" href="/brand/">Brand book</a>
              <a class="w-top-link w-top-link-desktop" href="./?path=/story/components-button--default">Interactive stories</a>
              <button type="button" class="w-theme-btn" id="w-theme-toggle">Light mode</button>
            </div>
          </header>
          <main id="welcome-main" class="w-main">
            <h1>Angle Design</h1>
            <p class="w-lead">
              Angle&rsquo;s design system: the foundations every screen follows, the components an app is built from, and the blocks that make up sites and docs. Everything here is <code>@angleos/ui</code>, a themeable React library; Angle&rsquo;s look comes from the theme in <code>@angleos/brand</code>. The brand itself (logo, palette, type, motif) is in the <a href="/brand/">brand book</a>.
            </p>
            <section class="w-sections" aria-label="Design system sections">
              <div class="w-motif w-motif-dark" aria-hidden="true">${darkMotif}</div>
              <div class="w-motif w-motif-light" aria-hidden="true">${lightMotif}</div>
              <ul class="w-card-grid">
                <li class="w-card">
                  <div>
                    <h2><a href="./?path=/story/foundations-colour--guidelines">Foundations</a></h2>
                    <p>Colour, type, spacing, layout, motion, voice and accessibility: the rules every screen follows.</p>
                  </div>
                  <div class="w-preview" aria-hidden="true">
                    <div class="w-swatches">
                      <span class="w-swatch" style="background:var(--primary)"></span>
                      <span class="w-swatch" style="background:var(--secondary)"></span>
                      <span class="w-swatch" style="background:var(--accent)"></span>
                      <span class="w-swatch" style="background:var(--muted)"></span>
                      <span class="w-swatch" style="background:var(--foreground)"></span>
                    </div>
                    <span class="w-aa">Aa</span>
                  </div>
                </li>
                <li class="w-card">
                  <div>
                    <h2><a href="./?path=/story/components-button--default">Components</a></h2>
                    <p>The primitives an app is built from: buttons, fields, dialogs, menus, lists, the app shell.</p>
                  </div>
                  <div class="w-preview" aria-hidden="true">
                    <span class="w-btn-primary">Save</span>
                    <span class="w-btn-outline">Cancel</span>
                    <span class="w-pill">New</span>
                  </div>
                </li>
                <li class="w-card">
                  <div>
                    <h2><a href="./?path=/story/marketing-hero--default">Blocks</a></h2>
                    <p>Whole sections for sites and docs: heroes, pricing, FAQs, footers, callouts and share cards.</p>
                  </div>
                  <div class="w-preview" aria-hidden="true">
                    <div class="w-callout"><strong>Tip:</strong> Blocks take their logo and art through slots.</div>
                  </div>
                </li>
              </ul>
            </section>
            <h2>Look around</h2>
            <ul class="w-bullets">
              <li>Open any entry in the sidebar to inspect live stories in Storybook&rsquo;s toolbar: switch between Neutral, Angle, Saltmarsh and Angle Games themes, or pick an Angle colourway (Paper, Night, Jet, Castleton, Pear, Silver).</li>
              <li>Use the dark/light switch in the top bar; the choice carries over into Storybook&rsquo;s own chrome and stories.</li>
              <li>Each component&rsquo;s panel includes Controls, Accessibility checks (WCAG AA across every theme) and Interactions tests.</li>
            </ul>
            <h2>Use a component in an app</h2>
            <p class="w-lead">Install <code>@angleos/ui</code> and <code>@angleos/brand</code>, import the library&rsquo;s styles and a theme once, then import components:</p>
            <div class="w-code-stack">
              <pre class="w-pre"><code>/* app.css */
@import "tailwindcss";
@import "@angleos/ui/styles.css";
@import "@angleos/brand/theme.css";</code></pre>
              <pre class="w-pre"><code>import { Button } from "@angleos/ui";

export function Save() {
  return &lt;Button&gt;Save&lt;/Button&gt;;
}</code></pre>
            </div>
            <footer class="w-footer">
              <span id="w-build-info"></span>
              <a href="https://storybook.js.org">Built with Storybook</a>
              <a href="./?path=/docs/welcome--docs&amp;storybook=1">Open full Storybook shell</a>
            </footer>
          </main>
        </div>
      </div>
    </div>
    <script>
      (function () {
        var root = document.documentElement;
        if (root.classList.contains("angle-welcome-mode")) {
          var STORE = "sb-addon-themes-3";
          var toggle = document.getElementById("w-theme-toggle");
          function syncThemeBtn() {
            if (!toggle) return;
            var dark = root.classList.contains("dark");
            toggle.textContent = dark ? "Light mode" : "Dark mode";
          }
          syncThemeBtn();
          if (toggle) {
            toggle.addEventListener("click", function () {
              var next = root.classList.contains("dark") ? "light" : "dark";
              root.classList.toggle("dark", next === "dark");
              root.classList.toggle("light", next === "light");
              try {
                var s = JSON.parse(localStorage.getItem(STORE) || "{}");
                s.current = next;
                s.userHasExplicitlySetTheTheme = true;
                localStorage.setItem(STORE, JSON.stringify(s));
              } catch (_) {}
              syncThemeBtn();
            });
          }
          var sidebar = document.getElementById("w-sidebar");
          var backdrop = document.getElementById("w-backdrop");
          var openBtn = document.getElementById("w-open-nav");
          var closeBtn = document.getElementById("w-close-nav");
          function setNav(open) {
            if (!sidebar || !backdrop || !openBtn) return;
            sidebar.dataset.open = open ? "true" : "false";
            backdrop.dataset.open = open ? "true" : "false";
            openBtn.setAttribute("aria-expanded", open ? "true" : "false");
            if (open && closeBtn) closeBtn.focus();
          }
          if (openBtn) openBtn.addEventListener("click", function () { setNav(true); });
          if (closeBtn) closeBtn.addEventListener("click", function () { setNav(false); openBtn && openBtn.focus(); });
          if (backdrop) backdrop.addEventListener("click", function () { setNav(false); });
          document.addEventListener("keydown", function (e) { if (e.key === "Escape") setNav(false); });
          var search = document.getElementById("w-search");
          var empty = document.getElementById("w-nav-empty");
          if (search) {
            search.addEventListener("input", function () {
              var q = search.value.trim().toLowerCase();
              var shown = 0;
              document.querySelectorAll("#w-nav .nav-group").forEach(function (group) {
                var groupShown = 0;
                group.querySelectorAll("li").forEach(function (li) {
                  var ok = !q || (li.dataset.search || "").indexOf(q) !== -1;
                  li.hidden = !ok;
                  if (ok) groupShown++;
                });
                group.hidden = groupShown === 0;
                shown += groupShown;
              });
              if (empty) empty.hidden = shown > 0;
            });
          }
          fetch("./build.json", { cache: "no-store" })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
              if (!d || typeof d.sha !== "string" || !/^[0-9a-f]{7,40}$/.test(d.sha)) return;
              if (typeof d.built_at !== "string" || Number.isNaN(Date.parse(d.built_at))) return;
              var el = document.getElementById("w-build-info");
              if (!el) return;
              var t = new Date(d.built_at).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC";
              el.innerHTML = 'Built from <a href="https://github.com/AngleOS/design/commit/' + d.sha + '" target="_blank" rel="noreferrer"><code>' + d.sha.slice(0, 7) + '</code></a> on <time datetime="' + d.built_at + '">' + t + '</time>.';
            })
            .catch(function () {});
          return;
        }
        var welcome = document.getElementById("angle-welcome");
        if (welcome) welcome.remove();
        ${sb.globalsScript}
        (async function bootStorybook() {
          var modules = ${JSON.stringify(sb.imports)};
          await import(modules[0]);
          await Promise.all(modules.slice(1, -1).map(function (m) { return import(m); }));
          await import(modules[modules.length - 1]);
        })();
      })();
    </script>
  </body>
</html>
`;
}
