/**
 * ConductScience Notebook Molecular Biology Engine (`sequenceEngine.ts`).
 *
 * Pure TypeScript, zero-dependency parser, analyzer, and vector SVG renderer for:
 * - GenBank (`.gb` / `.gbk`), FASTA (`.fa` / `.fasta`), and plain IUPAC nucleotide text
 * - ABIF Sanger chromatogram binary files (`.ab1` magic header, `PBAS`, `PCON`, `PLOC`, `DATA` 9..12)
 * - 18 common New England Biolabs restriction enzymes (circular wrap-around + linear virtual digest bands)
 * - GC%, dsDNA molecular weight (Da), and salt-adjusted primer melting temperature (`Tm`)
 * - Circular and linear SVG plasmid maps + 4-channel (`G/A/T/C`) SVG chromatogram traces
 */

import type { BenchSequenceBlock } from '@/lib/labNotebook/elnDomain';

export interface RestrictionEnzyme {
  name: string;
  site: string;
  cutOffset: number;
}

export const COMMON_RESTRICTION_ENZYMES: ReadonlyArray<RestrictionEnzyme> = [
  { name: 'EcoRI', site: 'GAATTC', cutOffset: 1 },
  { name: 'BamHI', site: 'GGATCC', cutOffset: 1 },
  { name: 'HindIII', site: 'AAGCTT', cutOffset: 1 },
  { name: 'NotI', site: 'GCGGCCGC', cutOffset: 2 },
  { name: 'XhoI', site: 'CTCGAG', cutOffset: 1 },
  { name: 'NcoI', site: 'CCATGG', cutOffset: 1 },
  { name: 'NdeI', site: 'CATATG', cutOffset: 2 },
  { name: 'SalI', site: 'GTCGAC', cutOffset: 1 },
  { name: 'SpeI', site: 'ACTAGT', cutOffset: 1 },
  { name: 'XbaI', site: 'TCTAGA', cutOffset: 1 },
  { name: 'PstI', site: 'CTGCAG', cutOffset: 5 },
  { name: 'KpnI', site: 'GGTACC', cutOffset: 5 },
  { name: 'AgeI', site: 'ACCGGT', cutOffset: 1 },
  { name: 'BglII', site: 'AGATCT', cutOffset: 1 },
  { name: 'NheI', site: 'GCTAGC', cutOffset: 1 },
  { name: 'SacI', site: 'GAGCTC', cutOffset: 5 },
  { name: 'BsaI', site: 'GGTCTC', cutOffset: 7 },
  { name: 'BsmBI', site: 'CGTCTC', cutOffset: 7 },
];

const FEATURE_COLORS: Record<string, string> = {
  CDS: '#4F46E5',
  gene: '#4F46E5',
  promoter: '#15803D',
  rep_origin: '#B45309',
  primer_bind: '#0369A1',
  terminator: '#B91C1C',
  misc_feature: '#6D28D9',
};

export interface RestrictionCutSite {
  enzyme: string;
  recognitionSite: string;
  position: number; // 1-based cut coordinate
}

export interface SequenceMetrics {
  lengthBp: number;
  gcPercent: number;
  atPercent: number;
  dsDnaDaltons: number;
  meltingTempC: number;
}

export function cleanNucleotideSequence(raw: string): string {
  return raw.toUpperCase().replace(/[^ACGTRYSWKMBDHVN]/g, '');
}

export function reverseComplement(seq: string): string {
  const map: Record<string, string> = {
    A: 'T',
    T: 'A',
    G: 'C',
    C: 'G',
    R: 'Y',
    Y: 'R',
    S: 'S',
    W: 'W',
    K: 'M',
    M: 'K',
    B: 'V',
    V: 'B',
    D: 'H',
    H: 'D',
    N: 'N',
  };
  const clean = cleanNucleotideSequence(seq);
  let out = '';
  for (let i = clean.length - 1; i >= 0; i -= 1) {
    out += map[clean[i]] || 'N';
  }
  return out;
}

