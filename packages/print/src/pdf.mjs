// Deterministic, zero-dependency pure-JS PDF 1.4 / 1.5 vector writer for @angleos/print.
// Runs identically in Node and browsers (byte-for-byte identical output between CLI and Storybook).
// Emits /MediaBox, /BleedBox, /TrimBox, /ArtBox (safe area), press crop marks, /DeviceCMYK or /DeviceRGB
// colour operators, optional /Separation spot colours (e.g. CutContour) with overprint /ExtGState,
// optional PDF 1.5 /OCG layers (Artwork, CutContour), vector paths (including outlined glyphs), and zero /Font objects.
import { hexToCmyk, hexToRgbUnit, normalizeHex } from "./color.mjs";

const enc = new TextEncoder();

const pf = (v) => {
  const r = Math.abs(v) < 1e-5 ? 0 : +v.toFixed(4);
  return String(r);
};

const pdfString = (s) =>
  "(" +
  String(s)
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)")
    .replace(/[^\x20-\x7E]/g, " ") +
  ")";

const pdfName = (s) => "/" + String(s).replace(/[^A-Za-z0-9._-]/g, "");

function colorOps(hex, colorMode, isStroke) {
  const norm = normalizeHex(hex);
  if (colorMode === "rgb") {
    const [r, g, b] = hexToRgbUnit(norm);
    return `${pf(r)} ${pf(g)} ${pf(b)} ${isStroke ? "RG" : "rg"}`;
  }
  const [c, m, y, k] = hexToCmyk(norm);
  return `${pf(c)} ${pf(m)} ${pf(y)} ${pf(k)} ${isStroke ? "K" : "k"}`;
}

function capCode(cap) {
  if (cap === "round") return 1;
  if (cap === "square") return 2;
  return 0;
}

function joinCode(join) {
  if (join === "round") return 1;
  if (join === "bevel") return 2;
  return 0;
}

function emitPathCommands(lines, commands, py) {
  for (const c of commands) {
    if (c.type === "M") lines.push(`${pf(c.x)} ${pf(py(c.y))} m`);
    else if (c.type === "L") lines.push(`${pf(c.x)} ${pf(py(c.y))} l`);
    else if (c.type === "C") {
      lines.push(`${pf(c.x1)} ${pf(py(c.y1))} ${pf(c.x2)} ${pf(py(c.y2))} ${pf(c.x)} ${pf(py(c.y))} c`);
    } else if (c.type === "Z") lines.push("h");
  }
}

/**
 * Compiles one page's vector ops (in top-left coordinates) into a PDF content stream,
 * including optional named spot colours, optional PDF layers (/OC BDC...EMC), and press crop marks.
 */
