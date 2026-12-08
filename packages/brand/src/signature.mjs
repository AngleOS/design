// The email signature tool's built files: the page (dist/signature/index.html) and the macOS installer
// (dist/signature/install-mac.sh). Both carry lib/signature.js inlined, so the page, the installer, the CLI and the
// tests render with one function. The page is one self-contained file: no requests but the logo, enforced by its
// Content-Security-Policy, so it works offline once loaded and nothing typed into it leaves the browser.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { logoSvg, palette } from "../lib/index.js";
import { SIGNATURE } from "../lib/signature.js";

const P = (k) => palette[k].hex;
const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

/** lib/signature.js as a classic script (its `export`s dropped): runs in a <script>, JXA or node:vm. */
export function rendererSource() {
  const src = read("../lib/signature.js");
  if (/^\s*import\s/m.test(src)) throw new Error("lib/signature.js must import nothing: the page and installer inline it");
  return src.replace(/^export /gm, "");
}

/** The installer: src/signature/install-mac.sh with the store logic (Python) and the renderer (JavaScript) inside. */
export function installerScript() {
  const py = read("./signature/mail_signature.py");
  const js = rendererSource();
  for (const [name, body, eof] of [["mail_signature.py", py, "ANGLE_PY_EOF"], ["renderer", js, "ANGLE_JS_EOF"]]) {
    if (body.split("\n").includes(eof)) throw new Error(`${name} contains its heredoc delimiter ${eof}`);
  }
  return read("./signature/install-mac.sh")
    .replace("@@MAIL_SIGNATURE_PY@@", () => py.replace(/\n$/, ""))
    .replace("@@RENDERER_JS@@", () => js.replace(/\n$/, ""));
}

