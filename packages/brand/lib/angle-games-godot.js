// Angle Games' Godot 4 resources, from the same tokens as its web theme (angle-games.js): a Theme per colour scheme
// (.tres, text format 3) and the tokens as a ConfigFile and JSON. No GDScript is generated: games read colours and
// fonts from the Theme itself (`theme.get_color("petal", "AngleGames")`) or from the .cfg with Godot's ConfigFile.
// The build writes dist/angle-games/godot/ with them; `angle-brand angle-games-godot <dir> --res <res://path/>`
// writes them into a game with its own resource path.
import { themes, hues, neutrals, family, scales, radius, spacing, fontSizes, mix } from "./angle-games.js";

const f = (v) => String(+v.toFixed(4));
function godotColor(hex, alpha = 1) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return `Color(${f(r)}, ${f(g)}, ${f(b)}, ${f(alpha)})`;
}

export const FONT_FILES = {
  body: "Geist-Regular.ttf",
  bodyMedium: "Geist-Medium.ttf",
  bodySemibold: "Geist-SemiBold.ttf",
  heading: "Nunito-SemiBold.ttf",
  headingBold: "Nunito-Bold.ttf",
};

/**
 * One Theme resource for `name` (cream or dusk). `resPath` is where the game keeps the generated folder
 * (default res://brand/), so fonts resolve as `<resPath>fonts/<file>`.
 */