export function computeSequenceMetrics(sequence: string): SequenceMetrics {
  const seq = cleanNucleotideSequence(sequence);
  const len = seq.length;
  if (len === 0) {
    return { lengthBp: 0, gcPercent: 0, atPercent: 0, dsDnaDaltons: 0, meltingTempC: 0 };
  }
  let gc = 0;
  let at = 0;
  for (let i = 0; i < len; i += 1) {
    const ch = seq[i];
    if (ch === 'G' || ch === 'C' || ch === 'S') gc += 1;
    else if (ch === 'A' || ch === 'T' || ch === 'W') at += 1;
  }
  const gcPct = Number(((gc / len) * 100).toFixed(1));
  const atPct = Number(((at / len) * 100).toFixed(1));
  // Average dsDNA base pair weight ~617.96 Da + 36.04 Da terminal ends
  const daltons = Math.round(len * 617.96 + 36.04);
  // Wallace rule for <= 14 nt, salt-adjusted Marmur-Doty (50 mM Na+) for longer sequences
  const tm =
    len <= 14
      ? 2 * at + 4 * gc
      : 64.9 + (41 * (gc - 16.4)) / len;

  return {
    lengthBp: len,
    gcPercent: gcPct,
    atPercent: atPct,
    dsDnaDaltons: daltons,
    meltingTempC: Number(Math.max(0, tm).toFixed(1)),
  };
}

/**
 * Parses GenBank (`.gb` / `.gbk`), FASTA (`.fa` / `.fasta`), or raw sequence text.
 */
