// Studio product mockup SVG templates for apparel: T-shirts (front/back), collared polos, and structured 6-panel hats.
// Pure JS (runs identically in browsers and Node; Node renders these SVGs to PNG via @resvg/resvg-js).
import { isDarkHex, mixHex, normalizeHex } from "./color.mjs";
import { fmt } from "./svg-vector.mjs";

const esc = (s) => String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]);

/** Extracts inner SVG markup and viewBox from a standalone artwork SVG, prefixing local IDs to avoid collisions. */
function extractArtwork(svg, prefix) {
  const vbMatch = svg.match(/viewBox="([^"]+)"/i);
  const viewBox = vbMatch ? vbMatch[1] : "0 0 288 288";
  const inner = svg
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "")
    .replace(/<title>[\s\S]*?<\/title>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replaceAll('id="tp', `id="${prefix}tp`)
    .replaceAll("url(#tp", `url(#${prefix}tp`);
  return { viewBox, inner };
}

/** Computes adaptive studio backdrop and garment shading palette for dark vs light fabric colours. */
function studioTokens(garmentHex) {
  const fabric = normalizeHex(garmentHex);
  const dark = isDarkHex(fabric);
  const fabricHi = dark ? mixHex(fabric, "#FFFFFF", 0.14) : mixHex(fabric, "#FFFFFF", 0.42);
  const fabricMid = fabric;
  const fabricShade = dark ? mixHex(fabric, "#000000", 0.34) : mixHex(fabric, "#1A1E1C", 0.15);
  const fabricDeep = dark ? mixHex(fabric, "#000000", 0.58) : mixHex(fabric, "#141816", 0.28);
  const stitch = dark ? mixHex(fabric, "#FFFFFF", 0.22) : mixHex(fabric, "#000000", 0.22);
  const edgeStroke = dark ? mixHex(fabric, "#FFFFFF", 0.16) : mixHex(fabric, "#000000", 0.18);
  const buttonFill = dark ? mixHex(fabric, "#FFFFFF", 0.12) : mixHex(fabric, "#000000", 0.08);

  const backdrop = dark
    ? {
        bgStart: "#ECEAE4",
        bgMid: "#E1DDD4",
        bgEnd: "#CEC9BE",
        matLine: "#C2BCB0",
        matOpacity: 0.48,
        shadow: "#141210",
        shadowOpacity: 0.26,
      }
    : {
        bgStart: "#272C29",
        bgMid: "#1E2321",
        bgEnd: "#131715",
        matLine: "#38403B",
        matOpacity: 0.55,
        shadow: "#050706",
        shadowOpacity: 0.45,
      };

  return { fabric, dark, fabricHi, fabricMid, fabricShade, fabricDeep, stitch, edgeStroke, buttonFill, backdrop };
}

function renderBackdrop(W, H, backdrop, darkGarment) {
  const inset = 50;
  return (
    `<rect width="${W}" height="${H}" fill="url(#studio-bg)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#studio-key)"/>` +
    `<rect x="${inset}" y="${inset}" width="${W - 2 * inset}" height="${H - 2 * inset}" fill="none" stroke="${backdrop.matLine}" stroke-opacity="${backdrop.matOpacity}" stroke-width="1"/>` +
    `<line x1="${inset}" y1="${H / 2}" x2="${inset + 18}" y2="${H / 2}" stroke="${backdrop.matLine}" stroke-opacity="${backdrop.matOpacity}" stroke-width="1"/>` +
    `<line x1="${W - inset - 18}" y1="${H / 2}" x2="${W - inset}" y2="${H / 2}" stroke="${backdrop.matLine}" stroke-opacity="${backdrop.matOpacity}" stroke-width="1"/>` +
    `<line x1="${W / 2}" y1="${inset}" x2="${W / 2}" y2="${inset + 18}" stroke="${backdrop.matLine}" stroke-opacity="${backdrop.matOpacity}" stroke-width="1"/>` +
    `<line x1="${W / 2}" y1="${H - inset - 18}" x2="${W / 2}" y2="${H - inset}" stroke="${backdrop.matLine}" stroke-opacity="${backdrop.matOpacity}" stroke-width="1"/>` +
    (darkGarment ? "" : "")
  );
}

/**
 * Renders a 1600×1200 studio mockup SVG for a heavyweight crew-neck T-shirt (front or back)
 * with the production print SVG placed proportionally in the left-chest, full-front, or back zone.
 */
