/**
 * ConductScience Notebook Binary Blob & Instrument Preview Engine (`blobPreviewEngine.ts`).
 *
 * Pure TypeScript, zero-dependency decoders for scientific binary/tabular attachments:
 * - Content-addressed SHA-256 file classification (`detectAttachmentPreviewKind`)
 * - 8-bit & 16-bit Grayscale/RGB TIFF decoder (`decodeTiffToRgba`) with non-destructive
 *   1%..99.5% percentile contrast stretch so raw 16-bit microscopy/gel `.tiff` files display
 *   clearly in browser `<canvas>` without altering the raw file's SHA-256
 * - 96-well (`8x12`, `A1..H12`) and 384-well (`16x24`, `A1..P24`) Plate Reader CSV/TSV parser
 *   and perceptual SVG heatmap renderer (`parsePlateCsv`, `renderPlateHeatmapSvg`)
 */

import type { AttachmentPreviewKind } from '@/lib/labNotebook/elnDomain';

export function detectAttachmentPreviewKind(fileName: string, mediaType = ''): AttachmentPreviewKind {
  const lower = fileName.trim().toLowerCase();
  const mime = mediaType.trim().toLowerCase();

  if (lower.endsWith('.tif') || lower.endsWith('.tiff') || mime === 'image/tiff') return 'tiff';
  if (lower.endsWith('.ab1')) return 'ab1';
  if (
    lower.endsWith('.gb') ||
    lower.endsWith('.gbk') ||
    lower.endsWith('.fasta') ||
    lower.endsWith('.fa') ||
    lower.endsWith('.dna')
  ) {
    return 'sequence';
  }
  if (lower.endsWith('.mol') || lower.endsWith('.sdf') || lower.endsWith('.rxn') || lower.endsWith('.smi')) {
    return 'chemical';
  }
  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.svg') ||
    mime.startsWith('image/')
  ) {
    return 'image';
  }
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || mime === 'text/csv') {
    return /plate|elisa|96|384|od450|absorbance/i.test(lower) ? 'plate' : 'csv';
  }
  return 'binary';
}

export interface DecodedTiffRgba {
  width: number;
  height: number;
  bitsPerSample: number;
  minRaw: number;
  maxRaw: number;
  rgba: Uint8ClampedArray;
}

/**
 * Decodes uncompressed or PackBits 8-bit and 16-bit Grayscale/RGB TIFF images into
 * display-ready RGBA pixels with automatic percentile contrast windowing.
 */
