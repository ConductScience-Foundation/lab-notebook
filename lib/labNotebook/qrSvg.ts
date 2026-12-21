/**
 * Zero-dependency ISO/IEC 18004 QR Code matrix, SVG renderer, and physical-millimeter
 * Cryovial Label Sheet compiler (`12.7 mm` cap dots + `25.4 x 12.7 mm` side tube strips).
 */

interface VersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  ecCodewordsPerBlock: number;
  numBlocks: number;
  dataCodewords: number;
  alignmentCenters: number[];
}

const VERSION_SPECS_M: ReadonlyArray<VersionSpec> = [
  { version: 1, size: 21, totalCodewords: 26, ecCodewordsPerBlock: 10, numBlocks: 1, dataCodewords: 16, alignmentCenters: [] },
  { version: 2, size: 25, totalCodewords: 44, ecCodewordsPerBlock: 16, numBlocks: 1, dataCodewords: 28, alignmentCenters: [6, 18] },
  { version: 3, size: 29, totalCodewords: 70, ecCodewordsPerBlock: 26, numBlocks: 1, dataCodewords: 44, alignmentCenters: [6, 22] },
  { version: 4, size: 33, totalCodewords: 100, ecCodewordsPerBlock: 18, numBlocks: 2, dataCodewords: 64, alignmentCenters: [6, 26] },
  { version: 5, size: 37, totalCodewords: 134, ecCodewordsPerBlock: 24, numBlocks: 2, dataCodewords: 86, alignmentCenters: [6, 30] },
  { version: 6, size: 41, totalCodewords: 172, ecCodewordsPerBlock: 16, numBlocks: 4, dataCodewords: 108, alignmentCenters: [6, 34] },
  { version: 7, size: 45, totalCodewords: 196, ecCodewordsPerBlock: 18, numBlocks: 4, dataCodewords: 124, alignmentCenters: [6, 22, 38] },
  { version: 8, size: 49, totalCodewords: 242, ecCodewordsPerBlock: 22, numBlocks: 4, dataCodewords: 154, alignmentCenters: [6, 24, 42] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function reedSolomonGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function reedSolomonRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = reedSolomonGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j += 1) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

function pickVersion(byteLen: number): VersionSpec {
  const needed = byteLen + 2;
  for (const spec of VERSION_SPECS_M) {
    if (spec.dataCodewords >= needed) return spec;
  }
  throw new Error(`QR payload too long (${byteLen} bytes; max 152 bytes).`);
}

function encodeCodewords(payload: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (let i = 0; i < payload.length; i += 1) pushBits(payload[i], 8);

  const maxBits = spec.dataCodewords * 8;
  const term = Math.min(4, maxBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i += 1) {
    let b = 0;
    for (let k = 0; k < 8; k += 1) b = (b << 1) | bits[i * 8 + k];
    dataBytes[i] = b;
  }
  const pads = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataCodewords; i += 1, p ^= 1) {
    dataBytes[i] = pads[p];
  }

  const baseBlockLen = Math.floor(spec.dataCodewords / spec.numBlocks);
  const longBlocks = spec.dataCodewords % spec.numBlocks;
  const shortBlocks = spec.numBlocks - longBlocks;

  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let cursor = 0;
  for (let b = 0; b < spec.numBlocks; b += 1) {
    const len = baseBlockLen + (b >= shortBlocks ? 1 : 0);
    const slice = dataBytes.subarray(cursor, cursor + len);
    cursor += len;
    dataBlocks.push(slice);
    ecBlocks.push(reedSolomonRemainder(slice, spec.ecCodewordsPerBlock));
  }

  const interleaved: number[] = [];
  const maxBlockLen = baseBlockLen + (longBlocks > 0 ? 1 : 0);
  for (let col = 0; col < maxBlockLen; col += 1) {
    for (let b = 0; b < spec.numBlocks; b += 1) {
      if (col < dataBlocks[b].length) interleaved.push(dataBlocks[b][col]);
    }
  }
  for (let col = 0; col < spec.ecCodewordsPerBlock; col += 1) {
    for (let b = 0; b < spec.numBlocks; b += 1) {
      interleaved.push(ecBlocks[b][col]);
    }
  }
  return new Uint8Array(interleaved);
}