function buildPageStream(page, { mediaW, mediaH, bleedBox, trimBox, colorMode, cropMarks, spotMap, layerMap }) {
  const lines = [];
  const py = (y) => mediaH - y;

  const emitShape = (op) => {
    const hasSpotFill = Boolean(op.spotFill && spotMap.has(op.spotFill));
    const hasSpotStroke = Boolean(op.spotStroke && spotMap.has(op.spotStroke) && (op.strokeWidth ?? 0) > 0);
    const hasFill = hasSpotFill || (op.fill && op.fill !== "none");
    const hasStroke = hasSpotStroke || (op.stroke && op.stroke !== "none" && (op.strokeWidth ?? 0) > 0);
    if (!hasFill && !hasStroke) return;

    lines.push("q");
    if (op.clip) {
      const c = op.clip;
      lines.push(`${pf(c.x)} ${pf(mediaH - (c.y + c.h))} ${pf(c.w)} ${pf(c.h)} re W n`);
    }
    if (op.clipCommands && op.clipCommands.length > 0) {
      emitPathCommands(lines, op.clipCommands, py);
      lines.push("W n");
    }
    if (hasSpotFill) {
      const spot = spotMap.get(op.spotFill);
      if (spot.overprint) lines.push("/GSOP gs");
      lines.push(`/${spot.csKey} cs ${pf(op.spotTint ?? 1)} scn`);
    } else if (hasFill) {
      lines.push(colorOps(op.fill, colorMode, false));
    }
    if (hasSpotStroke) {
      const spot = spotMap.get(op.spotStroke);
      if (spot.overprint) lines.push("/GSOP gs");
      lines.push(`/${spot.csKey} CS ${pf(op.spotTint ?? 1)} SCN`);
      lines.push(`${pf(op.strokeWidth)} w`);
      if (op.strokeLinecap) lines.push(`${capCode(op.strokeLinecap)} J`);
      if (op.strokeLinejoin) lines.push(`${joinCode(op.strokeLinejoin)} j`);
    } else if (hasStroke) {
      lines.push(colorOps(op.stroke, colorMode, true));
      lines.push(`${pf(op.strokeWidth)} w`);
      if (op.strokeLinecap) lines.push(`${capCode(op.strokeLinecap)} J`);
      if (op.strokeLinejoin) lines.push(`${joinCode(op.strokeLinejoin)} j`);
    }

    if (op.type === "rect") {
      lines.push(`${pf(op.x)} ${pf(mediaH - (op.y + op.h))} ${pf(op.w)} ${pf(op.h)} re`);
    } else if (op.type === "line") {
      lines.push(`${pf(op.x1)} ${pf(py(op.y1))} m ${pf(op.x2)} ${pf(py(op.y2))} l`);
    } else if (op.type === "path") {
      emitPathCommands(lines, op.commands, py);
    }

    if (hasFill && hasStroke) lines.push("B");
    else if (hasFill) lines.push("f");
    else lines.push("S");
    lines.push("Q");
  };

  if (layerMap.size > 0) {
    // Emit each declared layer cleanly in order (e.g. Artwork clipped to bleed/contour, then CutContour unclipped).
    for (const [layerName, ocKey] of layerMap.entries()) {
      const layerOps = page.ops.filter((op) => (op.layer ?? layerName) === layerName);
      if (layerOps.length === 0) continue;
      lines.push(`/OC /${ocKey} BDC`);
      const clipForLayer = page.layerClips?.[layerName];
      if (clipForLayer && clipForLayer.length > 0) {
        lines.push("q");
        emitPathCommands(lines, clipForLayer, py);
        lines.push("W n");
        for (const op of layerOps) emitShape(op);
        lines.push("Q");
      } else {
        for (const op of layerOps) emitShape(op);
      }
      lines.push("EMC");
    }
  } else {
    // Default (business cards): clip artwork cleanly to BleedBox so nothing spills into the crop-mark gutter.
    lines.push("q");
    if (page.clipCommands && page.clipCommands.length > 0) {
      emitPathCommands(lines, page.clipCommands, py);
      lines.push("W n");
    } else {
      lines.push(`${pf(bleedBox.x)} ${pf(mediaH - (bleedBox.y + bleedBox.h))} ${pf(bleedBox.w)} ${pf(bleedBox.h)} re W n`);
    }
    for (const op of page.ops) emitShape(op);
    lines.push("Q");
  }

  // Press crop marks outside BleedBox indicating exact TrimBox corners.
  if (cropMarks) {
    const offset = 3; // 3 pt gap beyond bleed edge
    const len = 15; // 15 pt hairline crop tick
    const tx0 = trimBox.x;
    const tx1 = trimBox.x + trimBox.w;
    const ty0 = trimBox.y;
    const ty1 = trimBox.y + trimBox.h;
    const bx0 = bleedBox.x;
    const bx1 = bleedBox.x + bleedBox.w;
    const by0 = bleedBox.y;
    const by1 = bleedBox.y + bleedBox.h;

    lines.push("q");
    // Registration black (100% all plates in CMYK, pure black in RGB)
    lines.push(colorMode === "rgb" ? "0 0 0 RG" : "1 1 1 1 K");
    lines.push("0.25 w 0 J");

    const mark = (x1, y1, x2, y2) => lines.push(`${pf(x1)} ${pf(py(y1))} m ${pf(x2)} ${pf(py(y2))} l S`);
    // Top-left trim corner
    mark(tx0, by0 - offset, tx0, by0 - offset - len);
    mark(bx0 - offset, ty0, bx0 - offset - len, ty0);
    // Top-right trim corner
    mark(tx1, by0 - offset, tx1, by0 - offset - len);
    mark(bx1 + offset, ty0, bx1 + offset + len, ty0);
    // Bottom-left trim corner
    mark(tx0, by1 + offset, tx0, by1 + offset + len);
    mark(bx0 - offset, ty1, bx0 - offset - len, ty1);
    // Bottom-right trim corner
    mark(tx1, by1 + offset, tx1, by1 + offset + len);
    mark(bx1 + offset, ty1, bx1 + offset + len, ty1);
    lines.push("Q");
  }

  return lines.join("\n") + "\n";
}

/**
 * Writes a multi-page vector PDF document with exact print geometry boxes (/MediaBox, /BleedBox, /TrimBox, /ArtBox).
 * Supports optional /Separation spot colours (e.g. CutContour) and PDF 1.5 /OCG layers.
 * Every text glyph must already be outlined as path commands (zero /Font objects).
 */
