// Architectural studio desk mockup SVG template for business cards (front + back flat-lay).
// Pure JS (runs identically in browsers and Node; Node renders this SVG to PNG via @resvg/resvg-js).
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
    .replaceAll('id="c', `id="${prefix}c`)
    .replaceAll("url(#c", `url(#${prefix}c`);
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
