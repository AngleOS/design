// Architectural studio desk mockup SVG templates for @angleos/print:
// - business cards (front + back flat-lay)
// - die-cut vinyl sticker sheet (all four shapes on a matte backing liner over a studio cutting surface)
// Pure JS (runs identically in browsers and Node; Node renders these SVGs to PNG via @resvg/resvg-js).
import { resolveCardSize } from "./card.mjs";
import { isDarkHex, normalizeHex } from "./color.mjs";
import { fmt } from "./svg-vector.mjs";

const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);

/** Extracts inner SVG markup and viewBox from a standalone SVG document, namespacing local IDs to avoid collisions. */
function extractInnerSvg(svg, prefix) {
  const vbMatch = svg.match(/viewBox="([^"]+)"/i);
  const viewBox = vbMatch ? vbMatch[1] : "0 0 252 144";
  const inner = svg
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "")
    .replace(/<title>[\s\S]*?<\/title>/gi, "")
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
  return { viewBox, inner };
}

/**
 * Composes a 1600×1000 architectural studio flat-lay SVG showing the card's front and back faces on a desk.
 * Clean square trimmed corners, realistic layered directional shadow, adaptive desk surface contrast.
 */
export function renderCardDeskMockupSvg({
  frontSvg,
  backSvg,
  size = "us",
  groundHex = "#07120F",
  title = "Business card desk mockup",
}) {
  const spec = typeof size === "string" ? resolveCardSize(size) : size;
  const darkCard = isDarkHex(normalizeHex(groundHex));

  // Desk surface palette adapts so both dark obsidian and crisp white cards read with razor-sharp edges.
  const desk = darkCard
    ? {
        bgStart: "#ECEAE4",
        bgMid: "#E1DDD4",
        bgEnd: "#CFCAC0",
        matLine: "#C4BEB2",
        matLineOpacity: 0.45,
        cardEdge: "#FFFFFF",
        cardEdgeOpacity: 0.14,
        shadowColor: "#141210",
        shadowOpacity: 0.28,
        contactOpacity: 0.22,
      }
    : {
        bgStart: "#262B28",
        bgMid: "#1D2220",
        bgEnd: "#131715",
        matLine: "#363E39",
        matLineOpacity: 0.55,
        cardEdge: "#000000",
        cardEdgeOpacity: 0.16,
        shadowColor: "#050706",
        shadowOpacity: 0.46,
        contactOpacity: 0.34,
      };

  const W = 1600;
  const H = 1000;
  const aspect = spec.widthPt / spec.heightPt;
  const cardW = 680;
  const cardH = cardW / aspect;

  const front = extractInnerSvg(frontSvg, "f-");
  const back = extractInnerSvg(backSvg, "b-");

  // Balanced editorial flat-lay: back card upper-right (+4.5 deg), front card lower-left (-2 deg),
  // separated cleanly so neither card obscures the other's typography or motif.
  const backPlacement = { cx: 1080, cy: 320, deg: 4.5 };
  const frontPlacement = { cx: 515, cy: 660, deg: -2.0 };

  const renderCardOnDesk = (card, { cx, cy, deg }, clipName) => {
    const x = -cardW / 2;
    const y = -cardH / 2;
    return (
      `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(deg)})">` +
      // Ambient soft studio shadow
      `<rect x="${fmt(x + 12)}" y="${fmt(y + 26)}" width="${fmt(cardW)}" height="${fmt(cardH)}" fill="${desk.shadowColor}" opacity="${desk.shadowOpacity}" filter="url(#desk-shadow-soft)"/>` +
      // Tight contact shadow directly beneath the thick card stock
      `<rect x="${fmt(x + 3)}" y="${fmt(y + 7)}" width="${fmt(cardW)}" height="${fmt(cardH)}" fill="${desk.shadowColor}" opacity="${desk.contactOpacity}" filter="url(#desk-shadow-contact)"/>` +
      // Paper stock edge bevel (1.5 px thickness catch)
      `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cardW)}" height="${fmt(cardH)}" fill="${normalizeHex(groundHex)}"/>` +
      // Clipped trimmed card artwork (square corners)
      `<g clip-path="url(#${clipName})">` +
      `<svg x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cardW)}" height="${fmt(cardH)}" viewBox="${card.viewBox}" preserveAspectRatio="none">${card.inner}</svg>` +
      `</g>` +
      // Subtle specular edge catch so card perimeter stays razor sharp
      `<rect x="${fmt(x + 0.5)}" y="${fmt(y + 0.5)}" width="${fmt(cardW - 1)}" height="${fmt(cardH - 1)}" fill="none" stroke="${desk.cardEdge}" stroke-opacity="${desk.cardEdgeOpacity}" stroke-width="1"/>` +
      `</g>`
    );
  };

  // Subtle architectural drafting mat perimeter and faint desk horizon lighting
  const matInset = 54;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<defs>` +
    `<linearGradient id="desk-surface" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${desk.bgStart}"/>` +
    `<stop offset="52%" stop-color="${desk.bgMid}"/>` +
    `<stop offset="100%" stop-color="${desk.bgEnd}"/>` +
    `</linearGradient>` +
    `<radialGradient id="desk-light" cx="28%" cy="22%" r="78%">` +
    `<stop offset="0%" stop-color="#FFFFFF" stop-opacity="${darkCard ? 0.35 : 0.08}"/>` +
    `<stop offset="100%" stop-color="#000000" stop-opacity="${darkCard ? 0.08 : 0.22}"/>` +
    `</radialGradient>` +
    `<filter id="desk-shadow-soft" x="-18%" y="-25%" width="145%" height="165%">` +
    `<feGaussianBlur stdDeviation="20"/>` +
    `</filter>` +
    `<filter id="desk-shadow-contact" x="-10%" y="-12%" width="125%" height="135%">` +
    `<feGaussianBlur stdDeviation="4.5"/>` +
    `</filter>` +
    `<clipPath id="clip-front-card"><rect x="${fmt(-cardW / 2)}" y="${fmt(-cardH / 2)}" width="${fmt(cardW)}" height="${fmt(cardH)}"/></clipPath>` +
    `<clipPath id="clip-back-card"><rect x="${fmt(-cardW / 2)}" y="${fmt(-cardH / 2)}" width="${fmt(cardW)}" height="${fmt(cardH)}"/></clipPath>` +
    `</defs>` +
    // Desk surface
    `<rect width="${W}" height="${H}" fill="url(#desk-surface)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#desk-light)"/>` +
    // Quiet architectural cutting-mat framing lines
    `<rect x="${matInset}" y="${matInset}" width="${W - 2 * matInset}" height="${H - 2 * matInset}" fill="none" stroke="${desk.matLine}" stroke-opacity="${desk.matLineOpacity}" stroke-width="1"/>` +
    `<line x1="${matInset}" y1="${H / 2}" x2="${matInset + 18}" y2="${H / 2}" stroke="${desk.matLine}" stroke-opacity="${desk.matLineOpacity}" stroke-width="1"/>` +
    `<line x1="${W - matInset - 18}" y1="${H / 2}" x2="${W - matInset}" y2="${H / 2}" stroke="${desk.matLine}" stroke-opacity="${desk.matLineOpacity}" stroke-width="1"/>` +
    `<line x1="${W / 2}" y1="${matInset}" x2="${W / 2}" y2="${matInset + 18}" stroke="${desk.matLine}" stroke-opacity="${desk.matLineOpacity}" stroke-width="1"/>` +
    `<line x1="${W / 2}" y1="${H - matInset - 18}" x2="${W / 2}" y2="${H - matInset}" stroke="${desk.matLine}" stroke-opacity="${desk.matLineOpacity}" stroke-width="1"/>` +
    // Back card (upper-right) then Front card (lower-left foreground)
    renderCardOnDesk(back, backPlacement, "clip-back-card") +
    renderCardOnDesk(front, frontPlacement, "clip-front-card") +
    `</svg>\n`
  );
}

