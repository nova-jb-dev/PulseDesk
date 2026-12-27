import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = process.cwd();
const ASSETS_DIR = path.resolve(ROOT_DIR, 'assets');
const SRC_ASSETS_DIR = path.resolve(ROOT_DIR, 'src', 'assets');
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');
const SOURCE_ICON_PATH = path.join(ASSETS_DIR, 'logo-source.png');
const SOURCE_ICO_PATH = path.join(ASSETS_DIR, 'logo-source.ico');

fs.mkdirSync(ASSETS_DIR, { recursive: true });
fs.mkdirSync(SRC_ASSETS_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgba(buffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(signature)) {
    throw new Error('Invalid PNG signature in assets/logo-source.png');
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  let offset = 8;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) {
      throw new Error(`Truncated PNG chunk "${type}"`);
    }
    const data = buffer.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(
      `Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}); expected 8-bit non-interlaced RGBA.`
    );
  }

  const bpp = 4;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const rgba = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filterType = raw[rowStart];
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const xVal = raw[rowStart + 1 + x];
      const a = x >= bpp ? rgba[dstRow + x - bpp] : 0;
      const b = y > 0 ? rgba[prevRow + x] : 0;
      const c = y > 0 && x >= bpp ? rgba[prevRow + x - bpp] : 0;

      let val;
      switch (filterType) {
        case 0:
          val = xVal;
          break;
        case 1:
          val = (xVal + a) & 0xff;
          break;
        case 2:
          val = (xVal + b) & 0xff;
          break;
        case 3:
          val = (xVal + ((a + b) >> 1)) & 0xff;
          break;
        case 4:
          val = (xVal + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          throw new Error(`Unsupported PNG scanline filter type: ${filterType}`);
      }
      rgba[dstRow + x] = val;
    }
  }

  return { width, height, rgba };
}

function resizeRgba(srcRgba, srcW, srcH, dstSize) {
  if (srcW === dstSize && srcH === dstSize) {
    return Buffer.from(srcRgba);
  }

  const out = Buffer.alloc(dstSize * dstSize * 4);
  for (let dy = 0; dy < dstSize; dy++) {
    const sy0 = (dy * srcH) / dstSize;
    const sy1 = ((dy + 1) * srcH) / dstSize;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(srcH - 1, Math.floor(sy1 - 1e-9));

    for (let dx = 0; dx < dstSize; dx++) {
      const sx0 = (dx * srcW) / dstSize;
      const sx1 = ((dx + 1) * srcW) / dstSize;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(srcW - 1, Math.floor(sx1 - 1e-9));

      let sumW = 0;
      let sumA = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;

      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          const w = wx * wy;
          const idx = (sy * srcW + sx) * 4;
          const a = srcRgba[idx + 3] / 255;

          sumW += w;
          sumA += a * w;
          sumR += srcRgba[idx] * a * w;
          sumG += srcRgba[idx + 1] * a * w;
          sumB += srcRgba[idx + 2] * a * w;
        }
      }

      const outIdx = (dy * dstSize + dx) * 4;
      const outA = sumW > 0 ? sumA / sumW : 0;
      if (outA > 1e-6 && sumA > 0) {
        out[outIdx] = Math.min(255, Math.round(sumR / sumA));
        out[outIdx + 1] = Math.min(255, Math.round(sumG / sumA));
        out[outIdx + 2] = Math.min(255, Math.round(sumB / sumA));
        out[outIdx + 3] = Math.min(255, Math.round(outA * 255));
      }
    }
  }

  return out;
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(rgba, size, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= size || y >= size || a <= 0) return;
  const idx = (y * size + x) * 4;
  const srcA = a / 255;
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;

  rgba[idx] = Math.round((r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA);
  rgba[idx + 1] = Math.round((g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
  rgba[idx + 2] = Math.round((b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function overlayAlertBadge(baseRgba, size) {
  const rgba = Buffer.from(baseRgba);
  // In the new PulseDesk mark (viewBox 0..96 with translate(-1.88,-4.603) scale(1.0681)),
  // the top-right pulse circle sits at cx=79.295/96 (~0.826), cy=16.759/96 (~0.175), r=14.419/96 (~0.150).
  // Recolor that pulse circle to warm amber (#F5B22B) for overdue tray/taskbar alerts.
  const bx = size * 0.826;
  const by = size * 0.175;
  const br = size * 0.162;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - bx, y + 0.5 - by);
      const cov = br + 0.65 - d;
      if (cov > 0) {
        const idx = (y * size + x) * 4;
        const a = Math.min(1, cov) * 255;
        // Replace existing teal dot pixels cleanly with amber (#F5B22B)
        rgba[idx] = 245;
        rgba[idx + 1] = 178;
        rgba[idx + 2] = 43;
        rgba[idx + 3] = Math.max(rgba[idx + 3], Math.round(a));
      }
    }
  }

  return rgba;
}

function buildIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([
    header,
    ...dirEntries,
    ...pngEntries.map((e) => e.png),
  ]);
}

if (!fs.existsSync(SOURCE_ICON_PATH)) {
  throw new Error(`Missing source icon at ${SOURCE_ICON_PATH}`);
}

const sourceBuffer = fs.readFileSync(SOURCE_ICON_PATH);
const { width: srcW, height: srcH, rgba: srcRgba } = decodePngRgba(sourceBuffer);

const icon256Rgba = resizeRgba(srcRgba, srcW, srcH, 256);
const iconAlert256Rgba = overlayAlertBadge(icon256Rgba, 256);
const icon64Rgba = resizeRgba(srcRgba, srcW, srcH, 64);
const tray32Rgba = resizeRgba(srcRgba, srcW, srcH, 32);
const trayAlert32Rgba = overlayAlertBadge(tray32Rgba, 32);

const iconPng256 = encodePng(256, 256, icon256Rgba);
const iconAlertPng256 = encodePng(256, 256, iconAlert256Rgba);
const iconPng64 = encodePng(64, 64, icon64Rgba);
const trayNormal32 = encodePng(32, 32, tray32Rgba);
const trayAlert32 = encodePng(32, 32, trayAlert32Rgba);

const icoBuffer = fs.existsSync(SOURCE_ICO_PATH)
  ? fs.readFileSync(SOURCE_ICO_PATH)
  : buildIco(
      [16, 24, 32, 48, 64, 128, 256].map((size) => ({
        size,
        png: encodePng(size, size, resizeRgba(srcRgba, srcW, srcH, size)),
      }))
    );

fs.writeFileSync(path.join(ASSETS_DIR, 'icon.png'), iconPng256);
fs.writeFileSync(path.join(ASSETS_DIR, 'icon-alert.png'), iconAlertPng256);
fs.writeFileSync(path.join(ASSETS_DIR, 'tray-normal.png'), trayNormal32);
fs.writeFileSync(path.join(ASSETS_DIR, 'tray-alert.png'), trayAlert32);
fs.writeFileSync(path.join(ASSETS_DIR, 'icon.ico'), icoBuffer);
fs.writeFileSync(path.join(SRC_ASSETS_DIR, 'icon.png'), iconPng256);
fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.png'), iconPng64);

console.log(
  'Generated PulseDesk icons from assets/logo-source.png: assets/icon.png, assets/icon-alert.png, assets/icon.ico, assets/tray-normal.png, assets/tray-alert.png, src/assets/icon.png, public/icon.png'
);