export function parseSequenceText(rawText: string, fallbackName = 'Construct-1'): BenchSequenceBlock {
  const trimmed = rawText.trim();

  // 1) GenBank format
  if (/^LOCUS\s+/m.test(trimmed)) {
    const locusMatch = /^LOCUS\s+(\S+)\s+\d+\s*bp\s+\S+\s+(circular|linear)?/im.exec(trimmed);
    const name = locusMatch?.[1] || fallbackName.replace(/\.[^.]+$/, '');
    const topology: 'circular' | 'linear' =
      locusMatch?.[2]?.toLowerCase() === 'linear' ? 'linear' : 'circular';

    const originIdx = trimmed.search(/^ORIGIN\b/im);
    const featuresIdx = trimmed.search(/^FEATURES\b/im);
    const seqPart = originIdx >= 0 ? trimmed.slice(originIdx).replace(/^ORIGIN[^\n]*\n/i, '') : '';
    const sequence = cleanNucleotideSequence(seqPart.replace(/\/\//g, ''));

    const features: BenchSequenceBlock['features'] = [];
    if (featuresIdx >= 0) {
      const featEnd = originIdx > featuresIdx ? originIdx : trimmed.length;
      const featBlock = trimmed.slice(featuresIdx, featEnd);
      const lines = featBlock.split(/\r?\n/).slice(1);
      let current: {
        type: string;
        start: number;
        end: number;
        strand: 1 | -1;
        qualifiers: Record<string, string>;
      } | null = null;

      const flush = () => {
        if (!current) return;
        const label =
          current.qualifiers.label ||
          current.qualifiers.gene ||
          current.qualifiers.product ||
          current.qualifiers.note ||
          current.type;
        features.push({
          name: label.slice(0, 42),
          type: current.type,
          start: current.start,
          end: current.end,
          strand: current.strand,
          color: FEATURE_COLORS[current.type] || '#4F46E5',
        });
      };

      for (const line of lines) {
        const headerMatch = /^\s{5}(\S+)\s+(.+)$/.exec(line);
        if (headerMatch) {
          flush();
          const type = headerMatch[1];
          const loc = headerMatch[2].trim();
          const isComp = loc.startsWith('complement(');
          const nums = loc.match(/\d+/g);
          const start = nums && nums[0] ? parseInt(nums[0], 10) : 1;
          const end = nums && nums.length > 1 ? parseInt(nums[nums.length - 1], 10) : start;
          current = {
            type,
            start,
            end,
            strand: isComp ? -1 : 1,
            qualifiers: {},
          };
        } else if (current) {
          const qualMatch = /^\s+\/([a-zA-Z0-9_]+)=(?:"([^"]*)"|(\S+))/.exec(line);
          if (qualMatch) {
            current.qualifiers[qualMatch[1]] = (qualMatch[2] ?? qualMatch[3] ?? '').trim();
          }
        }
      }
      flush();
    }

    return {
      id: `seq-${Date.now()}`,
      name,
      topology,
      sequence,
      features,
    };
  }

  // 2) FASTA format
  if (trimmed.startsWith('>')) {
    const lines = trimmed.split(/\r?\n/);
    const header = lines[0].slice(1).trim();
    const name = header.split(/\s+/)[0] || fallbackName.replace(/\.[^.]+$/, '');
    const topology: 'circular' | 'linear' = /circular|plasmid/i.test(header) ? 'circular' : 'linear';
    const sequence = cleanNucleotideSequence(lines.slice(1).join(''));
    return {
      id: `seq-${Date.now()}`,
      name,
      topology,
      sequence,
      features: [],
    };
  }

  // 3) Raw nucleotide string
  return {
    id: `seq-${Date.now()}`,
    name: fallbackName.replace(/\.[^.]+$/, ''),
    topology: 'linear',
    sequence: cleanNucleotideSequence(trimmed),
    features: [],
  };
}

/**
 * Parses an ABIF Sanger chromatogram binary file (`.ab1`, magic bytes `"ABIF"`).
 */
export function parseAb1Chromatogram(bytes: Uint8Array, fileName = 'trace.ab1'): BenchSequenceBlock {
  if (
    bytes.byteLength < 128 ||
    bytes[0] !== 0x41 || // 'A'
    bytes[1] !== 0x42 || // 'B'
    bytes[2] !== 0x49 || // 'I'
    bytes[3] !== 0x46    // 'F'
  ) {
    throw new Error('File does not contain a valid ABIF (.ab1) header.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Root DirEntry sits at byte offset 6 (numElements at 18, dataOffset at 26)
  const numEntries = view.getInt32(18, false);
  const dirOffset = view.getInt32(26, false);

  interface AbifDir {
    tag: string;
    tagNum: number;
    elemType: number;
    elemSize: number;
    numElems: number;
    dataSize: number;
    dataOffset: number;
  }

  const dirs = new Map<string, AbifDir>();
  const ascii = new TextDecoder('ascii');
  for (let i = 0; i < numEntries; i += 1) {
    const pos = dirOffset + i * 28;
    if (pos + 28 > bytes.byteLength) break;
    const tag = ascii.decode(bytes.subarray(pos, pos + 4));
    const tagNum = view.getInt32(pos + 4, false);
    const elemType = view.getInt16(pos + 8, false);
    const elemSize = view.getInt16(pos + 10, false);
    const numElems = view.getInt32(pos + 12, false);
    const dataSize = view.getInt32(pos + 16, false);
    const dataOffset = dataSize <= 4 ? pos + 20 : view.getInt32(pos + 20, false);
    dirs.set(`${tag}:${tagNum}`, { tag, tagNum, elemType, elemSize, numElems, dataSize, dataOffset });
  }

  const readShortArray = (key: string): number[] => {
    const d = dirs.get(key);
    if (!d || d.dataOffset + d.numElems * 2 > bytes.byteLength) return [];
    const out = new Array<number>(d.numElems);
    for (let i = 0; i < d.numElems; i += 1) {
      out[i] = view.getInt16(d.dataOffset + i * 2, false);
    }
    return out;
  };

  const pbas = dirs.get('PBAS:1') || dirs.get('PBAS:2');
  const calledBases =
    pbas && pbas.dataOffset + pbas.numElems <= bytes.byteLength
      ? cleanNucleotideSequence(ascii.decode(bytes.subarray(pbas.dataOffset, pbas.dataOffset + pbas.numElems)))
      : '';

  const pcon = dirs.get('PCON:1') || dirs.get('PCON:2');
  const qualityScores: number[] = [];
  if (pcon && pcon.dataOffset + pcon.numElems <= bytes.byteLength) {
    for (let i = 0; i < pcon.numElems; i += 1) {
      qualityScores.push(bytes[pcon.dataOffset + i]);
    }
  }

  const peakLocations = readShortArray(dirs.has('PLOC:1') ? 'PLOC:1' : 'PLOC:2');
  // Standard ABI dye order FWO_1 defaults to G, A, T, C in DATA 9, 10, 11, 12
  const fwo = dirs.get('FWO_:1');
  const order =
    fwo && fwo.dataOffset + 4 <= bytes.byteLength
      ? ascii.decode(bytes.subarray(fwo.dataOffset, fwo.dataOffset + 4)).toUpperCase()
      : 'GATC';

  const channels = [
    readShortArray('DATA:9'),
    readShortArray('DATA:10'),
    readShortArray('DATA:11'),
    readShortArray('DATA:12'),
  ];
  const traces: { G: number[]; A: number[]; T: number[]; C: number[] } = { G: [], A: [], T: [], C: [] };
  for (let idx = 0; idx < 4; idx += 1) {
    const base = order[idx] as 'G' | 'A' | 'T' | 'C';
    if (base in traces) traces[base] = channels[idx];
  }

  return {
    id: `ab1-${Date.now()}`,
    name: fileName.replace(/\.[^.]+$/, ''),
    topology: 'linear',
    sequence: calledBases,
    features: [],
    chromatogram: {
      calledBases,
      qualityScores,
      peakLocations,
      traces,
    },
  };
}

export function findRestrictionSites(
  sequence: string,
  topology: 'circular' | 'linear' = 'circular',
  enzymes: ReadonlyArray<RestrictionEnzyme> = COMMON_RESTRICTION_ENZYMES
): RestrictionCutSite[] {
  const seq = cleanNucleotideSequence(sequence);
  if (seq.length === 0) return [];
  const searchSpace = topology === 'circular' ? seq + seq.slice(0, 12) : seq;
  const cuts: RestrictionCutSite[] = [];

  for (const enz of enzymes) {
    const targets = new Set([enz.site, reverseComplement(enz.site)]);
    for (const site of targets) {
      let idx = searchSpace.indexOf(site, 0);
      while (idx !== -1 && idx < seq.length) {
        const cutPos = ((idx + enz.cutOffset) % seq.length) + 1;
        if (!cuts.some((c) => c.enzyme === enz.name && c.position === cutPos)) {
          cuts.push({
            enzyme: enz.name,
            recognitionSite: enz.site,
            position: cutPos,
          });
        }
        idx = searchSpace.indexOf(site, idx + 1);
      }
    }
  }

  return cuts.sort((a, b) => a.position - b.position);
}

export function computeVirtualDigestBands(
  lengthBp: number,
  topology: 'circular' | 'linear',
  selectedCuts: ReadonlyArray<RestrictionCutSite>
): number[] {
  if (lengthBp <= 0) return [];
  const positions = Array.from(new Set(selectedCuts.map((c) => c.position))).sort((a, b) => a - b);
  if (positions.length === 0) return [lengthBp];

  const bands: number[] = [];
  if (topology === 'circular') {
    if (positions.length === 1) return [lengthBp]; // Single cutter linearizes plasmid
    for (let i = 0; i < positions.length; i += 1) {
      const curr = positions[i];
      const next = positions[(i + 1) % positions.length];
      const size = next > curr ? next - curr : lengthBp - curr + next;
      if (size > 0) bands.push(size);
    }
  } else {
    let prev = 1;
    for (const pos of positions) {
      if (pos > prev) bands.push(pos - prev);
      prev = pos;
    }
    if (lengthBp + 1 > prev) bands.push(lengthBp + 1 - prev);
  }
  return bands.sort((a, b) => b - a);
}

function escapeXml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const span = Math.max(2, Math.min(358, endAngle - startAngle));
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, startAngle + span);
  const largeArc = span > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Renders a crisp publication SVG plasmid or linear construct map with annotated features and cut sites.
 */
export function renderPlasmidMapSvg(
  block: BenchSequenceBlock,
  cuts: ReadonlyArray<RestrictionCutSite> = []
): string {
  const len = Math.max(1, block.sequence.length);

  if (block.topology === 'linear') {
    const w = 680;
    const h = 160;
    const x0 = 44;
    const trackW = w - 88;
    const y = 86;

    const featEls = block.features.slice(0, 14).map((f) => {
      const fx = x0 + ((Math.max(1, f.start) - 1) / len) * trackW;
      const fw = Math.max(8, ((Math.max(f.start, f.end) - f.start + 1) / len) * trackW);
      const col = f.color || FEATURE_COLORS[f.type] || '#4F46E5';
      return (
        `<rect x="${fx.toFixed(1)}" y="${y - 9}" width="${fw.toFixed(1)}" height="18" rx="3" fill="${col}"/>` +
        `<text x="${(fx + fw / 2).toFixed(1)}" y="${y + 24}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="11" font-weight="600" fill="#111827">${escapeXml(f.name)}</text>`
      );
    });

    const cutEls = cuts.slice(0, 12).map((c, idx) => {
      const cx = x0 + ((c.position - 1) / len) * trackW;
      const labelY = 26 + (idx % 2) * 16;
      return (
        `<line x1="${cx.toFixed(1)}" y1="${labelY + 4}" x2="${cx.toFixed(1)}" y2="${y - 10}" stroke="#6B7280" stroke-width="1"/>` +
        `<text x="${cx.toFixed(1)}" y="${labelY}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="10.5" fill="#374151">${escapeXml(c.enzyme)} (${c.position})</text>`
      );
    });

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Linear sequence map ${escapeXml(block.name)}">` +
      `<rect width="${w}" height="${h}" fill="#FFFFFF"/>` +
      `<line x1="${x0}" y1="${y}" x2="${x0 + trackW}" y2="${y}" stroke="#111827" stroke-width="3" stroke-linecap="round"/>` +
      cutEls.join('') +
      featEls.join('') +
      `<text x="${x0}" y="${h - 14}" font-family="Inter, system-ui, sans-serif" font-size="11" fill="#6B7280">1 bp</text>` +
      `<text x="${x0 + trackW}" y="${h - 14}" text-anchor="end" font-family="Inter, system-ui, sans-serif" font-size="11" fill="#6B7280">${len.toLocaleString()} bp · ${escapeXml(block.name)}</text>` +
      `</svg>`
    );
  }

  // Circular plasmid map
  const w = 520;
  const h = 340;
  const cx = 260;
  const cy = 170;
  const r = 104;

  const arcEls = block.features.slice(0, 14).map((f) => {
    const a0 = ((Math.max(1, f.start) - 1) / len) * 360;
    const a1 = (Math.max(f.start, f.end) / len) * 360;
    const mid = (a0 + a1) / 2;
    const col = f.color || FEATURE_COLORS[f.type] || '#4F46E5';
    const lbl = polarToCartesian(cx, cy, r + 26, mid);
    const anchor = lbl.x >= cx ? 'start' : 'end';
    return (
      `<path d="${describeArc(cx, cy, r, a0, Math.max(a0 + 4, a1))}" fill="none" stroke="${col}" stroke-width="11" stroke-linecap="butt"/>` +
      `<text x="${lbl.x.toFixed(1)}" y="${lbl.y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" font-family="Inter, system-ui, sans-serif" font-size="11" font-weight="600" fill="#111827">${escapeXml(f.name)}</text>`
    );
  });

  const cutEls = cuts.slice(0, 10).map((c) => {
    const ang = ((c.position - 1) / len) * 360;
    const pIn = polarToCartesian(cx, cy, r - 8, ang);
    const pOut = polarToCartesian(cx, cy, r + 14, ang);
    const pTxt = polarToCartesian(cx, cy, r - 22, ang);
    return (
      `<line x1="${pIn.x.toFixed(1)}" y1="${pIn.y.toFixed(1)}" x2="${pOut.x.toFixed(1)}" y2="${pOut.y.toFixed(1)}" stroke="#B91C1C" stroke-width="1.4"/>` +
      `<text x="${pTxt.x.toFixed(1)}" y="${pTxt.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-family="Inter, system-ui, sans-serif" font-size="9.5" fill="#B91C1C">${escapeXml(c.enzyme)}</text>`
    );
  });

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Circular plasmid map ${escapeXml(block.name)}">` +
    `<rect width="${w}" height="${h}" fill="#FFFFFF"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#D1D5DB" stroke-width="3.5"/>` +
    arcEls.join('') +
    cutEls.join('') +
    `<text x="${cx}" y="${cy - 6}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="13.5" font-weight="700" fill="#111827">${escapeXml(block.name)}</text>` +
    `<text x="${cx}" y="${cy + 13}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="11.5" fill="#6B7280">${len.toLocaleString()} bp</text>` +
    `</svg>`
  );
}