export function themeTres(name, resPath = "res://brand/") {
  if (!Object.hasOwn(themes, name)) {
    throw new Error(`@angleos/brand/angle-games/godot: no theme "${name}" (${Object.keys(themes).join(", ")})`);
  }
  const c = themes[name].colors;
  const dark = themes[name].scheme === "dark";
  const subs = [];
  const sub = (id, body) => { subs.push(`[sub_resource type="StyleBoxFlat" id="${id}"]\n${body}\n`); return `SubResource("${id}")`; };
  const box = (id, { bg, border, bw = 0, r = radius.md, mx = 16, my = 10, shadow, drawCenter = true }) => {
    const lines = [];
    if (!drawCenter) lines.push("draw_center = false");
    if (bg) lines.push(`bg_color = ${godotColor(bg)}`);
    if (bw) {
      for (const s of ["left", "top", "right", "bottom"]) lines.push(`border_width_${s} = ${bw}`);
      lines.push(`border_color = ${godotColor(border)}`);
    }
    for (const s of ["top_left", "top_right", "bottom_right", "bottom_left"]) lines.push(`corner_radius_${s} = ${r}`);
    lines.push("corner_detail = 8", "anti_aliasing = true");
    for (const [s, v] of [["left", mx], ["top", my], ["right", mx], ["bottom", my]]) lines.push(`content_margin_${s} = ${f(v)}`);
    if (shadow) lines.push(`shadow_color = ${godotColor(shadow.color, shadow.alpha)}`, `shadow_size = ${shadow.size}`, `shadow_offset = Vector2(0, ${shadow.y})`);
    return sub(id, lines.join("\n"));
  };
  const soft = { color: dark ? "#000000" : "#2B1F33", alpha: dark ? 0.35 : 0.12, size: 8, y: 3 };
  const lift = (hex, t) => mix(hex, dark ? "#FFFFFF" : "#2B1F33", t);

  const S = {
    btn: box("btn_normal", { bg: c.secondary, border: c.border, bw: 2 }),
    btnHover: box("btn_hover", { bg: c.accent, border: c.ring, bw: 2 }),
    btnPressed: box("btn_pressed", { bg: lift(c.secondary, 0.1), border: c.ring, bw: 2 }),
    btnDisabled: box("btn_disabled", { bg: c.muted, border: c.border, bw: 2 }),
    focus: box("focus", { border: c.ring, bw: 3, r: radius.md + 3, drawCenter: false }),
    pri: box("pri_normal", { bg: c.primary, shadow: soft }),
    priHover: box("pri_hover", { bg: lift(c.primary, 0.12), shadow: soft }),
    priPressed: box("pri_pressed", { bg: lift(c.primary, dark ? 0.0 : 0.15), border: c.ring, bw: 2 }),
    priDisabled: box("pri_disabled", { bg: c.muted }),
    panel: box("panel", { bg: c.card, border: c.border, bw: 2, r: radius.lg, mx: 20, my: 16, shadow: soft }),
    popup: box("popup", { bg: c.popover, border: c.border, bw: 2, r: radius.md, mx: 12, my: 10, shadow: soft }),
    tip: box("tooltip", { bg: c.popover, border: c.border, bw: 2, r: radius.md, mx: 12, my: 8 }),
    edit: box("edit", { bg: c.card, border: c.input, bw: 2, mx: 14, my: 10 }),
    editFocus: box("edit_focus", { bg: c.card, border: c.ring, bw: 3, mx: 14, my: 10 }),
    editRo: box("edit_ro", { bg: c.muted, border: c.border, bw: 2, mx: 14, my: 10 }),
    barBg: box("bar_bg", { bg: c.muted, border: c.border, bw: 2, r: radius.pill, mx: 4, my: 4 }),
    barFill: box("bar_fill", { bg: c.primary, r: radius.pill, mx: 4, my: 4 }),
    slider: box("slider", { bg: c.muted, border: c.border, bw: 1, r: radius.pill, mx: 0, my: 4 }),
    sliderFill: box("slider_fill", { bg: c.primary, r: radius.pill, mx: 0, my: 4 }),
  };
  subs.push(`[sub_resource type="StyleBoxLine" id="sep"]\ncolor = ${godotColor(c.border)}\nthickness = 2\n`);
  const sep = 'SubResource("sep")';
  subs.push(`[sub_resource type="StyleBoxEmpty" id="none"]\ncontent_margin_left = 6.0\ncontent_margin_top = 6.0\ncontent_margin_right = 6.0\ncontent_margin_bottom = 6.0\n`);
  const none = 'SubResource("none")';

  const exts = Object.entries(FONT_FILES).map(([key, file], i) => ({ key, id: `${i + 1}_${key}`, file }));
  const ext = (k) => `ExtResource("${exts.find((e) => e.key === k).id}")`;

  const L = []; // the [resource] lines
  L.push(`default_font = ${ext("body")}`, `default_font_size = ${fontSizes.body}`);
  const fc = (type, items) => { for (const [k, v] of Object.entries(items)) L.push(`${type}/${k} = ${v}`); };

  fc("Button", {
    "colors/font_color": godotColor(c.foreground), "colors/font_hover_color": godotColor(c.foreground),
    "colors/font_pressed_color": godotColor(c.foreground), "colors/font_focus_color": godotColor(c.foreground),
    "colors/font_disabled_color": godotColor(c["muted-foreground"], 0.7),
    "fonts/font": ext("bodyMedium"), "font_sizes/font_size": fontSizes.body, "constants/h_separation": 10,
    "styles/normal": S.btn, "styles/hover": S.btnHover, "styles/pressed": S.btnPressed, "styles/disabled": S.btnDisabled, "styles/focus": S.focus,
  });
  fc("PrimaryButton", {
    "base_type": '&"Button"',
    "colors/font_color": godotColor(c["primary-foreground"]), "colors/font_hover_color": godotColor(c["primary-foreground"]),
    "colors/font_pressed_color": godotColor(c["primary-foreground"]), "colors/font_focus_color": godotColor(c["primary-foreground"]),
    "colors/font_disabled_color": godotColor(c["muted-foreground"], 0.7),
    "fonts/font": ext("bodySemibold"),
    "styles/normal": S.pri, "styles/hover": S.priHover, "styles/pressed": S.priPressed, "styles/disabled": S.priDisabled,
  });
  for (const t of ["CheckBox", "CheckButton"]) {
    fc(t, { "colors/font_color": godotColor(c.foreground), "colors/font_hover_color": godotColor(c.foreground), "colors/font_pressed_color": godotColor(c.foreground), "colors/font_disabled_color": godotColor(c["muted-foreground"], 0.7), "styles/focus": S.focus, "styles/normal": none, "styles/pressed": none, "styles/hover": none, "styles/hover_pressed": none, "styles/disabled": none });
  }
  fc("Label", { "colors/font_color": godotColor(c.foreground), "font_sizes/font_size": fontSizes.body });
  fc("HeadingLabel", { base_type: '&"Label"', "fonts/font": ext("heading"), "font_sizes/font_size": fontSizes.title2 });
  fc("TitleLabel", { base_type: '&"Label"', "fonts/font": ext("headingBold"), "font_sizes/font_size": fontSizes.title1 });
  fc("DisplayLabel", { base_type: '&"Label"', "fonts/font": ext("headingBold"), "font_sizes/font_size": fontSizes.display });
  fc("AccentLabel", { base_type: '&"Label"', "colors/font_color": godotColor(c.primary), "fonts/font": ext("bodyMedium"), "font_sizes/font_size": fontSizes.callout });
  fc("CaptionLabel", { base_type: '&"Label"', "colors/font_color": godotColor(c["muted-foreground"]), "font_sizes/font_size": fontSizes.caption });
  fc("RichTextLabel", { "colors/default_color": godotColor(c.foreground), "fonts/normal_font": ext("body"), "fonts/bold_font": ext("bodySemibold"), "fonts/italics_font": ext("body"), "fonts/bold_italics_font": ext("bodySemibold"), "font_sizes/normal_font_size": fontSizes.body });
  fc("Panel", { "styles/panel": S.panel });
  fc("PanelContainer", { "styles/panel": S.panel });
  fc("PopupPanel", { "styles/panel": S.popup });
  fc("TooltipPanel", { "styles/panel": S.tip });
  fc("TooltipLabel", { "colors/font_color": godotColor(c["popover-foreground"]), "font_sizes/font_size": fontSizes.caption });
  fc("LineEdit", {
    "colors/font_color": godotColor(c.foreground), "colors/font_placeholder_color": godotColor(c["muted-foreground"]),
    "colors/font_uneditable_color": godotColor(c["muted-foreground"]), "colors/caret_color": godotColor(c.primary),
    "colors/selection_color": godotColor(c.primary, 0.3),
    "styles/normal": S.edit, "styles/focus": S.editFocus, "styles/read_only": S.editRo,
  });
  // The percentage sits centred over both the fill and the track, so it carries a halo in the track's colour.
  fc("ProgressBar", { "colors/font_color": godotColor(c.foreground), "colors/font_outline_color": godotColor(c.muted), "constants/outline_size": 5, "styles/background": S.barBg, "styles/fill": S.barFill });
  fc("HSlider", { "styles/slider": S.slider, "styles/grabber_area": S.sliderFill, "styles/grabber_area_highlight": S.sliderFill });
  fc("HSeparator", { "styles/separator": sep, "constants/separation": 12 });
  fc("VSeparator", { "styles/separator": sep, "constants/separation": 12 });

  // The brand's own names, for game code: Theme.get_color("petal", "AngleGames"). Every token a game may want.
  const T = "AngleGames";
  for (const [k, v] of Object.entries(hues)) L.push(`${T}/colors/${k} = ${godotColor(v.hex)}`);
  for (const [k, v] of Object.entries(neutrals)) L.push(`${T}/colors/${k} = ${godotColor(v.hex)}`);
  L.push(`${T}/colors/fern = ${godotColor(family.fern.hex)}`);
  for (const [k, v] of Object.entries(c)) L.push(`${T}/colors/${k.replaceAll("-", "_")} = ${godotColor(v)}`);
  for (const [k, v] of Object.entries(radius)) L.push(`${T}/constants/radius_${k} = ${v}`);
  spacing.forEach((v, i) => L.push(`${T}/constants/space_${i + 1} = ${v}`));
  for (const [k, v] of Object.entries(fontSizes)) L.push(`${T}/font_sizes/${k} = ${v}`);
  L.push(`${T}/fonts/body = ${ext("body")}`, `${T}/fonts/heading = ${ext("heading")}`, `${T}/fonts/display = ${ext("headingBold")}`);

  const loadSteps = exts.length + subs.length + 1;
  const head = `[gd_resource type="Theme" load_steps=${loadSteps} format=3]\n\n` +
    "; Generated by @angleos/brand (AngleOS/design) from lib/angle-games.js. Don't edit: change the tokens and rebuild.\n\n";
  const extLines = exts.map((e) => `[ext_resource type="FontFile" path="${resPath}fonts/${e.file}" id="${e.id}"]`).join("\n");
  return `${head}${extLines}\n\n${subs.join("\n")}\n[resource]\n${L.join("\n")}\n`;
}