export function decodeTiffToRgba(
  bytes: Uint8Array,
  contrastLowPct = 0.01,
  contrastHighPct = 0.995
): DecodedTiffRgba {
  if (bytes.byteLength < 8) {
    throw new Error('TIFF buffer is shorter than 8-byte header.');
  }
  const littleEndian = bytes[0] === 0x49 && bytes[1] === 0x49;
  const bigEndian = bytes[0] === 0x4d && bytes[1] === 0x4d;
  if (!littleEndian && !bigEndian) {
    throw new Error('Invalid TIFF byte-order mark (expected II or MM).');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint16(2, littleEndian);
  if (magic !== 42) {
    throw new Error(`Unsupported TIFF version (${magic}; expected 42).`);
  }

  const ifdOffset = view.getUint32(4, littleEndian);
  if (ifdOffset + 2 > bytes.byteLength) {
    throw new Error('Truncated TIFF IFD directory.');
  }

  const numEntries = view.getUint16(ifdOffset, littleEndian);
  let width = 0;
  let height = 0;
  let bitsPerSample = 8;
  let compression = 1;
  let photometric = 1; // 0 = WhiteIsZero, 1 = BlackIsZero, 2 = RGB
  let samplesPerPixel = 1;
  let stripOffsets: number[] = [];
  let stripByteCounts: number[] = [];

  const readTagInts = (type: number, count: number, valOffsetPos: number): number[] => {
    const elemSize = type === 3 ? 2 : type === 4 ? 4 : 1;
    const totalBytes = elemSize * count;
    const dataPos = totalBytes <= 4 ? valOffsetPos : view.getUint32(valOffsetPos, littleEndian);
    if (dataPos + totalBytes > bytes.byteLength) return [];
    const vals: number[] = [];
    for (let i = 0; i < count; i += 1) {
      if (type === 3) vals.push(view.getUint16(dataPos + i * 2, littleEndian));
      else if (type === 4) vals.push(view.getUint32(dataPos + i * 4, littleEndian));
      else vals.push(bytes[dataPos + i]);
    }
    return vals;
  };

  for (let i = 0; i < numEntries; i += 1) {
    const pos = ifdOffset + 2 + i * 12;
    if (pos + 12 > bytes.byteLength) break;
    const tag = view.getUint16(pos, littleEndian);
    const type = view.getUint16(pos + 2, littleEndian);
    const count = view.getUint32(pos + 4, littleEndian);
    const vals = readTagInts(type, count, pos + 8);
    if (vals.length === 0) continue;

    switch (tag) {
      case 256:
        width = vals[0];
        break;
      case 257:
        height = vals[0];
        break;
      case 258:
        bitsPerSample = vals[0];
        break;
      case 259:
        compression = vals[0];
        break;
      case 262:
        photometric = vals[0];
        break;
      case 273:
        stripOffsets = vals;
        break;
      case 277:
        samplesPerPixel = vals[0];
        break;
      case 279:
        stripByteCounts = vals;
        break;
      default:
        break;
    }
  }

  if (width <= 0 || height <= 0 || stripOffsets.length === 0) {
    throw new Error('Incomplete TIFF image dimensions or strip offsets.');
  }
  if (compression !== 1 && compression !== 32773) {
    throw new Error(`Unsupported TIFF compression (${compression}); upload uncompressed or PackBits TIFF.`);
  }

  // Reassemble strip bytes
  const stripChunks: Uint8Array[] = [];
  for (let s = 0; s < stripOffsets.length; s += 1) {
    const off = stripOffsets[s];
    const len = stripByteCounts[s] ?? bytes.byteLength - off;
    const slice = bytes.subarray(off, Math.min(bytes.byteLength, off + len));
    if (compression === 32773) {
      // PackBits RLE decode
      const out: number[] = [];
      let p = 0;
      while (p < slice.length) {
        const hdr = (slice[p] << 24) >> 24; // signed int8
        p += 1;
        if (hdr >= 0 && hdr <= 127) {
          for (let k = 0; k < hdr + 1 && p < slice.length; k += 1, p += 1) out.push(slice[p]);
        } else if (hdr >= -127 && hdr <= -1) {
          const val = slice[p] ?? 0;
          p += 1;
          for (let k = 0; k < -hdr + 1; k += 1) out.push(val);
        }
      }
      stripChunks.push(new Uint8Array(out));
    } else {
      stripChunks.push(slice);
    }
  }

  const totalRawLen = stripChunks.reduce((acc, c) => acc + c.length, 0);
  const raw = new Uint8Array(totalRawLen);
  let writePos = 0;
  for (const c of stripChunks) {
    raw.set(c, writePos);
    writePos += c.length;
  }

  const pixelCount = width * height;
  const rgba = new Uint8ClampedArray(pixelCount * 4);
  const rawView = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);

  if (samplesPerPixel >= 3 && photometric === 2) {
    const bytesPerChan = bitsPerSample === 16 ? 2 : 1;
    const maxScale = bitsPerSample === 16 ? 65535 : 255;
    for (let px = 0; px < pixelCount; px += 1) {
      const base = px * samplesPerPixel * bytesPerChan;
      if (base + 3 * bytesPerChan > raw.byteLength) break;
      const r = bitsPerSample === 16 ? rawView.getUint16(base, littleEndian) : raw[base];
      const g = bitsPerSample === 16 ? rawView.getUint16(base + bytesPerChan, littleEndian) : raw[base + 1];
      const b = bitsPerSample === 16 ? rawView.getUint16(base + 2 * bytesPerChan, littleEndian) : raw[base + 2];
      rgba[px * 4] = Math.round((r / maxScale) * 255);
      rgba[px * 4 + 1] = Math.round((g / maxScale) * 255);
      rgba[px * 4 + 2] = Math.round((b / maxScale) * 255);
      rgba[px * 4 + 3] = 255;
    }
    return { width, height, bitsPerSample, minRaw: 0, maxRaw: maxScale, rgba };
  }

  // Grayscale (8-bit or 16-bit) with non-destructive percentile windowing
  const samples = new Float32Array(pixelCount);
  const step = bitsPerSample === 16 ? 2 : 1;
  for (let px = 0; px < pixelCount; px += 1) {
    const pos = px * step;
    if (pos + step > raw.byteLength) break;
    samples[px] = bitsPerSample === 16 ? rawView.getUint16(pos, littleEndian) : raw[pos];
  }

  const sorted = Float32Array.from(samples).sort();
  const minRaw = sorted[0] ?? 0;
  const maxRaw = sorted[sorted.length - 1] ?? 255;
  const lowVal = sorted[Math.floor(sorted.length * contrastLowPct)] ?? minRaw;
  const highVal = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * contrastHighPct))] ?? maxRaw;
  const denom = Math.max(1, highVal - lowVal);

  for (let px = 0; px < pixelCount; px += 1) {
    let norm = (samples[px] - lowVal) / denom;
    if (photometric === 0) norm = 1 - norm;
    const gray = Math.max(0, Math.min(255, Math.round(norm * 255)));
    rgba[px * 4] = gray;
    rgba[px * 4 + 1] = gray;
    rgba[px * 4 + 2] = gray;
    rgba[px * 4 + 3] = 255;
  }

  return { width, height, bitsPerSample, minRaw, maxRaw, rgba };
}