const PAGE_SCRIPT = String.raw`
(function () {
  "use strict";
  var KEY = "angle-signature-fields";
  var $ = function (id) { return document.getElementById(id); };
  var form = $("form"), phones = $("phones");
  var DEFAULT_PHONES = [{ label: "Work", number: "" }, { label: "Cell", number: "" }];

  function phoneRow(p) {
    var row = document.createElement("div");
    row.className = "phone";
    row.innerHTML = '<input class="label" aria-label="Label" placeholder="Label" autocomplete="off">' +
      '<input class="number" aria-label="Phone number" placeholder="(555) 555-0100" inputmode="tel" autocomplete="tel">' +
      '<button type="button" class="remove" aria-label="Remove this phone line" title="Remove">&times;</button>';
    row.querySelector(".label").value = p.label || "";
    row.querySelector(".number").value = p.number || "";
    row.querySelector(".remove").addEventListener("click", function () { row.remove(); update(); });
    phones.appendChild(row);
  }

  function fields() {
    return {
      name: $("name").value, title: $("title").value, email: $("email").value, logo: $("logo").value,
      phones: Array.prototype.map.call(phones.querySelectorAll(".phone"), function (r) {
        return { label: r.querySelector(".label").value, number: r.querySelector(".number").value };
      }),
    };
  }

  function load(f) {
    $("name").value = f.name || ""; $("title").value = f.title || ""; $("email").value = f.email || "";
    $("logo").value = f.logo === "night" || f.logo === "light" ? f.logo : "chip";
    phones.textContent = "";
    (f.phones && f.phones.length ? f.phones : DEFAULT_PHONES).forEach(phoneRow);
  }

  function update() {
    var f = fields();
    var sig = renderSignature(f);
    $("preview").innerHTML = sig.html;
    $("copy-source").innerHTML = sig.html;
    var problems = signatureProblems(f);
    var ready = problems.length === 0;
    $("problems").textContent = ready ? "" : problems.join(" ");
    Array.prototype.forEach.call(document.querySelectorAll("[data-needs-ready]"), function (b) { b.disabled = !ready; });
    $("command").textContent = ready ? macInstallCommand(f) : "Fill in your name and email above to get your command.";
    $("size").textContent = (sig.html.length / 1024).toFixed(1) + " KB";
    try { localStorage.setItem(KEY, JSON.stringify(f)); } catch (e) { /* private mode: nothing to remember */ }
  }

  function flash(button, text) {
    var was = button.getAttribute("data-label") || button.textContent;
    button.setAttribute("data-label", was);
    button.textContent = text;
    setTimeout(function () { button.textContent = was; }, 2000);
  }

  // Rich copy: one ClipboardItem with text/html and text/plain; older Safari: select the rendered signature, copy.
  function copySignature(button) {
    var p = clipboardPayload(fields());
    function viaSelection() {
      var node = $("copy-source"), range = document.createRange(), sel = window.getSelection();
      range.selectNodeContents(node);
      sel.removeAllRanges(); sel.addRange(range);
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      sel.removeAllRanges();
      flash(button, ok ? "Copied" : "Select and copy the preview");
    }
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      var item = new ClipboardItem({
        "text/html": new Blob([p["text/html"]], { type: "text/html" }),
        "text/plain": new Blob([p["text/plain"]], { type: "text/plain" }),
      });
      navigator.clipboard.write([item]).then(function () { flash(button, "Copied"); }, viaSelection);
    } else viaSelection();
  }

  function copyText(text, button) {
    function viaSelection() {
      var t = document.createElement("textarea");
      t.value = text; t.setAttribute("readonly", ""); t.className = "offscreen";
      document.body.appendChild(t); t.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      t.remove();
      flash(button, ok ? "Copied" : "Select and copy it");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { flash(button, "Copied"); }, viaSelection);
    else viaSelection();
  }

  form.addEventListener("input", update);
  form.addEventListener("submit", function (e) { e.preventDefault(); });
  $("add-phone").addEventListener("click", function () { phoneRow({ label: "", number: "" }); update(); phones.lastChild.querySelector(".label").focus(); });
  $("clear").addEventListener("click", function () { load({}); try { localStorage.removeItem(KEY); } catch (e) {} update(); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-copy-signature]"), function (b) {
    b.addEventListener("click", function () { copySignature(b); });
  });
  $("copy-command").addEventListener("click", function (e) { copyText(macInstallCommand(fields()), e.currentTarget); });
  $("copy-uninstall").addEventListener("click", function (e) { copyText($("uninstall").textContent, e.currentTarget); });
  $("dark").addEventListener("change", function (e) { $("preview-frame").classList.toggle("dark", e.target.checked); });

  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { saved = null; }
  load(saved || {});
  update();
})();
`;