export function renderTeeMockupSvg({
  artworkSvg,
  placement = "full-front",
  garmentHex = "#07120F",
  title = "T-shirt mockup",
}) {
  const W = 1600;
  const H = 1200;
  const t = studioTokens(garmentHex);
  const art = extractArtwork(artworkSvg, "tee-");
  const isBack = placement === "back";

  // Heavyweight relaxed crew-neck silhouette (cx = 800)
  const teePath =
    "M 684 140 " +
    "C 626 154, 542 174, 488 194 " +
    "C 452 208, 424 236, 396 278 " +
    "L 292 430 " +
    "C 286 439, 288 450, 297 456 " +
    "L 428 534 " +
    "C 438 540, 449 536, 456 527 " +
    "L 522 440 " +
    "C 526 575, 530 780, 522 1044 " +
    "C 522 1054, 530 1062, 540 1064 " +
    "C 670 1078, 930 1078, 1060 1064 " +
    "C 1070 1062, 1078 1054, 1078 1044 " +
    "C 1070 780, 1074 575, 1078 440 " +
    "L 1144 527 " +
    "C 1151 536, 1162 540, 1172 534 " +
    "L 1303 456 " +
    "C 1312 450, 1314 439, 1308 430 " +
    "L 1204 278 " +
    "C 1176 236, 1148 208, 1112 194 " +
    "C 1058 174, 974 154, 916 140 " +
    (isBack
      ? "C 864 158, 736 158, 684 140 Z"
      : "C 886 206, 714 206, 684 140 Z");

  // Collar geometry: front scoop vs higher back crew-neck band
  const collarHtml = isBack
    ? `<path d="M 676 138 C 728 164, 872 164, 924 138 C 918 164, 868 188, 800 188 C 732 188, 682 164, 676 138 Z" fill="${t.fabricShade}" stroke="${t.edgeStroke}" stroke-width="1"/>` +
      `<path d="M 684 152 C 738 176, 862 176, 916 152" fill="none" stroke="${t.stitch}" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.65"/>` +
      // Shoulder seam hints
      `<path d="M 498 194 L 680 144 M 1102 194 L 920 144" fill="none" stroke="${t.stitch}" stroke-width="1.1" opacity="0.4"/>`
    : // Inner back collar shadow
      `<path d="M 684 140 C 734 154, 866 154, 916 140 C 892 204, 708 204, 684 140 Z" fill="${t.fabricDeep}"/>` +
      // Subtle woven neck tag inside back collar
      `<rect x="780" y="152" width="40" height="22" rx="2" fill="${t.dark ? "#1B211F" : "#DFDDD7"}" opacity="0.72"/>` +
      // Front ribbed crew-neck band
      `<path d="M 672 140 C 708 228, 892 228, 928 140 L 913 136 C 884 206, 716 206, 687 136 Z" fill="url(#collar-shade)" stroke="${t.edgeStroke}" stroke-width="1"/>` +
      `<path d="M 674 148 C 712 234, 888 234, 926 148" fill="none" stroke="${t.stitch}" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.58"/>`;

  // Exact proportional print area placement on the 556 px-wide garment torso
  const artRect =
    placement === "left-chest"
      ? { x: 848, y: 288, w: 146, h: 146 }
      : placement === "back"
        ? { x: 612, y: 236, w: 376, h: 501 }
        : { x: 612, y: 266, w: 376, h: 501 };

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<defs>` +
    `<linearGradient id="studio-bg" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${t.backdrop.bgStart}"/><stop offset="52%" stop-color="${t.backdrop.bgMid}"/><stop offset="100%" stop-color="${t.backdrop.bgEnd}"/>` +
    `</linearGradient>` +
    `<radialGradient id="studio-key" cx="30%" cy="20%" r="80%">` +
    `<stop offset="0%" stop-color="#FFFFFF" stop-opacity="${t.dark ? 0.34 : 0.09}"/><stop offset="100%" stop-color="#000000" stop-opacity="${t.dark ? 0.08 : 0.24}"/>` +
    `</radialGradient>` +
    `<linearGradient id="tee-body" x1="0.16" y1="0.05" x2="0.86" y2="0.95">` +
    `<stop offset="0%" stop-color="${t.fabricHi}"/>` +
    `<stop offset="28%" stop-color="${t.fabricMid}"/>` +
    `<stop offset="72%" stop-color="${t.fabricMid}"/>` +
    `<stop offset="100%" stop-color="${t.fabricShade}"/>` +
    `</linearGradient>` +
    `<linearGradient id="tee-cylinder" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0%" stop-color="#000000" stop-opacity="${t.dark ? 0.28 : 0.14}"/>` +
    `<stop offset="16%" stop-color="#FFFFFF" stop-opacity="${t.dark ? 0.06 : 0.08}"/>` +
    `<stop offset="46%" stop-color="#FFFFFF" stop-opacity="${t.dark ? 0.08 : 0.1}"/>` +
    `<stop offset="84%" stop-color="#000000" stop-opacity="${t.dark ? 0.14 : 0.07}"/>` +
    `<stop offset="100%" stop-color="#000000" stop-opacity="${t.dark ? 0.34 : 0.17}"/>` +
    `</linearGradient>` +
    `<linearGradient id="collar-shade" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="${t.fabricShade}"/><stop offset="100%" stop-color="${t.fabricMid}"/>` +
    `</linearGradient>` +
    `<filter id="garment-shadow" x="-12%" y="-12%" width="128%" height="130%">` +
    `<feGaussianBlur stdDeviation="24"/>` +
    `</filter>` +
    `<filter id="fold-blur" x="-20%" y="-20%" width="140%" height="140%">` +
    `<feGaussianBlur stdDeviation="16"/>` +
    `</filter>` +
    `<clipPath id="tee-clip"><path d="${teePath}"/></clipPath>` +
    `</defs>` +
    renderBackdrop(W, H, t.backdrop, t.dark) +
    // Layered studio drop shadow beneath garment
    `<path d="${teePath}" transform="translate(14 28)" fill="${t.backdrop.shadow}" opacity="${t.backdrop.shadowOpacity}" filter="url(#garment-shadow)"/>` +
    `<path d="${teePath}" transform="translate(4 9)" fill="${t.backdrop.shadow}" opacity="${(t.backdrop.shadowOpacity * 0.65).toFixed(2)}" filter="url(#fold-blur)"/>` +
    // Garment base fill
    `<path d="${teePath}" fill="url(#tee-body)"/>` +
    // Clipped shading, folds, seams, and printed artwork
    `<g clip-path="url(#tee-clip)">` +
    `<rect x="260" y="120" width="1080" height="980" fill="url(#tee-cylinder)"/>` +
    // Soft armhole & lower-torso cotton drape shading
    `<path d="M 526 420 C 556 500, 560 660, 540 820" fill="none" stroke="#000000" stroke-width="42" stroke-linecap="round" opacity="${t.dark ? 0.16 : 0.05}" filter="url(#fold-blur)"/>` +
    `<path d="M 1074 420 C 1044 500, 1040 660, 1060 820" fill="none" stroke="#000000" stroke-width="42" stroke-linecap="round" opacity="${t.dark ? 0.18 : 0.055}" filter="url(#fold-blur)"/>` +
    `<ellipse cx="760" cy="480" rx="185" ry="260" fill="#FFFFFF" opacity="${t.dark ? 0.035 : 0.09}" filter="url(#garment-shadow)"/>` +
    // Set-in sleeve seam lines
    `<path d="M 498 194 C 522 276, 526 356, 522 440" fill="none" stroke="${t.stitch}" stroke-width="1.3" opacity="0.45"/>` +
    `<path d="M 1102 194 C 1078 276, 1074 356, 1078 440" fill="none" stroke="${t.stitch}" stroke-width="1.3" opacity="0.45"/>` +
    // Twin-needle sleeve cuff & bottom hem stitching
    `<path d="M 306 420 L 444 502 M 314 410 L 452 492" fill="none" stroke="${t.stitch}" stroke-width="1.1" stroke-dasharray="4 3" opacity="0.5"/>` +
    `<path d="M 1294 420 L 1156 502 M 1286 410 L 1148 492" fill="none" stroke="${t.stitch}" stroke-width="1.1" stroke-dasharray="4 3" opacity="0.5"/>` +
    `<path d="M 526 1036 C 670 1050, 930 1050, 1074 1036 M 526 1044 C 670 1058, 930 1058, 1074 1044" fill="none" stroke="${t.stitch}" stroke-width="1.1" stroke-dasharray="5 3" opacity="0.52"/>` +
    // Placed transparent print artwork (zero bounding rectangle overlay)
    `<svg x="${fmt(artRect.x)}" y="${fmt(artRect.y)}" width="${fmt(artRect.w)}" height="${fmt(artRect.h)}" viewBox="${art.viewBox}" preserveAspectRatio="xMidYMid meet">${art.inner}</svg>` +
    `</g>` +
    collarHtml +
    // Crisp silhouette hairline
    `<path d="${teePath}" fill="none" stroke="${t.edgeStroke}" stroke-width="1.2"/>` +
    `</svg>\n`
  );
}