export interface PlateMapData {
  rows: number;
  cols: number;
  values: Array<Array<number | null>>;
  minVal: number;
  maxVal: number;
}

/**
 * Parses a 96-well (`8x12`) or 384-well (`16x24`) CSV/TSV plate matrix or `Well,Value` list.
 */
export function parsePlateCsv(csvText: string): PlateMapData {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const sep = lines[0]?.includes('\t') ? '\t' : ',';
  const rawGrid = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, '')));

  // Case 1: Pairwise `Well,Value` (e.g. A1, 0.412)
  const wellPairMatches = rawGrid.filter((r) => /^[A-P]\d{1,2}$/i.test(r[0] || '') && !Number.isNaN(parseFloat(r[1] || '')));
  if (wellPairMatches.length >= 4) {
    let maxRow = 7;
    let maxCol = 11;
    const parsedPairs = wellPairMatches.map((r) => {
      const m = /^([A-P])(\d{1,2})$/i.exec(r[0])!;
      const ri = m[1].toUpperCase().charCodeAt(0) - 65;
      const ci = parseInt(m[2], 10) - 1;
      if (ri >= 8 || ci >= 12) {
        maxRow = 15;
        maxCol = 23;
      }
      return { ri, ci, val: parseFloat(r[1]) };
    });
    const rows = maxRow + 1;
    const cols = maxCol + 1;
    const values: Array<Array<number | null>> = Array.from({ length: rows }, () => Array(cols).fill(null));
    for (const p of parsedPairs) {
      if (p.ri >= 0 && p.ri < rows && p.ci >= 0 && p.ci < cols) values[p.ri][p.ci] = p.val;
    }
    const nums = parsedPairs.map((p) => p.val);
    return {
      rows,
      cols,
      values,
      minVal: Math.min(...nums),
      maxVal: Math.max(...nums),
    };
  }

  // Case 2: Matrix layout (optional header 1..12 and leading row letter A..H)
  let dataRows = rawGrid;
  if (dataRows.length > 1 && dataRows[0].every((c, idx) => idx === 0 || /^\d+$/.test(c))) {
    dataRows = dataRows.slice(1);
  }
  const hasLeadingRowLabels = dataRows.every((r) => /^[A-P]$/i.test(r[0] || ''));
  const numericMatrix = dataRows.map((r) =>
    (hasLeadingRowLabels ? r.slice(1) : r).map((v) => {
      const n = parseFloat(v);
      return Number.isFinite(n) ? n : null;
    })
  );

  const is384 = numericMatrix.length > 8 || (numericMatrix[0]?.length ?? 0) > 12;
  const rows = is384 ? 16 : 8;
  const cols = is384 ? 24 : 12;
  const values: Array<Array<number | null>> = Array.from({ length: rows }, (_, ri) =>
    Array.from({ length: cols }, (__, ci) => numericMatrix[ri]?.[ci] ?? null)
  );
  const allNums = values.flat().filter((v): v is number => v !== null);
  return {
    rows,
    cols,
    values,
    minVal: allNums.length > 0 ? Math.min(...allNums) : 0,
    maxVal: allNums.length > 0 ? Math.max(...allNums) : 1,
  };
}