/** Every token as a flat object: the JSON and ConfigFile the games and tools read. */
export function tokenData() {
  const out = {
    colors: {}, scales: {}, themes: {}, radius, spacing, font_sizes: fontSizes,
    fonts: { body: "Geist Regular", ui: "Geist Medium", heading: "Nunito SemiBold", display: "Nunito Bold" },
  };
  for (const [k, v] of Object.entries({ ...hues, ...neutrals })) out.colors[k] = v.hex;
  out.colors.fern = family.fern.hex;
  for (const [k, v] of Object.entries(scales)) out.scales[k] = v;
  for (const [k, v] of Object.entries(themes)) out.themes[k] = { scheme: v.scheme, ...v.colors };
  return out;
}

/** The same tokens as a Godot ConfigFile (`ConfigFile.new().load("res://brand/angle_games_tokens.cfg")`). */
export function tokenCfg() {
  const d = tokenData();
  const L = ["; Generated by @angleos/brand (AngleOS/design) from lib/angle-games.js. Don't edit.", ""];
  const sect = (name, obj, fmt) => { L.push(`[${name}]`, ""); for (const [k, v] of Object.entries(obj)) L.push(`${k.replaceAll("-", "_")}=${fmt(v)}`); L.push(""); };
  sect("colors", d.colors, (v) => godotColor(v));
  for (const [h, sc] of Object.entries(d.scales)) sect(`scale_${h}`, Object.fromEntries(Object.entries(sc).map(([k, v]) => [`s${k}`, v])), (v) => godotColor(v));
  for (const [t, cols] of Object.entries(d.themes)) sect(`theme_${t}`, Object.fromEntries(Object.entries(cols).filter(([k]) => k !== "scheme")), (v) => godotColor(v));
  sect("radius", d.radius, (v) => v);
  sect("font_sizes", d.font_sizes, (v) => v);
  return L.join("\n");
}