/**
 * Renders a 4-channel (`G` slate, `A` emerald, `T` crimson, `C` cobalt) Sanger `.ab1` chromatogram window.
 */
export function renderChromatogramSvg(
  block: BenchSequenceBlock,
  startBase = 0,
  windowBases = 45
): string {
  const chrom = block.chromatogram;
  if (!chrom || chrom.calledBases.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 120"><text x="20" y="60" font-family="Inter, sans-serif" font-size="12" fill="#6B7280">No chromatogram trace channels present.</text></svg>`;
  }

  const sBase = Math.max(0, Math.min(startBase, Math.max(0, chrom.calledBases.length - 5)));
  const eBase = Math.min(chrom.calledBases.length, sBase + windowBases);
  const w = 720;
  const h = 190;
  const padX = 24;
  const plotW = w - padX * 2;
  const traceTop = 44;
  const traceBottom = 158;
  const traceH = traceBottom - traceTop;

  const peaks = chrom.peakLocations;
  const sampleStart = peaks[sBase] !== undefined ? Math.max(0, peaks[sBase] - 8) : sBase * 10;
  const sampleEnd =
    peaks[eBase - 1] !== undefined
      ? Math.max(sampleStart + 20, peaks[eBase - 1] + 8)
      : (eBase + 1) * 10;

  const maxAmp = Math.max(
    100,
    ...(['G', 'A', 'T', 'C'] as const).flatMap((k) =>
      chrom.traces[k].slice(sampleStart, sampleEnd)
    )
  );

  const channelColors: Record<'G' | 'A' | 'T' | 'C', string> = {
    G: '#111827',
    A: '#15803D',
    T: '#B91C1C',
    C: '#1D4ED8',
  };

  const polylines = (['G', 'A', 'T', 'C'] as const).map((ch) => {
    const arr = chrom.traces[ch];
    if (!arr || arr.length === 0) return '';
    const pts: string[] = [];
    const span = Math.max(1, sampleEnd - sampleStart);
    for (let i = sampleStart; i < Math.min(arr.length, sampleEnd); i += 1) {
      const x = padX + ((i - sampleStart) / span) * plotW;
      const y = traceBottom - (Math.max(0, arr[i]) / maxAmp) * traceH;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.length > 1
      ? `<polyline fill="none" stroke="${channelColors[ch]}" stroke-width="1.35" points="${pts.join(' ')}"/>`
      : '';
  });

  const baseLabels: string[] = [];
  const span = Math.max(1, sampleEnd - sampleStart);
  for (let b = sBase; b < eBase; b += 1) {
    const baseChar = chrom.calledBases[b] as 'G' | 'A' | 'T' | 'C';
    const px =
      peaks[b] !== undefined
        ? padX + ((peaks[b] - sampleStart) / span) * plotW
        : padX + ((b - sBase + 0.5) / Math.max(1, eBase - sBase)) * plotW;
    const q = chrom.qualityScores[b] ?? 30;
    const qH = Math.min(18, Math.max(2, (q / 60) * 18));
    const col = channelColors[baseChar] || '#374151';
    baseLabels.push(
      `<rect x="${(px - 3).toFixed(1)}" y="${(36 - qH).toFixed(1)}" width="6" height="${qH.toFixed(1)}" fill="#DBEAFE"/>` +
        `<text x="${px.toFixed(1)}" y="15" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="700" fill="${col}">${escapeXml(baseChar || 'N')}</text>`
    );
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Sanger chromatogram ${escapeXml(block.name)}">` +
    `<rect width="${w}" height="${h}" fill="#FFFFFF"/>` +
    baseLabels.join('') +
    `<line x1="${padX}" y1="${traceBottom}" x2="${w - padX}" y2="${traceBottom}" stroke="#E5E7EB" stroke-width="1"/>` +
    polylines.join('') +
    `<text x="${padX}" y="${h - 10}" font-family="Inter, system-ui, sans-serif" font-size="10.5" fill="#6B7280">Bases ${sBase + 1} to ${eBase} of ${chrom.calledBases.length}</text>` +
    `</svg>`
  );
}