/**
 * Composes a 1600×1100 studio flat-lay die-cut sticker-sheet mockup SVG from our own template.
 * Places 1–4 rendered stickers onto a realistic matte kiss-cut vinyl backing sheet resting on an adaptive
 * studio cutting surface, with subtle die-cut vinyl relief shadows and specular edge catch around each cut contour.
 */
export function renderStickerSheetMockupSvg({
  stickers,
  groundHex = "#07120F",
  title = "Die-cut sticker sheet mockup",
}) {
  const items = Array.isArray(stickers) ? stickers : Object.values(stickers ?? {});
  if (items.length === 0) {
    throw new Error("renderStickerSheetMockupSvg requires at least one rendered sticker");
  }

  const darkStickers = isDarkHex(normalizeHex(groundHex));
  const W = 1600;
  const H = 1100;

  // Adaptive studio surface + kiss-cut vinyl backing liner so dark and light stickers both read crisply.
  const desk = darkStickers
    ? {
        bgStart: "#E8E5DE",
        bgMid: "#DDD8CE",
        bgEnd: "#CBC5B8",
        matLine: "#BEB7A9",
        matOpacity: 0.48,
        sheetFillStart: "#F9F8F5",
        sheetFillEnd: "#EEECE6",
        sheetStroke: "#D6D2C9",
        sheetShadow: "#141210",
        sheetShadowOpacity: 0.24,
        cutGroove: "#CFCBC2",
        vinylEdge: "#FFFFFF",
        vinylEdgeOpacity: 0.2,
        stickerShadow: "#101210",
        stickerShadowOpacity: 0.28,
      }
    : {
        bgStart: "#222724",
        bgMid: "#191E1C",
        bgEnd: "#101412",
        matLine: "#343D38",
        matOpacity: 0.55,
        sheetFillStart: "#E2E0DA",
        sheetFillEnd: "#D6D3CB",
        sheetStroke: "#BAB7AE",
        sheetShadow: "#030504",
        sheetShadowOpacity: 0.52,
        cutGroove: "#ADA99F",
        vinylEdge: "#000000",
        vinylEdgeOpacity: 0.16,
        stickerShadow: "#141816",
        stickerShadowOpacity: 0.28,
      };

  // Sheet geometry centered on studio desk with subtle editorial angle (-1.1 deg)
  const sheetW = 1240;
  const sheetH = 850;
  const sheetX = -sheetW / 2;
  const sheetY = -sheetH / 2;
  const sheetR = 22;

  // Compute balanced non-overlapping slot boxes inside the backing sheet (in sheet-local coordinates).
  const pad = 64;
  const innerW = sheetW - 2 * pad;
  const innerH = sheetH - 2 * pad;
  const byShape = new Map(items.map((st) => [st.meta?.shape, st]));

  let placements = [];
  if (items.length === 1) {
    placements = [
      {
        sticker: items[0],
        box: { x: sheetX + pad + 110, y: sheetY + pad + 50, w: innerW - 220, h: innerH - 100 },
        rot: 0,
      },
    ];
  } else {
    // 4-slot balanced editorial sheet layout:
    // Top-left: circle badge (square), Top-right: motif landscape, Bottom-left: contoured icon, Bottom-right: wide horizontal lockup.
    const ordered = [
      byShape.get("badge"),
      byShape.get("motif"),
      byShape.get("icon"),
      byShape.get("horizontal"),
      ...items,
    ].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

    const gapX = 52;
    const gapY = 48;
    const topH = 420;
    const botH = innerH - topH - gapY;
    const leftTopW = 440;
    const rightTopW = innerW - leftTopW - gapX;
    const leftBotW = 470;
    const rightBotW = innerW - leftBotW - gapX;

    const slots = [
      { x: sheetX + pad, y: sheetY + pad, w: leftTopW, h: topH, rot: -1.6 },
      { x: sheetX + pad + leftTopW + gapX, y: sheetY + pad + 12, w: rightTopW, h: topH - 24, rot: 1.2 },
      { x: sheetX + pad + 14, y: sheetY + pad + topH + gapY, w: leftBotW - 28, h: botH, rot: 1.4 },
      { x: sheetX + pad + leftBotW + gapX, y: sheetY + pad + topH + gapY, w: rightBotW, h: botH, rot: -0.9 },
    ];

    placements = ordered.slice(0, 4).map((sticker, idx) => ({
      sticker,
      box: slots[idx],
      rot: slots[idx].rot,
    }));
  }

  const stickerLayers = placements
    .map(({ sticker, box, rot }, idx) => {
      const cut = sticker.cutContour;
      const cutW = cut.bbox.w || sticker.meta.cutPt.w;
      const cutH = cut.bbox.h || sticker.meta.cutPt.h;
      // Scale sticker proportionally into its slot with generous kiss-cut liner breathing room.
      const scale = Math.min((box.w * 0.88) / cutW, (box.h * 0.88) / cutH);
      const drawW = cutW * scale;
      const drawH = cutH * scale;
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      const ox = -drawW / 2;
      const oy = -drawH / 2;

      const inner = extractInnerSvg(sticker.trimmedSvg, `st${idx}-`);
      const cutPathD = cut.pathD;
      const contourTransform = `translate(${fmt(ox - cut.bbox.x * scale)} ${fmt(oy - cut.bbox.y * scale)}) scale(${fmt(scale)})`;

      return (
        `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(rot)})">` +
        // Kiss-cut groove etched subtly into the backing paper just outside the vinyl sticker
        `<g transform="${contourTransform}">` +
        `<path d="${cutPathD}" fill="none" stroke="${desk.cutGroove}" stroke-width="${fmt(2.2 / scale)}" stroke-linejoin="round" opacity="0.75"/>` +
        `</g>` +
        // Tight matte vinyl thickness shadow cast onto the backing sheet
        `<g transform="translate(2.5 5.5) ${contourTransform}" filter="url(#sticker-lift-shadow)">` +
        `<path d="${cutPathD}" fill="${desk.stickerShadow}" opacity="${desk.stickerShadowOpacity}"/>` +
        `</g>` +
        // Crisp trimmed die-cut vinyl sticker artwork
        `<svg x="${fmt(ox)}" y="${fmt(oy)}" width="${fmt(drawW)}" height="${fmt(drawH)}" viewBox="${inner.viewBox}" preserveAspectRatio="none">${inner.inner}</svg>` +
        // Subtle 1px matte vinyl specular edge along the exact cut contour
        `<g transform="${contourTransform}">` +
        `<path d="${cutPathD}" fill="none" stroke="${desk.vinylEdge}" stroke-opacity="${desk.vinylEdgeOpacity}" stroke-width="${fmt(1.1 / scale)}" stroke-linejoin="round"/>` +
        `</g>` +
        `</g>`
      );
    })
    .join("");

  const matInset = 52;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<defs>` +
    `<linearGradient id="sticker-desk-surface" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${desk.bgStart}"/>` +
    `<stop offset="52%" stop-color="${desk.bgMid}"/>` +
    `<stop offset="100%" stop-color="${desk.bgEnd}"/>` +
    `</linearGradient>` +
    `<radialGradient id="sticker-desk-light" cx="26%" cy="20%" r="80%">` +
    `<stop offset="0%" stop-color="#FFFFFF" stop-opacity="${darkStickers ? 0.32 : 0.08}"/>` +
    `<stop offset="100%" stop-color="#000000" stop-opacity="${darkStickers ? 0.08 : 0.24}"/>` +
    `</radialGradient>` +
    `<linearGradient id="sheet-liner" x1="0" y1="0" x2="0.8" y2="1">` +
    `<stop offset="0%" stop-color="${desk.sheetFillStart}"/>` +
    `<stop offset="100%" stop-color="${desk.sheetFillEnd}"/>` +
    `</linearGradient>` +
    `<linearGradient id="sheet-sheen" x1="0" y1="0" x2="1" y2="0.85">` +
    `<stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.28"/>` +
    `<stop offset="42%" stop-color="#FFFFFF" stop-opacity="0"/>` +
    `<stop offset="100%" stop-color="#000000" stop-opacity="0.04"/>` +
    `</linearGradient>` +
    `<filter id="sheet-shadow-soft" x="-12%" y="-15%" width="128%" height="135%">` +
    `<feGaussianBlur stdDeviation="22"/>` +
    `</filter>` +
    `<filter id="sheet-shadow-contact" x="-6%" y="-8%" width="115%" height="120%">` +
    `<feGaussianBlur stdDeviation="5"/>` +
    `</filter>` +
    `<filter id="sticker-lift-shadow" x="-18%" y="-20%" width="140%" height="145%">` +
    `<feGaussianBlur stdDeviation="4.5"/>` +
    `</filter>` +
    `</defs>` +
    // Studio desk ground
    `<rect width="${W}" height="${H}" fill="url(#sticker-desk-surface)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#sticker-desk-light)"/>` +
    // Quiet cutting-mat perimeter ticks
    `<rect x="${matInset}" y="${matInset}" width="${W - 2 * matInset}" height="${H - 2 * matInset}" fill="none" stroke="${desk.matLine}" stroke-opacity="${desk.matOpacity}" stroke-width="1"/>` +
    `<line x1="${matInset}" y1="${H / 2}" x2="${matInset + 18}" y2="${H / 2}" stroke="${desk.matLine}" stroke-opacity="${desk.matOpacity}" stroke-width="1"/>` +
    `<line x1="${W - matInset - 18}" y1="${H / 2}" x2="${W - matInset}" y2="${H / 2}" stroke="${desk.matLine}" stroke-opacity="${desk.matOpacity}" stroke-width="1"/>` +
    `<line x1="${W / 2}" y1="${matInset}" x2="${W / 2}" y2="${matInset + 18}" stroke="${desk.matLine}" stroke-opacity="${desk.matOpacity}" stroke-width="1"/>` +
    `<line x1="${W / 2}" y1="${H - matInset - 18}" x2="${W / 2}" y2="${H - matInset}" stroke="${desk.matLine}" stroke-opacity="${desk.matOpacity}" stroke-width="1"/>` +
    // Backing vinyl liner sheet centered on studio desk
    `<g transform="translate(${W / 2} ${H / 2}) rotate(-1.0)">` +
    `<rect x="${sheetX + 10}" y="${sheetY + 24}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="${desk.sheetShadow}" opacity="${desk.sheetShadowOpacity}" filter="url(#sheet-shadow-soft)"/>` +
    `<rect x="${sheetX + 2}" y="${sheetY + 6}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="${desk.sheetShadow}" opacity="${desk.sheetShadowOpacity * 0.72}" filter="url(#sheet-shadow-contact)"/>` +
    `<rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="url(#sheet-liner)" stroke="${desk.sheetStroke}" stroke-width="1.2"/>` +
    // Subtle sheet kiss-cut inner trim guide & registration corner ticks
    `<rect x="${sheetX + 26}" y="${sheetY + 26}" width="${sheetW - 52}" height="${sheetH - 52}" rx="12" fill="none" stroke="${desk.cutGroove}" stroke-opacity="0.55" stroke-width="0.9" stroke-dasharray="6 5"/>` +
    // Die-cut stickers laid out on the backing sheet
    stickerLayers +
    // Soft diagonal satin vinyl lighting sheen over the sheet
    `<rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="url(#sheet-sheen)" pointer-events="none"/>` +
    `</g>` +
    `</svg>\n`
  );
}
