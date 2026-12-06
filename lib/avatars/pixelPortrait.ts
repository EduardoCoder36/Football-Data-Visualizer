import { inflateSync } from 'zlib';

export interface KitPalette {
  primary: string;
  secondary: string;
  trim: string;
}

interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function normalizeHexColor(input: string | null | undefined, fallback: string): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toUpperCase()}`;
  }
  return fallback;
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return {
    r: (n >> 16) & 0xff,
    g: (n >> 8) & 0xff,
    b: n & 0xff,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number) => clampByte(c).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Pure TypeScript PNG decoder supporting 8-bit/16-bit non-interlaced PNGs
 * across color types 0 (Grayscale), 2 (RGB), 3 (Indexed + tRNS), 4 (Gray+Alpha), and 6 (RGBA).
 */
export function decodePng(buffer: Uint8Array): DecodedPng {
  if (buffer.length < 24) {
    throw new Error('Invalid PNG buffer: too short');
  }
  for (let i = 0; i < 8; i++) {
    if (buffer[i] !== PNG_SIGNATURE[i]) {
      throw new Error('Invalid PNG signature');
    }
  }

  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let offset = 8;

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  let transparency: Uint8Array | null = null;
  const idatChunks: Uint8Array[] = [];

  while (offset + 8 <= buffer.length) {
    const length = view.getUint32(offset, false);
    offset += 4;
    const type = String.fromCharCode(
      buffer[offset],
      buffer[offset + 1],
      buffer[offset + 2],
      buffer[offset + 3]
    );
    offset += 4;

    if (offset + length + 4 > buffer.length) {
      throw new Error(`Truncated PNG chunk: ${type}`);
    }

    const data = buffer.subarray(offset, offset + length);
    offset += length + 4; // skip CRC

    if (type === 'IHDR') {
      const ihdr = new DataView(data.buffer, data.byteOffset, data.byteLength);
      width = ihdr.getUint32(0, false);
      height = ihdr.getUint32(4, false);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
      if (interlace !== 0) {
        throw new Error('Interlaced PNGs are not supported');
      }
      if (bitDepth !== 8 && bitDepth !== 16) {
        throw new Error(`Unsupported PNG bit depth: ${bitDepth}`);
      }
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      transparency = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (width <= 0 || height <= 0 || idatChunks.length === 0) {
    throw new Error('Malformed PNG: missing IHDR or IDAT');
  }

  const totalLen = idatChunks.reduce((sum, c) => sum + c.length, 0);
  const compressed = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of idatChunks) {
    compressed.set(chunk, pos);
    pos += chunk.length;
  }

  const raw = inflateSync(compressed);
  const channels =
    colorType === 0
      ? 1
      : colorType === 2
        ? 3
        : colorType === 3
          ? 1
          : colorType === 4
            ? 2
            : colorType === 6
              ? 4
              : 0;

  if (channels === 0) {
    throw new Error(`Unsupported PNG color type: ${colorType}`);
  }

  const bytesPerSample = bitDepth === 16 ? 2 : 1;
  const bpp = channels * bytesPerSample;
  const stride = width * bpp;
  const expectedLen = height * (stride + 1);
  if (raw.length < expectedLen) {
    throw new Error('PNG decompressed data is shorter than expected');
  }

  const unfiltered = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    const prevOut = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const val = raw[rowIn + x];
      const left = x >= bpp ? unfiltered[rowOut + x - bpp] : 0;
      const up = y > 0 ? unfiltered[prevOut + x] : 0;
      const upLeft = y > 0 && x >= bpp ? unfiltered[prevOut + x - bpp] : 0;

      let recon = val;
      if (filter === 1) {
        recon = (val + left) & 0xff;
      } else if (filter === 2) {
        recon = (val + up) & 0xff;
      } else if (filter === 3) {
        recon = (val + ((left + up) >> 1)) & 0xff;
      } else if (filter === 4) {
        recon = (val + paethPredictor(left, up, upLeft)) & 0xff;
      }
      unfiltered[rowOut + x] = recon;
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * bpp;
      const dstIdx = (y * width + x) * 4;

      if (colorType === 6) {
        rgba[dstIdx] = unfiltered[srcIdx];
        rgba[dstIdx + 1] = unfiltered[srcIdx + bytesPerSample];
        rgba[dstIdx + 2] = unfiltered[srcIdx + 2 * bytesPerSample];
        rgba[dstIdx + 3] = unfiltered[srcIdx + 3 * bytesPerSample];
      } else if (colorType === 2) {
        rgba[dstIdx] = unfiltered[srcIdx];
        rgba[dstIdx + 1] = unfiltered[srcIdx + bytesPerSample];
        rgba[dstIdx + 2] = unfiltered[srcIdx + 2 * bytesPerSample];
        rgba[dstIdx + 3] = 255;
      } else if (colorType === 0) {
        const g = unfiltered[srcIdx];
        rgba[dstIdx] = g;
        rgba[dstIdx + 1] = g;
        rgba[dstIdx + 2] = g;
        rgba[dstIdx + 3] = 255;
      } else if (colorType === 4) {
        const g = unfiltered[srcIdx];
        rgba[dstIdx] = g;
        rgba[dstIdx + 1] = g;
        rgba[dstIdx + 2] = g;
        rgba[dstIdx + 3] = unfiltered[srcIdx + bytesPerSample];
      } else if (colorType === 3) {
        const palIdx = unfiltered[srcIdx];
        if (!palette || palIdx * 3 + 2 >= palette.length) {
          rgba[dstIdx] = 0;
          rgba[dstIdx + 1] = 0;
          rgba[dstIdx + 2] = 0;
          rgba[dstIdx + 3] = 0;
        } else {
          rgba[dstIdx] = palette[palIdx * 3];
          rgba[dstIdx + 1] = palette[palIdx * 3 + 1];
          rgba[dstIdx + 2] = palette[palIdx * 3 + 2];
          rgba[dstIdx + 3] =
            transparency && palIdx < transparency.length ? transparency[palIdx] : 255;
        }
      }
    }
  }

  return { width, height, rgba };
}

function isLikelySkinTone(r: number, g: number, b: number): boolean {
  const maxChannel = Math.max(r, g, b);
  const minChannel = Math.min(r, g, b);
  return (
    r > 88 &&
    g > 40 &&
    b > 20 &&
    r > g &&
    r > b &&
    maxChannel - minChannel > 14 &&
    Math.abs(r - g) > 10
  );
}

function quantizeChannel(val: number, step = 16): number {
  const contrasted = (val - 128) * 1.08 + 128;
  return clampByte(Math.round(contrasted / step) * step);
}

function shadeRgb(base: Rgb, shadeFactor: number): Rgb {
  return {
    r: clampByte(base.r * shadeFactor),
    g: clampByte(base.g * shadeFactor),
    b: clampByte(base.b * shadeFactor),
  };
}

/**
 * Converts a decoded Premier League headshot PNG into a crisp 32x32 pixel-art SVG
 * featuring the player's head-and-shoulders likeness in their current club's kit colors.
 */
export function renderPixelPortraitSvg(pngBuffer: Uint8Array, kit: KitPalette): string {
  const { width, height, rgba } = decodePng(pngBuffer);
  const gridSize = 32;

  // Crop the upper square head-and-shoulders region (e.g., top 110x110 of 110x140 photo)
  const cropSize = Math.min(width, height);
  const cropX0 = Math.max(0, Math.floor((width - cropSize) / 2));
  const cropY0 = 0;

  const primaryRgb = hexToRgb(normalizeHexColor(kit.primary, '#10B981'));
  const secondaryRgb = hexToRgb(normalizeHexColor(kit.secondary, '#0F172A'));
  const trimRgb = hexToRgb(normalizeHexColor(kit.trim, '#34D399'));

  const gridColors: (string | null)[][] = Array.from({ length: gridSize }, () =>
    Array<string | null>(gridSize).fill(null)
  );

  for (let gy = 0; gy < gridSize; gy++) {
    const sy0 = cropY0 + Math.floor((gy / gridSize) * cropSize);
    const sy1 = Math.max(sy0 + 1, cropY0 + Math.floor(((gy + 1) / gridSize) * cropSize));

    for (let gx = 0; gx < gridSize; gx++) {
      const sx0 = cropX0 + Math.floor((gx / gridSize) * cropSize);
      const sx1 = Math.max(sx0 + 1, cropX0 + Math.floor(((gx + 1) / gridSize) * cropSize));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let totalSamples = 0;

      for (let sy = sy0; sy < sy1 && sy < height; sy++) {
        for (let sx = sx0; sx < sx1 && sx < width; sx++) {
          const idx = (sy * width + sx) * 4;
          const a = rgba[idx + 3];
          totalSamples++;
          if (a > 0) {
            sumR += rgba[idx] * a;
            sumG += rgba[idx + 1] * a;
            sumB += rgba[idx + 2] * a;
            sumA += a;
          }
        }
      }

      if (totalSamples === 0 || sumA === 0) continue;

      const avgAlpha = sumA / totalSamples;
      if (avgAlpha < 96) continue;

      let r = sumR / sumA;
      let g = sumG / sumA;
      let b = sumB / sumA;

      // Recolor lower torso / shoulder kit region with current club kit colors
      // while preserving exposed neck/chin skin pixels.
      const isTorsoZone = gy >= 24;
      const isShoulderZone = gy >= 21 && (gx <= 10 || gx >= 21);
      const isCollarEdge = gy >= 23 && gy <= 25 && gx >= 11 && gx <= 20;

      if ((isTorsoZone || isShoulderZone) && !isLikelySkinTone(r, g, b)) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const shade = Math.min(1.22, Math.max(0.55, 0.52 + lum * 0.72));

        // Subtle collar/shoulder stripe accents using secondary & trim club colors
        const useCollarAccent = isCollarEdge || (gy === 23 && (gx === 11 || gx === 20));
        const useTrimStripe = gy >= 26 && (gx === 8 || gx === 23);

        const targetBase = useTrimStripe
          ? trimRgb
          : useCollarAccent
            ? secondaryRgb
            : primaryRgb;

        const shaded = shadeRgb(targetBase, shade);
        r = shaded.r;
        g = shaded.g;
        b = shaded.b;
      }

      const qr = quantizeChannel(r, 16);
      const qg = quantizeChannel(g, 16);
      const qb = quantizeChannel(b, 16);
      gridColors[gy][gx] = rgbToHex(qr, qg, qb);
    }
  }

  // Run-length encode horizontal pixel runs into crisp SVG rects
  const rects: string[] = [];
  for (let y = 0; y < gridSize; y++) {
    let x = 0;
    while (x < gridSize) {
      const color = gridColors[y][x];
      if (!color) {
        x++;
        continue;
      }
      let runWidth = 1;
      while (x + runWidth < gridSize && gridColors[y][x + runWidth] === color) {
        runWidth++;
      }
      rects.push(`<rect x="${x}" y="${y}" width="${runWidth}" height="1" fill="${color}"/>`);
      x += runWidth;
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${gridSize} ${gridSize}" width="${gridSize}" height="${gridSize}" shape-rendering="crispEdges">`,
    ...rects,
    '</svg>',
  ].join('');
}