export function writeVectorPdf({
  title = "Business Card",
  author = "Angle",
  creator = "@angleos/print",
  mediaW,
  mediaH,
  bleedBox,
  trimBox,
  artBox,
  colorMode = "cmyk",
  cropMarks = true,
  spotColors = [],
  layers = [],
  pages,
}) {
  const hasLayers = layers.length > 0;
  const hasSpots = spotColors.length > 0;
  const needsOverprint = spotColors.some((s) => s.overprint);
  // Object allocation:
  // 1: Catalog
  // 2: Pages
  // 3: Info
  // 4 + 2*i: Page i
  // 5 + 2*i: Content stream i
  // Optional extra objects after pages (keeps default card object numbering 100% identical):
  // - tint transform functions for each spot colour
  // - overprint /ExtGState (if needed)
  // - /OCG dictionaries for each layer (if needed)
  const objects = [];
  const pageRefs = pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  let nextObjId = 4 + pages.length * 2;

  const spotMap = new Map();
  const extraObjects = [];
  const colorSpaceEntries = [];
  for (let i = 0; i < spotColors.length; i++) {
    const s = spotColors[i];
    const [c, m, y, k] = s.cmyk ?? [0, 1, 0, 0];
    const fnObjId = nextObjId++;
    extraObjects.push(`<< /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [${pf(c)} ${pf(m)} ${pf(y)} ${pf(k)}] /N 1 >>`);
    const csKey = `CS${i}`;
    spotMap.set(s.name, { csKey, overprint: Boolean(s.overprint) });
    colorSpaceEntries.push(`/${csKey} [/Separation ${pdfName(s.name)} /DeviceCMYK ${fnObjId} 0 R]`);
  }

  let overprintGsId = null;
  if (needsOverprint) {
    overprintGsId = nextObjId++;
    extraObjects.push(`<< /Type /ExtGState /OP true /op true /OPM 1 >>`);
  }

  const layerMap = new Map();
  const ocgRefs = [];
  const propertyEntries = [];
  for (let i = 0; i < layers.length; i++) {
    const name = layers[i];
    const ocgId = nextObjId++;
    extraObjects.push(`<< /Type /OCG /Name ${pdfString(name)} >>`);
    const ocKey = `OC${i}`;
    layerMap.set(name, ocKey);
    ocgRefs.push(`${ocgId} 0 R`);
    propertyEntries.push(`/${ocKey} ${ocgId} 0 R`);
  }

  const catalogOc = hasLayers
    ? ` /OCProperties << /OCGs [${ocgRefs.join(" ")}] /D << /Order [${ocgRefs.join(" ")}] /ON [${ocgRefs.join(" ")}] >> >>`
    : "";
  objects.push(`<< /Type /Catalog /Pages 2 0 R${catalogOc} >>`);
  objects.push(`<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>`);
  objects.push(
    `<< /Title ${pdfString(title)} /Author ${pdfString(author)} /Creator ${pdfString(creator)} /Producer ${pdfString(hasLayers ? "@angleos/print vector PDF 1.5" : "@angleos/print vector PDF 1.4")} >>`,
  );

  const resourceParts = [`/ProcSet [/PDF]`];
  if (hasSpots) resourceParts.push(`/ColorSpace << ${colorSpaceEntries.join(" ")} >>`);
  if (overprintGsId !== null) resourceParts.push(`/ExtGState << /GSOP ${overprintGsId} 0 R >>`);
  if (hasLayers) resourceParts.push(`/Properties << ${propertyEntries.join(" ")} >>`);
  const resourcesDict = `<< ${resourceParts.join(" ")} >>`;

  for (let i = 0; i < pages.length; i++) {
    const contentId = 5 + i * 2;
    const page = pages[i];
    const pW = page.mediaW ?? mediaW;
    const pH = page.mediaH ?? mediaH;
    const pBleed = page.bleedBox ?? bleedBox;
    const pTrim = page.trimBox ?? trimBox;
    const pArt = page.artBox ?? artBox;
    const pCrop = page.cropMarks ?? cropMarks;
    const toRect = (box) => `[${pf(box.x)} ${pf(pH - (box.y + box.h))} ${pf(box.x + box.w)} ${pf(pH - box.y)}]`;
    const stream = buildPageStream(page, {
      mediaW: pW,
      mediaH: pH,
      bleedBox: pBleed,
      trimBox: pTrim,
      colorMode,
      cropMarks: pCrop,
      spotMap,
      layerMap,
    });
    const streamLen = enc.encode(stream).length;

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pf(pW)} ${pf(pH)}] /BleedBox ${toRect(pBleed)} /TrimBox ${toRect(pTrim)} /ArtBox ${toRect(pArt)} /Resources ${resourcesDict} /Contents ${contentId} 0 R >>`,
    );
    objects.push(`<< /Length ${streamLen} >>\nstream\n${stream}endstream`);
  }

  objects.push(...extraObjects);

  // Assemble deterministic PDF bytes with exact xref byte offsets.
  const chunks = [];
  let offset = 0;
  const push = (str) => {
    const bytes = enc.encode(str);
    chunks.push(bytes);
    offset += bytes.length;
  };

  // Binary comment line (% followed by 4 bytes >= 0x80) per PDF spec section 3.4.1
  push(`%PDF-${hasLayers ? "1.5" : "1.4"}\n%\xE2\xE3\xCF\xD3\n`);

  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(offset);
    push(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefStart = offset;
  push(`xref\n0 ${objects.length + 1}\n`);
  push("0000000000 65535 f \n");
  for (let i = 1; i <= objects.length; i++) {
    push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }

  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const total = chunks.reduce((sum, b) => sum + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const b of chunks) {
    out.set(b, pos);
    pos += b.length;
  }
  return out;
}