/** The page: a form, a live preview, copy for iPhone/iPad, Gmail and Outlook, and the Mac installer's command. */
export function signaturePage() {
  const script = rendererSource() + PAGE_SCRIPT;
  const hash = createHash("sha256").update(script).digest("base64");
  const csp = [
    "default-src 'none'", "img-src https://cdn.anglehq.net data:", "style-src 'unsafe-inline'", `script-src 'sha256-${hash}'`,
    "base-uri 'none'", "form-action 'none'",
  ].join("; ");
  const icon = "data:image/svg+xml," + encodeURIComponent(logoSvg({ lockup: "icon", colourway: "night", ground: true, title: "" }));
  const logo = logoSvg({ colourway: "night", title: "Angle" });
  const uninstall = `curl -fsSL ${SIGNATURE.installer} | bash -s -- --uninstall`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<title>Angle Email Signature</title>
<meta name="description" content="Make your Angle email signature for Apple Mail, iPhone, iPad, Gmail and Outlook. Everything stays in your browser.">
<meta name="theme-color" content="${P("night")}">
<link rel="icon" href="${icon}">
<style>
:root {
  color-scheme: light dark;
  --night: ${P("night")}; --pear: ${P("pear")}; --castleton: ${P("castleton")};
  --bg: #F6F8F5; --card: #FFFFFF; --ink: ${P("night")}; --muted: #56665E; --line: #E1E6DF; --field: #FFFFFF;
  --accent: ${P("castleton")}; --accent-ink: #FFFFFF; --code: #F1F4F0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: ${P("night")}; --card: #0E1B17; --ink: #F1F4F0; --muted: #A3B1A9; --line: #22322C; --field: #0A1613;
    --accent: ${P("pear")}; --accent-ink: ${P("night")}; --code: #07120F; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font-size: 16px; line-height: 1.5; -webkit-font-smoothing: antialiased; }
header { background: var(--night); color: #fff; padding: 28px 16px 30px; }
header .in, main { max-width: 1080px; margin: 0 auto; }
header svg { height: 22px; width: auto; display: block; }
header h1 { font-size: 28px; line-height: 1.2; margin: 18px 0 6px; font-weight: 700; letter-spacing: -0.01em; }
header p { margin: 0; color: #C8D0CB; max-width: 60ch; }
main { padding: 24px 16px 56px; display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 900px) { main { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); align-items: start; } .wide { grid-column: 1 / -1; } }
section { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 20px; min-width: 0; }
h2 { font-size: 17px; margin: 0 0 14px; }
h3 { font-size: 15px; margin: 0 0 8px; }
label { display: block; font-size: 13px; font-weight: 600; margin: 0 0 4px; }
label small { font-weight: 400; color: var(--muted); }
input, select { width: 100%; font: inherit; color: var(--ink); background: var(--field); border: 1px solid var(--line); border-radius: 8px; padding: 9px 11px; }
input:focus, select:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
.field { margin-bottom: 14px; }
.phone { display: grid; grid-template-columns: 7.5em minmax(0, 1fr) 2.4em; gap: 8px; margin-bottom: 8px; }
button { font: inherit; font-size: 14px; font-weight: 600; border-radius: 8px; padding: 9px 14px; cursor: pointer; border: 1px solid var(--line); background: transparent; color: var(--ink); }
button.primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
button:disabled { opacity: 0.45; cursor: not-allowed; }
button.remove { padding: 0; font-size: 20px; line-height: 1; color: var(--muted); }
.row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.note { font-size: 13px; color: var(--muted); margin: 12px 0 0; }
#problems { font-size: 13px; color: #C5000A; min-height: 1.2em; margin: 8px 0 0; }
@media (prefers-color-scheme: dark) { #problems { color: #FF8A80; } }
.frame { background: #FFFFFF; color: #07120F; border-radius: 10px; border: 1px solid var(--line); padding: 22px 20px; overflow-x: auto; }
.frame .compose { font: 14px/1.5 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #56665E; margin: 0 0 18px; }
.frame.dark { background: #1C1C1E; color: #FFFFFF; }
.frame.dark .compose { color: #A3B1A9; }
.toggle { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; font-weight: 400; margin: 0; }
.toggle input { width: auto; }
.head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; }
.head h2 { margin: 0; }
.installs { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
.installs > div { min-width: 0; }
ol { padding-left: 1.3em; margin: 10px 0 0; }
li { margin: 4px 0; }
pre { background: var(--code); border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; font: 12px/1.5 ui-monospace, Menlo, monospace; white-space: pre-wrap; word-break: break-all; margin: 10px 0; max-height: 9em; overflow: auto; }
kbd { font: 12px ui-monospace, Menlo, monospace; background: var(--code); border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; }
.offscreen { position: fixed; left: -10000px; top: 0; }
#copy-source { background: #FFFFFF; color: #07120F; }
footer { max-width: 1080px; margin: 0 auto; padding: 0 16px 40px; font-size: 13px; color: var(--muted); }
</style>
</head>
<body>
<header><div class="in">
${logo}
<h1>Email signature</h1>
<p>Your Angle signature for Apple Mail, iPhone, iPad, Gmail and Outlook. Everything you type stays in this browser: this page sends nothing anywhere.</p>
</div></header>
<main>
<section>
<h2>Your details</h2>
<form id="form" autocomplete="on">
<div class="field"><label for="name">Name</label><input id="name" autocomplete="name" placeholder="Alex Example"></div>
<div class="field"><label for="title">Title <small>(optional)</small></label><input id="title" autocomplete="organization-title" placeholder="Founder"></div>
<div class="field"><label for="email">Email</label><input id="email" type="email" autocomplete="email" placeholder="alex@example.com"></div>
<div class="field"><label for="logo">Logo</label><select id="logo">
<option value="chip">Chip: a rounded Night tile, reads on light and dark (recommended)</option>
<option value="night">Night band: the email header logo</option>
<option value="light">White band: the light header logo, a white strip in dark mode</option>
</select></div>
<div class="field"><label>Phone lines <small>(label and number; leave a number empty to drop the line)</small></label><div id="phones"></div>
<div class="row"><button type="button" id="add-phone">Add a phone line</button><button type="button" id="clear">Clear</button></div></div>
</form>
<p id="problems" role="status"></p>
</section>
<section>
<div class="head"><h2>Preview</h2><label class="toggle"><input type="checkbox" id="dark"> Dark mode</label></div>
<div class="frame" id="preview-frame"><p class="compose">Hi Sam, thanks for the call today.</p><div id="preview"></div></div>
<p class="note">The chip carries its own Night ground, so the logo reads the same in light and dark mode. The name takes your mail app&rsquo;s own text colour, so it turns white in dark mode on every app; the grey lines read either way. HTML: <span id="size"></span>.</p>
</section>
<section class="wide">
<h2>Install it</h2>
<div class="installs">
<div>
<h3>iPhone and iPad</h3>
<button type="button" class="primary" data-copy-signature data-needs-ready>Copy signature</button>
<ol>
<li>Open this page on the iPhone or iPad and tap <b>Copy signature</b>.</li>
<li>Open <b>Settings &rsaquo; Apps &rsaquo; Mail &rsaquo; Signature</b> (iOS 17 and earlier: <b>Settings &rsaquo; Mail &rsaquo; Signature</b>).</li>
<li>Choose <b>All Accounts</b> or your account, clear the old signature, then touch and hold and tap <b>Paste</b>.</li>
<li>If the signature turns into plain text, shake the device and tap <b>Undo</b> (&ldquo;Undo Change Attributes&rdquo;). No undo prompt? Turn on <b>Settings &rsaquo; Accessibility &rsaquo; Touch &rsaquo; Shake to Undo</b> and paste again.</li>
</ol>
</div>
<div>
<h3>Mac (Apple Mail)</h3>
<button type="button" class="primary" id="copy-command" data-needs-ready>Copy command</button>
<pre id="command"></pre>
<ol>
<li>Open <b>Terminal</b> (Applications &rsaquo; Utilities), paste the command and press <kbd>Return</kbd>.</li>
<li>It quits Mail, backs up your signatures, installs this one on the account with your email address, and reopens Mail. Run a new command to change it.</li>
<li>Terminal needs <b>Full Disk Access</b> to reach Mail's settings: System Settings &rsaquo; Privacy &amp; Security &rsaquo; Full Disk Access (macOS 12: System Preferences &rsaquo; Security &amp; Privacy &rsaquo; Privacy). The command tells you if it's missing.</li>
</ol>
<p class="note">To remove it: <button type="button" id="copy-uninstall">Copy uninstall command</button></p>
<pre id="uninstall">${uninstall}</pre>
</div>
<div>
<h3>Gmail and Outlook</h3>
<button type="button" class="primary" data-copy-signature data-needs-ready>Copy signature</button>
<ol>
<li><b>Gmail</b> (web): Settings &rsaquo; See all settings &rsaquo; General &rsaquo; Signature &rsaquo; Create new, paste, then Save Changes at the bottom.</li>
<li><b>Outlook</b>: Settings &rsaquo; Mail (or Accounts) &rsaquo; Signatures, New signature, paste and save; set it as the default for new messages.</li>
<li>Any other app: paste into its signature setting. Apps that take only text get the plain-text version.</li>
</ol>
</div>
</div>
</section>
</main>
<footer>Angle brand &middot; built from AngleOS/design (packages/brand). The logo loads from cdn.anglehq.net; nothing else does.</footer>
<div id="copy-source" class="offscreen" aria-hidden="true"></div>
<script data-cfasync="false">${script}</script>
</body>
</html>
`;
}
