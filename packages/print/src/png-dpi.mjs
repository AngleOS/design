// Pure-JS PNG pHYs (DPI) metadata injector and reader for @angleos/print.
// Sets physical pixel density (e.g., 300 DPI = 11811 px/m) so print vendors, Photoshop, and preflight tools
// recognize exact print dimensions on both Node (@resvg/resvg-js) and browser (Canvas) PNG exports.

const PNG_SIG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const INCHES_PER_METER = 1 / 0.0254; // 39.37007874015748

// Standard IEEE 802.3 CRC32 table (ISO 3309 / PNG spec §5.5).
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function readU32(bytes, off) {
  return ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
}

function writeU32(bytes, off, val) {
  bytes[off] = (val >>> 24) & 0xff;
  bytes[off + 1] = (val >>> 16) & 0xff;
  bytes[off + 2] = (val >>> 8) & 0xff;
  bytes[off + 3] = val & 0xff;
}

function hasPngSignature(bytes) {
  if (!bytes || bytes.length < 33) return false;
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIG[i]) return false;
  }
  return true;
}

function chunkType(bytes, off) {
  return String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
}

function makePhysChunk(dpi) {
  const ppm = Math.round(dpi * INCHES_PER_METER);
  const chunk = new Uint8Array(4 + 4 + 9 + 4);
  writeU32(chunk, 0, 9);
  chunk[4] = 0x70; // p
  chunk[5] = 0x48; // H
  chunk[6] = 0x59; // Y
  chunk[7] = 0x73; // s
  writeU32(chunk, 8, ppm);
  writeU32(chunk, 12, ppm);
  chunk[16] = 1; // unit specifier: 1 = meter
  writeU32(chunk, 17, crc32(chunk.subarray(4, 17)));
  return chunk;
}

/**
 * Inserts (or replaces) a PNG `pHYs` chunk specifying `dpi` pixels per inch right after `IHDR`.
 * Works on Uint8Array and Node Buffer in both Node and browsers.
 */
export function setPngDpi(pngBytes, dpi = 300) {
  const src = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
  if (!hasPngSignature(src)) {
    throw new Error("setPngDpi: input does not have a valid PNG signature");
  }
  if (!Number.isFinite(dpi) || dpi <= 0) {
    throw new Error(`setPngDpi: dpi must be a positive number, got ${dpi}`);
  }

  const phys = makePhysChunk(dpi);
  const parts = [src.subarray(0, 8)];
  let pos = 8;
  let inserted = false;

  while (pos + 12 <= src.length) {
    const len = readU32(src, pos);
    const total = 12 + len;
    if (pos + total > src.length) break;
    const type = chunkType(src, pos + 4);
    if (type !== "pHYs") {
      parts.push(src.subarray(pos, pos + total));
    }
    if (type === "IHDR" && !inserted) {
      parts.push(phys);
      inserted = true;
    }
    pos += total;
    if (type === "IEND") break;
  }

  const outLen = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(outLen);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/**
 * Reads PNG IHDR pixel dimensions and pHYs DPI metadata (when present).
 */
export function readPngMetadata(pngBytes) {
  const src = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
  if (!hasPngSignature(src)) {
    throw new Error("readPngMetadata: input does not have a valid PNG signature");
  }
  let width = 0;
  let height = 0;
  let pixelsPerMeterX = null;
  let pixelsPerMeterY = null;
  let unit = null;

  let pos = 8;
  while (pos + 12 <= src.length) {
    const len = readU32(src, pos);
    const total = 12 + len;
    if (pos + total > src.length) break;
    const type = chunkType(src, pos + 4);
    if (type === "IHDR" && len >= 8) {
      width = readU32(src, pos + 8);
      height = readU32(src, pos + 12);
    } else if (type === "pHYs" && len === 9) {
      pixelsPerMeterX = readU32(src, pos + 8);
      pixelsPerMeterY = readU32(src, pos + 12);
      unit = src[pos + 16];
    }
    pos += total;
    if (type === "IEND") break;
  }

  const dpiX = unit === 1 && pixelsPerMeterX ? +(pixelsPerMeterX / INCHES_PER_METER).toFixed(1) : null;
  const dpiY = unit === 1 && pixelsPerMeterY ? +(pixelsPerMeterY / INCHES_PER_METER).toFixed(1) : null;
  return { width, height, pixelsPerMeterX, pixelsPerMeterY, unit, dpiX, dpiY };
}