/**
 * Renders a 1600×1200 studio mockup SVG for a collared pique polo shirt with 2-button placket,
 * ribbed sleeve cuffs, and raised left-chest embroidery artwork.
 */
export function renderPoloMockupSvg({
  artworkSvg,
  garmentHex = "#07120F",
  title = "Polo shirt mockup",
}) {
  const W = 1600;
  const H = 1200;
  const t = studioTokens(garmentHex);
  const art = extractArtwork(artworkSvg, "polo-");

  const poloPath =
    "M 692 146 " +
    "C 626 160, 540 176, 492 198 " +
    "C 456 214, 430 242, 404 282 " +
    "L 310 424 " +
    "C 304 433, 306 444, 315 450 " +
    "L 434 522 " +
    "C 444 528, 455 524, 462 515 " +
    "L 528 434 " +
    "C 534 570, 536 785, 530 1052 " +
    "C 530 1062, 538 1068, 548 1068 " +
    "L 1052 1068 " +
    "C 1062 1068, 1070 1062, 1070 1052 " +
    "C 1064 785, 1066 570, 1072 434 " +
    "L 1138 515 " +
    "C 1145 524, 1156 528, 1166 522 " +
    "L 1285 450 " +
    "C 1294 444, 1296 433, 1290 424 " +
    "L 1196 282 " +
    "C 1170 242, 1144 214, 1108 198 " +
    "C 1060 176, 974 160, 908 146 " +
    "C 860 184, 740 184, 692 146 Z";

  // Left-chest embroidery area (wearer's left = viewer's right, aligned cleanly with lower placket)
  const artRect = { x: 856, y: 292, w: 136, h: 136 };

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<defs>` +
    `<linearGradient id="studio-bg" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${t.backdrop.bgStart}"/><stop offset="52%" stop-color="${t.backdrop.bgMid}"/><stop offset="100%" stop-color="${t.backdrop.bgEnd}"/>` +
    `</linearGradient>` +
    `<radialGradient id="studio-key" cx="30%" cy="20%" r="80%">` +
    `<stop offset="0%" stop-color="#FFFFFF" stop-opacity="${t.dark ? 0.34 : 0.09}"/><stop offset="100%" stop-color="#000000" stop-opacity="${t.dark ? 0.08 : 0.24}"/>` +
    `</radialGradient>` +
    `<linearGradient id="polo-body" x1="0.16" y1="0.06" x2="0.86" y2="0.94">` +
    `<stop offset="0%" stop-color="${t.fabricHi}"/>` +
    `<stop offset="30%" stop-color="${t.fabricMid}"/>` +
    `<stop offset="74%" stop-color="${t.fabricMid}"/>` +
    `<stop offset="100%" stop-color="${t.fabricShade}"/>` +
    `</linearGradient>` +
    `<linearGradient id="polo-cylinder" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0%" stop-color="#000000" stop-opacity="${t.dark ? 0.28 : 0.14}"/>` +
    `<stop offset="18%" stop-color="#FFFFFF" stop-opacity="${t.dark ? 0.06 : 0.09}"/>` +
    `<stop offset="48%" stop-color="#FFFFFF" stop-opacity="${t.dark ? 0.07 : 0.1}"/>` +
    `<stop offset="84%" stop-color="#000000" stop-opacity="${t.dark ? 0.15 : 0.08}"/>` +
    `<stop offset="100%" stop-color="#000000" stop-opacity="${t.dark ? 0.34 : 0.17}"/>` +
    `</linearGradient>` +
    `<linearGradient id="collar-wing-l" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${t.fabricHi}"/><stop offset="100%" stop-color="${t.fabricMid}"/>` +
    `</linearGradient>` +
    `<linearGradient id="collar-wing-r" x1="1" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="${t.fabricMid}"/><stop offset="100%" stop-color="${t.fabricShade}"/>` +
    `</linearGradient>` +
    // Subtle pique knit cross-dot texture pattern
    `<pattern id="pique" width="6" height="6" patternUnits="userSpaceOnUse">` +
    `<circle cx="1.5" cy="1.5" r="0.7" fill="${t.dark ? "#FFFFFF" : "#000000"}" opacity="${t.dark ? 0.035 : 0.03}"/>` +
    `<circle cx="4.5" cy="4.5" r="0.7" fill="${t.dark ? "#000000" : "#FFFFFF"}" opacity="${t.dark ? 0.08 : 0.06}"/>` +
    `</pattern>` +
    `<filter id="garment-shadow" x="-12%" y="-12%" width="128%" height="130%"><feGaussianBlur stdDeviation="24"/></filter>` +
    `<filter id="fold-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>` +
    `<filter id="stitch-shadow" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="1.1"/></filter>` +
    `<clipPath id="polo-clip"><path d="${poloPath}"/></clipPath>` +
    `</defs>` +
    renderBackdrop(W, H, t.backdrop, t.dark) +
    // Studio drop shadow
    `<path d="${poloPath}" transform="translate(14 28)" fill="${t.backdrop.shadow}" opacity="${t.backdrop.shadowOpacity}" filter="url(#garment-shadow)"/>` +
    `<path d="${poloPath}" transform="translate(4 8)" fill="${t.backdrop.shadow}" opacity="${(t.backdrop.shadowOpacity * 0.65).toFixed(2)}" filter="url(#fold-blur)"/>` +
    // Polo body
    `<path d="${poloPath}" fill="url(#polo-body)"/>` +
    `<g clip-path="url(#polo-clip)">` +
    `<rect x="280" y="120" width="1040" height="980" fill="url(#pique)"/>` +
    `<rect x="280" y="120" width="1040" height="980" fill="url(#polo-cylinder)"/>` +
    // Soft drape folds
    `<path d="M 534 420 C 562 510, 566 670, 548 830" fill="none" stroke="#000000" stroke-width="36" opacity="${t.dark ? 0.18 : 0.055}" filter="url(#fold-blur)"/>` +
    `<path d="M 1066 420 C 1038 510, 1034 670, 1052 830" fill="none" stroke="#000000" stroke-width="36" opacity="${t.dark ? 0.2 : 0.06}" filter="url(#fold-blur)"/>` +
    // Set-in sleeve seams
    `<path d="M 502 198 C 526 276, 530 356, 528 434" fill="none" stroke="${t.stitch}" stroke-width="1.3" opacity="0.48"/>` +
    `<path d="M 1098 198 C 1074 276, 1070 356, 1072 434" fill="none" stroke="${t.stitch}" stroke-width="1.3" opacity="0.48"/>` +
    // Ribbed knit sleeve cuffs
    `<path d="M 314 416 L 446 496 L 434 522 L 304 442 Z" fill="${t.fabricShade}" opacity="0.45"/>` +
    `<path d="M 1286 416 L 1154 496 L 1166 522 L 1296 442 Z" fill="${t.fabricShade}" opacity="0.45"/>` +
    // Straight bottom hem twin-needle stitching
    `<line x1="532" y1="1042" x2="1068" y2="1042" stroke="${t.stitch}" stroke-width="1.1" stroke-dasharray="5 3" opacity="0.52"/>` +
    `<line x1="532" y1="1050" x2="1068" y2="1050" stroke="${t.stitch}" stroke-width="1.1" stroke-dasharray="5 3" opacity="0.52"/>` +
    // Collar shadow cast onto chest
    `<path d="M 684 152 L 656 266 L 782 222 L 818 222 L 944 266 L 916 152 Z" fill="#000000" opacity="${t.dark ? 0.36 : 0.14}" filter="url(#fold-blur)"/>` +
    // 2-button center placket
    `<rect x="774" y="198" width="52" height="206" rx="2" fill="${t.fabricMid}" stroke="${t.edgeStroke}" stroke-width="1"/>` +
    `<rect x="779" y="202" width="42" height="198" fill="none" stroke="${t.stitch}" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>` +
    // Center placket overlap shadow & bar tack
    `<line x1="800" y1="204" x2="800" y2="400" stroke="#000000" stroke-width="1.2" opacity="${t.dark ? 0.45 : 0.18}"/>` +
    `<line x1="775" y1="396" x2="825" y2="396" stroke="${t.stitch}" stroke-width="1.5" opacity="0.65"/>` +
    // Two tonal matte polo buttons
    [264, 336]
      .map(
        (by) =>
          `<circle cx="801" cy="${by + 2}" r="11" fill="#000000" opacity="0.28"/>` +
          `<circle cx="800" cy="${by}" r="10.5" fill="${t.buttonFill}" stroke="${t.edgeStroke}" stroke-width="1.1"/>` +
          `<circle cx="800" cy="${by}" r="7" fill="none" stroke="${t.stitch}" stroke-width="0.7" opacity="0.45"/>` +
          `<line x1="797" y1="${by - 2.5}" x2="803" y2="${by + 2.5}" stroke="${t.stitch}" stroke-width="1.3"/>` +
          `<line x1="803" y1="${by - 2.5}" x2="797" y2="${by + 2.5}" stroke="${t.stitch}" stroke-width="1.3"/>`,
      )
      .join("") +
    // Raised left-chest embroidery: subtle stitch drop shadow + crisp flat thread artwork
    `<g transform="translate(0.9 1.6)" opacity="${t.dark ? 0.55 : 0.34}" filter="url(#stitch-shadow)">` +
    `<svg x="${fmt(artRect.x)}" y="${fmt(artRect.y)}" width="${fmt(artRect.w)}" height="${fmt(artRect.h)}" viewBox="${art.viewBox}" preserveAspectRatio="xMidYMid meet">${art.inner.replaceAll(/fill="#[0-9A-Fa-f]{6}"/g, 'fill="#000000"').replaceAll(/stroke="#[0-9A-Fa-f]{6}"/g, 'stroke="#000000"')}</svg>` +
    `</g>` +
    `<svg x="${fmt(artRect.x)}" y="${fmt(artRect.y)}" width="${fmt(artRect.w)}" height="${fmt(artRect.h)}" viewBox="${art.viewBox}" preserveAspectRatio="xMidYMid meet">${art.inner}</svg>` +
    `</g>` +
    // Inner collar stand & neck interior
    `<path d="M 692 146 C 734 126, 866 126, 908 146 C 896 184, 842 204, 800 204 C 758 204, 704 184, 692 146 Z" fill="${t.fabricDeep}" stroke="${t.edgeStroke}" stroke-width="1"/>` +
    `<path d="M 702 146 C 742 132, 858 132, 898 146 C 864 162, 736 162, 702 146 Z" fill="${t.fabricShade}"/>` +
    // Tailored folded collar wings (natural roll hugging the collar stand)
    `<path d="M 692 146 C 718 136, 764 152, 798 202 L 774 220 L 658 248 C 660 206, 674 166, 692 146 Z" fill="url(#collar-wing-l)" stroke="${t.edgeStroke}" stroke-width="1.2"/>` +
    `<path d="M 908 146 C 882 136, 836 152, 802 202 L 826 220 L 942 248 C 940 206, 926 166, 908 146 Z" fill="url(#collar-wing-r)" stroke="${t.edgeStroke}" stroke-width="1.2"/>` +
    // Collar edge topstitching
    `<path d="M 666 238 L 774 213" fill="none" stroke="${t.stitch}" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>` +
    `<path d="M 934 238 L 826 213" fill="none" stroke="${t.stitch}" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>` +
    // Outer silhouette hairline
    `<path d="${poloPath}" fill="none" stroke="${t.edgeStroke}" stroke-width="1.2"/>` +
    `</svg>\n`
  );
}

