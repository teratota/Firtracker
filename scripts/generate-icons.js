/* eslint-disable */
/**
 * Génère assets/icon.png et assets/adaptive-icon.png (1024x1024) sans dépendance externe.
 * Exécuté automatiquement après `npm install` (script postinstall).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 1024;
const BG = [15, 23, 42, 255]; // #0f172a
const ACCENT = [56, 189, 248, 255]; // #38bdf8
const GREEN = [34, 197, 94, 255]; // #22c55e

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(pixels, w, h) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    pixels.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function fillRoundedRect(px, x0, y0, x1, y1, r, color) {
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(SIZE - 1, Math.ceil(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(SIZE - 1, Math.ceil(y1));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const cx = Math.min(Math.max(x + 0.5, x0 + r), x1 - r);
      const cy = Math.min(Math.max(y + 0.5, y0 + r), y1 - r);
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const coverage = Math.max(0, Math.min(1, r - dist + 0.5));
      if (coverage <= 0) continue;
      const i = (y * SIZE + x) * 4;
      const a = (color[3] / 255) * coverage;
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(color[c] * a + px[i + c] * (1 - a));
      px[i + 3] = Math.max(px[i + 3], Math.round(255 * a));
    }
  }
}

function drawIcon(withBackground, scale) {
  const px = Buffer.alloc(SIZE * SIZE * 4);
  if (withBackground) {
    for (let i = 0; i < SIZE * SIZE; i++) BG.forEach((v, c) => (px[i * 4 + c] = v));
  }
  const c = SIZE / 2;
  const s = SIZE * 0.3 * scale;
  const barH = s * 0.18;
  fillRoundedRect(px, c - s, c - barH / 2, c + s, c + barH / 2, barH / 2, ACCENT);
  for (const sign of [-1, 1]) {
    const x = c + sign * s * 0.78;
    const w = s * 0.22;
    const h = s * 0.95;
    fillRoundedRect(px, x - w / 2, c - h / 2, x + w / 2, c + h / 2, w / 3, ACCENT);
    const x2 = c + sign * s * 1.05;
    const w2 = s * 0.16;
    const h2 = s * 0.6;
    fillRoundedRect(px, x2 - w2 / 2, c - h2 / 2, x2 + w2 / 2, c + h2 / 2, w2 / 3, GREEN);
  }
  return encodePNG(px, SIZE, SIZE);
}

const assetsDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

const targets = [
  { file: 'icon.png', bg: true, scale: 1 },
  { file: 'adaptive-icon.png', bg: false, scale: 0.8 },
];

for (const t of targets) {
  const out = path.join(assetsDir, t.file);
  if (fs.existsSync(out) && !process.argv.includes('--force')) continue;
  fs.writeFileSync(out, drawIcon(t.bg, t.scale));
  console.log(`[FitTracker] Icône générée : assets/${t.file}`);
}