function formatBits(mask: number): number {
  const data = (0b00 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

function versionBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

function penaltyScore(modules: boolean[][], size: number): number {
  let score = 0;
  for (let r = 0; r < size; r += 1) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const m = modules[r][c];
      if (m === modules[r][c + 1] && m === modules[r + 1][c] && m === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  return score;
}

export function generateQrMatrix(text: string): boolean[][] {
  const payload = new TextEncoder().encode(text);
  const spec = pickVersion(payload.length);
  const size = spec.size;
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const base: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      base[r][c] = dark;
      isFunc[r][c] = true;
    }
  };

  const placeFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        setFunc(topR + dr, leftC + dc, dist !== 2 && dist !== 4);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  for (let i = 0; i < size; i += 1) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      if ((i === 0 && j === 0) || (i === 0 && j === centers.length - 1) || (i === centers.length - 1 && j === 0)) {
        continue;
      }
      const cr = centers[i];
      const cc = centers[j];
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          setFunc(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i += 1) {
    if (!isFunc[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
    if (!isFunc[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  if (spec.version >= 7) {
    const vbits = versionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const bit = ((vbits >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(b, a, bit);
      setFunc(a, b, bit);
    }
  }

  const codewords = encodeCodewords(payload, spec);
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!isFunc[r][c] && bitIdx < totalBits) {
          const dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
          base[r][c] = dark;
          bitIdx += 1;
        }
      }
    }
  }

  const maskFns: ReadonlyArray<(r: number, c: number) => boolean> = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  let bestScore = Number.POSITIVE_INFINITY;
  let bestGrid: boolean[][] = base;

  for (let mask = 0; mask < 8; mask += 1) {
    const grid = base.map((row, r) =>
      row.map((cell, c) => (isFunc[r][c] ? cell : cell !== maskFns[mask](r, c)))
    );
    const fbits = formatBits(mask);
    const getBit = (i: number) => ((fbits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i += 1) grid[8][i] = getBit(i);
    grid[8][7] = getBit(6);
    grid[8][8] = getBit(7);
    grid[7][8] = getBit(8);
    for (let i = 9; i < 15; i += 1) grid[14 - i][8] = getBit(i);

    for (let i = 0; i < 8; i += 1) grid[8][size - 1 - i] = getBit(i);
    for (let i = 8; i < 15; i += 1) grid[size - 15 + i][8] = getBit(i);
    grid[size - 8][8] = true;

    const score = penaltyScore(grid, size);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = grid;
    }
  }
  return bestGrid;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderQrPathD(text: string, quietModules = 1): { pathD: string; totalModules: number } {
  const matrix = generateQrMatrix(text);
  const n = matrix.length;
  const total = n + quietModules * 2;
  const paths: string[] = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c]) {
        paths.push(`M${c + quietModules},${r + quietModules}h1v1h-1z`);
      }
    }
  }
  return { pathD: paths.join(''), totalModules: total };
}