/**
 * Renders a 1600×1200 studio mockup SVG for a structured 6-panel cap / dad hat
 * with curved visor, panel seams, stitched eyelets, and raised front-panel embroidery.
 */
export function renderHatMockupSvg({
  artworkSvg,
  garmentHex = "#07120F",
  title = "Hat mockup",
}) {
  const W = 1600;
  const H = 1200;
  const t = studioTokens(garmentHex);
  const art = extractArtwork(artworkSvg, "hat-");

  // Structured low-profile 6-panel crown silhouette (cx = 800)
  const crownPath =
    "M 468 678 " +
    "C 464 476, 566 286, 800 282 " +
    "C 1034 286, 1136 476, 1132 678 " +
    "C 1020 634, 580 634, 468 678 Z";

  // Curved brim / visor silhouette
  const visorOuterPath =
    "M 472 674 " +
    "C 420 718, 376 774, 374 804 " +
    "C 372 824, 396 840, 444 856 " +
    "C 562 894, 684 912, 800 912 " +
    "C 916 912, 1038 894, 1156 856 " +
    "C 1204 840, 1228 824, 1226 804 " +
    "C 1224 774, 1180 718, 1128 674 " +
    "C 1020 630, 580 630, 472 674 Z";

  // Subtle dark visor underside curve beneath the rim
  const visorUnderPath =
    "M 380 812 " +
    "C 418 854, 586 926, 800 926 " +
    "C 1014 926, 1182 854, 1220 812 " +
    "C 1170 848, 994 906, 800 906 " +
    "C 606 906, 430 848, 380 812 Z";

  // Front-panel embroidery area (4.5 × 2.25 in proportional to crown front panel)
  const artRect = { x: 604, y: 432, w: 392, h: 196 };

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">` +
    `<title>${esc(title)}</title>` +
    `<defs>` +
    `<linearGradient id="studio-bg" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${t.backdrop.bgStart}"/><stop offset="52%" stop-color="${t.backdrop.bgMid}"/><stop offset="100%" stop-color="${t.backdrop.bgEnd}"/>` +
    `</linearGradient>` +
    `<radialGradient id="studio-key" cx="30%" cy="20%" r="80%">` +
    `<stop offset="0%" stop-color="#FFFFFF" stop-opacity="${t.dark ? 0.34 : 0.09}"/><stop offset="100%" stop-color="#000000" stop-opacity="${t.dark ? 0.08 : 0.24}"/>` +
    `</radialGradient>` +
    `<radialGradient id="crown-light" cx="36%" cy="28%" r="72%">` +
    `<stop offset="0%" stop-color="${t.fabricHi}"/>` +
    `<stop offset="46%" stop-color="${t.fabricMid}"/>` +
    `<stop offset="86%" stop-color="${t.fabricShade}"/>` +
    `<stop offset="100%" stop-color="${t.fabricDeep}"/>` +
    `</radialGradient>` +
    `<linearGradient id="visor-light" x1="0.2" y1="0" x2="0.82" y2="1">` +
    `<stop offset="0%" stop-color="${t.fabricHi}"/>` +
    `<stop offset="44%" stop-color="${t.fabricMid}"/>` +
    `<stop offset="100%" stop-color="${t.fabricShade}"/>` +
    `</linearGradient>` +
    // Subtle cotton twill diagonal weave
    `<pattern id="twill" width="8" height="8" patternUnits="userSpaceOnUse">` +
    `<path d="M 0 8 L 8 0 M -2 2 L 2 -2 M 6 10 L 10 6" stroke="${t.dark ? "#FFFFFF" : "#000000"}" stroke-width="0.6" opacity="${t.dark ? 0.035 : 0.03}"/>` +
    `</pattern>` +
    `<filter id="hat-shadow" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="24"/></filter>` +
    `<filter id="hat-contact" x="-15%" y="-15%" width="130%" height="135%"><feGaussianBlur stdDeviation="7"/></filter>` +
    `<filter id="stitch-shadow" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="1.1"/></filter>` +
    `<clipPath id="crown-clip"><path d="${crownPath}"/></clipPath>` +
    `<clipPath id="visor-clip"><path d="${visorOuterPath}"/></clipPath>` +
    `</defs>` +
    renderBackdrop(W, H, t.backdrop, t.dark) +
    // Ground studio shadow beneath the cap & visor
    `<ellipse cx="806" cy="918" rx="418" ry="62" fill="${t.backdrop.shadow}" opacity="${t.backdrop.shadowOpacity}" filter="url(#hat-shadow)"/>` +
    `<ellipse cx="802" cy="912" rx="340" ry="26" fill="${t.backdrop.shadow}" opacity="${(t.backdrop.shadowOpacity * 0.72).toFixed(2)}" filter="url(#hat-contact)"/>` +
    // Top fabric-covered button (squatcho)
    `<ellipse cx="800" cy="278" rx="26" ry="12" fill="${t.fabricShade}" stroke="${t.edgeStroke}" stroke-width="1.2"/>` +
    `<ellipse cx="796" cy="275" rx="15" ry="5" fill="${t.fabricHi}" opacity="0.5"/>` +
    // Crown base
    `<path d="${crownPath}" fill="url(#crown-light)"/>` +
    `<g clip-path="url(#crown-clip)">` +
    `<rect x="450" y="260" width="700" height="440" fill="url(#twill)"/>` +
    // 6-panel structural seams & twin-needle topstitching
    `<path d="M 800 282 L 800 644" fill="none" stroke="#000000" stroke-width="1.4" opacity="${t.dark ? 0.35 : 0.14}"/>` +
    `<path d="M 795 288 L 795 642 M 805 288 L 805 642" fill="none" stroke="${t.stitch}" stroke-width="0.9" stroke-dasharray="3 3" opacity="0.38"/>` +
    // Left and right front-to-side panel seams
    `<path d="M 786 284 C 668 338, 588 468, 574 654" fill="none" stroke="#000000" stroke-width="1.5" opacity="${t.dark ? 0.42 : 0.16}"/>` +
    `<path d="M 780 286 C 662 340, 582 470, 568 654" fill="none" stroke="${t.stitch}" stroke-width="1" stroke-dasharray="4 3" opacity="0.52"/>` +
    `<path d="M 814 284 C 932 338, 1012 468, 1026 654" fill="none" stroke="#000000" stroke-width="1.5" opacity="${t.dark ? 0.42 : 0.16}"/>` +
    `<path d="M 820 286 C 938 340, 1018 470, 1032 654" fill="none" stroke="${t.stitch}" stroke-width="1" stroke-dasharray="4 3" opacity="0.52"/>` +
    // Stitched ventilation eyelets on front-upper and side panels
    [
      [690, 354, 10, 8],
      [910, 354, 10, 8],
      [554, 434, 9, 10],
      [1046, 434, 9, 10],
    ]
      .map(
        ([ex, ey, rx, ry]) =>
          `<ellipse cx="${ex}" cy="${ey}" rx="${rx}" ry="${ry}" fill="${t.fabricDeep}" stroke="${t.stitch}" stroke-width="2.6" opacity="0.72"/>`,
      )
      .join("") +
    // Subtle lower-crown shadow just above visor seam
    `<path d="M 468 670 C 580 624, 1020 624, 1132 670" fill="none" stroke="#000000" stroke-width="22" opacity="${t.dark ? 0.36 : 0.14}" filter="url(#hat-contact)"/>` +
    // Raised front-panel embroidery artwork
    `<g transform="translate(0.9 1.6)" opacity="${t.dark ? 0.58 : 0.36}" filter="url(#stitch-shadow)">` +
    `<svg x="${fmt(artRect.x)}" y="${fmt(artRect.y)}" width="${fmt(artRect.w)}" height="${fmt(artRect.h)}" viewBox="${art.viewBox}" preserveAspectRatio="xMidYMid meet">${art.inner.replaceAll(/fill="#[0-9A-Fa-f]{6}"/g, 'fill="#000000"').replaceAll(/stroke="#[0-9A-Fa-f]{6}"/g, 'stroke="#000000"')}</svg>` +
    `</g>` +
    `<svg x="${fmt(artRect.x)}" y="${fmt(artRect.y)}" width="${fmt(artRect.w)}" height="${fmt(artRect.h)}" viewBox="${art.viewBox}" preserveAspectRatio="xMidYMid meet">${art.inner}</svg>` +
    `</g>` +
    `<path d="${crownPath}" fill="none" stroke="${t.edgeStroke}" stroke-width="1.2"/>` +
    // Visor underside lip
    `<path d="${visorUnderPath}" fill="${t.fabricDeep}" stroke="${t.edgeStroke}" stroke-width="1"/>` +
    // Curved visor top surface
    `<path d="${visorOuterPath}" fill="url(#visor-light)"/>` +
    `<g clip-path="url(#visor-clip)">` +
    `<rect x="360" y="620" width="880" height="310" fill="url(#twill)"/>` +
    // Soft shadow from crown onto rear of visor
    `<path d="M 472 674 C 580 630, 1020 630, 1128 674" fill="none" stroke="#000000" stroke-width="28" opacity="${t.dark ? 0.42 : 0.18}" filter="url(#hat-contact)"/>` +
    // 5 parallel concentric rows of curved visor topstitching
    [18, 36, 54, 72, 90]
      .map(
        (off) =>
          `<path d="M ${fmt(392 + off * 0.45)} ${fmt(810 - off * 0.88)} C ${fmt(546 + off * 0.25)} ${fmt(896 - off * 0.96)}, ${fmt(1054 - off * 0.25)} ${fmt(896 - off * 0.96)}, ${fmt(1208 - off * 0.45)} ${fmt(810 - off * 0.88)}" fill="none" stroke="${t.stitch}" stroke-width="1.15" stroke-dasharray="4 3" opacity="0.52"/>`,
      )
      .join("") +
    // Soft center-front specular sheen along visor ridge
    `<ellipse cx="770" cy="790" rx="230" ry="38" fill="#FFFFFF" opacity="${t.dark ? 0.06 : 0.14}" filter="url(#hat-shadow)"/>` +
    `</g>` +
    `<path d="${visorOuterPath}" fill="none" stroke="${t.edgeStroke}" stroke-width="1.3"/>` +
    `</svg>\n`
  );
}