function interpolateIndigoScale(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  // Gallery light (#EEF2FF) -> ConductScience Indigo (#4F46E5) -> Deep Slate (#1E1B4B)
  const r = Math.round(238 - clamped * 208);
  const g = Math.round(242 - clamped * 215);
  const b = Math.round(255 - clamped * 180);
  return `rgb(${r},${g},${b})`;
}

export function renderPlateHeatmapSvg(plate: PlateMapData, title = '96-Well Assay Plate'): string {
  const cell = plate.cols > 12 ? 20 : 34;
  const padLeft = 32;
  const padTop = 34;
  const w = padLeft + plate.cols * cell + 16;
  const h = padTop + plate.rows * cell + 28;
  const span = Math.max(1e-9, plate.maxVal - plate.minVal);

  const els: string[] = [];
  for (let c = 0; c < plate.cols; c += 1) {
    els.push(
      `<text x="${padLeft + c * cell + cell / 2}" y="22" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" fill="#6B7280">${c + 1}</text>`
    );
  }

  for (let r = 0; r < plate.rows; r += 1) {
    const rowChar = String.fromCharCode(65 + r);
    els.push(
      `<text x="16" y="${padTop + r * cell + cell / 2 + 3.5}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10.5" font-weight="600" fill="#374151">${rowChar}</text>`
    );
    for (let c = 0; c < plate.cols; c += 1) {
      const val = plate.values[r][c];
      const cx = padLeft + c * cell + cell / 2;
      const cy = padTop + r * cell + cell / 2;
      const rad = cell * 0.41;
      if (val === null) {
        els.push(`<circle cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}" fill="#F9FAFB" stroke="#D1D5DB" stroke-width="1"/>`);
      } else {
        const t = (val - plate.minVal) / span;
        const fill = interpolateIndigoScale(t);
        const textCol = t > 0.52 ? '#FFFFFF' : '#111827';
        els.push(
          `<circle cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}" fill="${fill}" stroke="#C7D2FE" stroke-width="0.8"/>` +
            (plate.cols <= 12
              ? `<text x="${cx}" y="${cy + 3.2}" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="${textCol}">${val.toFixed(2)}</text>`
              : '')
        );
      }
    }
  }

  const safeTitle = title.replace(/[<>&"]/g, '');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${safeTitle}">` +
    `<rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#ECEEF2"/>` +
    els.join('') +
    `<text x="${padLeft}" y="${h - 9}" font-family="Inter, sans-serif" font-size="10" fill="#6B7280">${safeTitle} · Range ${plate.minVal.toFixed(3)} to ${plate.maxVal.toFixed(3)}</text>` +
    `</svg>`
  );
}