export function renderNotebookQrSvg(
  url: string,
  options?: {
    sizePx?: number;
    quietModules?: number;
    darkColor?: string;
    lightColor?: string;
    title?: string;
  }
): string {
  const quiet = options?.quietModules ?? 2;
  const { pathD, totalModules } = renderQrPathD(url, quiet);
  const sizePx = options?.sizePx ?? 144;
  const dark = options?.darkColor ?? '#111827';
  const light = options?.lightColor ?? '#FFFFFF';
  const title = escapeXml(options?.title ?? `Inventory QR link: ${url}`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${totalModules}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="${title}"><rect width="${totalModules}" height="${totalModules}" fill="${light}"/><path d="${pathD}" fill="${dark}"/></svg>`;
}

export interface CryovialLabelInput {
  code: string;
  name: string;
  locationText?: string;
  lotOrDate?: string;
  targetUrl: string;
}

/**
 * Generates a physical-millimeter printable SVG cryovial label sheet pairing
 * 12.7 mm (0.5 in) circular cap QR dots with 25.4 x 12.7 mm (1.0 x 0.5 in) side wrap strips.
 */
export function renderCryovialLabelSheetSvg(items: ReadonlyArray<CryovialLabelInput>): string {
  const rows = items.slice(0, 24);
  const rowPitchMm = 16;
  const sheetWidthMm = 92;
  const sheetHeightMm = Math.max(24, rows.length * rowPitchMm + 8);

  const groups: string[] = [];
  rows.forEach((item, idx) => {
    const y = 4 + idx * rowPitchMm;
    const { pathD, totalModules } = renderQrPathD(item.targetUrl, 1);

    // 1) 12.7 mm circular cryovial cap dot (left)
    const capCx = 11;
    const capCy = y + 6.35;
    const capQrSize = 7.6;
    const capScale = (capQrSize / totalModules).toFixed(4);
    const capQrX = (capCx - capQrSize / 2).toFixed(3);
    const capQrY = (capCy - capQrSize / 2 - 0.8).toFixed(3);

    // 2) 25.4 x 12.7 mm side tube strip (right, expanded to 64 mm preview width with cut line at 25.4 mm / 54 mm)
    const stripX = 22;
    const stripW = 64;
    const stripH = 12.7;
    const sideQrSize = 10.2;
    const sideScale = (sideQrSize / totalModules).toFixed(4);
    const sideQrX = (stripX + 1.4).toFixed(3);
    const sideQrY = (y + 1.25).toFixed(3);

    const shortName = item.name.length > 26 ? `${item.name.slice(0, 25)}...` : item.name;
    const loc = item.locationText || 'Unassigned slot';
    const meta = item.lotOrDate || new Date().toISOString().slice(0, 10);

    groups.push(
      `<g transform="translate(0,0)">` +
        `<circle cx="${capCx}" cy="${capCy}" r="6.35" fill="#FFFFFF" stroke="#9CA3AF" stroke-width="0.25" stroke-dasharray="0.8 0.6"/>` +
        `<g transform="translate(${capQrX},${capQrY}) scale(${capScale})" shape-rendering="crispEdges"><path d="${pathD}" fill="#111827"/></g>` +
        `<text x="${capCx}" y="${(capCy + 5.1).toFixed(2)}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="1.65" font-weight="700" fill="#111827">${escapeXml(item.code)}</text>` +
        `<rect x="${stripX}" y="${y}" width="${stripW}" height="${stripH}" rx="1.4" fill="#FFFFFF" stroke="#9CA3AF" stroke-width="0.25" stroke-dasharray="1.0 0.7"/>` +
        `<g transform="translate(${sideQrX},${sideQrY}) scale(${sideScale})" shape-rendering="crispEdges"><path d="${pathD}" fill="#111827"/></g>` +
        `<text x="${stripX + 13.2}" y="${(y + 4.1).toFixed(2)}" font-family="Inter, system-ui, sans-serif" font-size="2.7" font-weight="700" fill="#111827">${escapeXml(item.code)}</text>` +
        `<text x="${stripX + 13.2}" y="${(y + 7.4).toFixed(2)}" font-family="Inter, system-ui, sans-serif" font-size="2.2" fill="#374151">${escapeXml(shortName)}</text>` +
        `<text x="${stripX + 13.2}" y="${(y + 10.6).toFixed(2)}" font-family="Inter, system-ui, sans-serif" font-size="1.95" fill="#6B7280">${escapeXml(loc)} · ${escapeXml(meta)}</text>` +
      `</g>`
    );
  });

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sheetWidthMm}mm" height="${sheetHeightMm}mm" viewBox="0 0 ${sheetWidthMm} ${sheetHeightMm}" role="img" aria-label="Cryovial QR label sheet">` +
    `<rect width="${sheetWidthMm}" height="${sheetHeightMm}" fill="#F9FAFB"/>` +
    groups.join('') +
    `</svg>`
  );
}
