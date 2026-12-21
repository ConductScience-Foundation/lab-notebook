/**
 * Legacy Behavioral CSV Importer for ConductScience Lab Notebook (`/lab-notebook/migrate`
 * and universal file import).
 *
 * Automatically detects and parses exports from:
 * - EthoVision XT (Noldus): multi-line metadata header + `Number of header lines:` +
 *   semicolon/comma delimiter + `Trial time`, `Distance moved`, `Velocity`, `In zone` columns.
 * - ANY-maze (Stoelting): wide-format trial/zone columns (`Test`, `Animal`, `Treatment`,
 *   `Total distance`, `Time in open arms`, `Entries to ...`).
 * - DeepLabCut: 3-row multi-index header (`scorer` / `bodyparts` / `coords` with `x`, `y`,
 *   `likelihood`), computing frame count, tracked fraction >= 0.6 likelihood, and bodypart
 *   displacement/speed summary.
 */

import {
  buildDocumentFromSeed,
  type NotebookDocument,
} from '@/components/labNotebook/labNotebookData';
import {
  extractFigureFromText,
  type FigureDataRow,
  type NotebookFigure,
} from '@/components/labNotebook/figureEngine';
import { type NotebookTable } from '@/components/labNotebook/tableEngine';

export type BehavioralCsvFormat = 'ethovision' | 'anymaze' | 'deeplabcut' | 'unknown';
export type DetectedBehavioralFormat = Exclude<BehavioralCsvFormat, 'unknown'>;

export interface BehavioralImportResult {
  format: DetectedBehavioralFormat;
  formatLabel: string;
  fileName: string;
  metadata: Record<string, string>;
  headers: string[];
  rows: string[][];
  table: NotebookTable;
  figure: NotebookFigure;
  figureRows: FigureDataRow[];
  summaryMetrics: Array<{ label: string; value: string }>;
  methodsParagraph: string;
  resultsParagraph: string;
  summaryCsv: string;
  summaryJson: string;
}

const DLC_LIKELIHOOD_THRESHOLD = 0.6;

function normalizeNewlines(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function detectDelimiter(sampleLines: string[]): string {
  const candidates = [';', ',', '\t'];
  let bestDelim = ',';
  let bestScore = -1;
  for (const delim of candidates) {
    const counts = sampleLines
      .filter((l) => l.trim().length > 0)
      .slice(0, 6)
      .map((l) => splitDelimitedLine(l, delim).length);
    if (counts.length === 0) continue;
    const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
    if (avg > bestScore) {
      bestScore = avg;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

function parseLocaleNumber(raw: string | undefined, usesSemicolon: boolean): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || /^na$/i.test(trimmed) || /^nan$/i.test(trimmed)) return null;
  const cleaned = usesSemicolon
    ? trimmed.replace(/\s+/g, '').replace(',', '.')
    : trimmed.replace(/,/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function matrixToCsv(headers: string[], rows: string[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell ?? '')).join(','));
  }
  return `${lines.join('\n')}\n`;
}

function formatNum(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '0';
  return value.toFixed(digits);
}

function meanAndSd(values: number[]): { mean: number; sd: number } {
  if (values.length === 0) return { mean: 0, sd: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (values.length < 2) return { mean, sd: 0 };
  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / Math.max(1, values.length - 1);
  return { mean, sd: Math.sqrt(variance) };
}

/**
 * Inspects the opening lines of a delimited text file to identify EthoVision XT,
 * ANY-maze, or DeepLabCut exports.
 */
export function detectBehavioralCsvFormat(raw: string): BehavioralCsvFormat {
  const lines = normalizeNewlines(raw)
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return 'unknown';

  const first40 = lines.slice(0, 40);
  const joinedHead = first40.join('\n');

  // 1. EthoVision XT: explicit header line count or classic EthoVision metadata + Trial time / Distance moved
  if (/number\s+of\s+header\s+lines\s*[:;,\t]/i.test(joinedHead)) {
    return 'ethovision';
  }
  const hasEthoMeta =
    /\b(?:trial\s+name|arena\s+name|experiment|subject\s+name)\b/i.test(first40.slice(0, 12).join('\n')) &&
    /\b(?:trial\s+time|distance\s+moved|in\s+zone)\b/i.test(joinedHead);
  if (hasEthoMeta) {
    return 'ethovision';
  }
  const firstRowLower = first40[0].toLowerCase();
  if (
    firstRowLower.includes('trial time') &&
    (firstRowLower.includes('distance moved') || firstRowLower.includes('in zone') || firstRowLower.includes('x center'))
  ) {
    return 'ethovision';
  }

  // 2. DeepLabCut: 3-row multi-index header (scorer / bodyparts / coords with x, y, likelihood)
  if (lines.length >= 4) {
    const delim = detectDelimiter(lines.slice(0, 4));
    const r0 = splitDelimitedLine(lines[0], delim);
    const r1 = splitDelimitedLine(lines[1], delim);
    const r2 = splitDelimitedLine(lines[2], delim);
    const r0Key = (r0[0] || '').toLowerCase();
    const r1Key = (r1[0] || '').toLowerCase();
    const r2Key = (r2[0] || '').toLowerCase();
    const coordSet = new Set(r2.slice(1).map((c) => c.toLowerCase()));
    if (
      r0Key === 'scorer' &&
      r1Key === 'bodyparts' &&
      r2Key === 'coords' &&
      coordSet.has('x') &&
      coordSet.has('y') &&
      coordSet.has('likelihood')
    ) {
      return 'deeplabcut';
    }
  }

  // 3. ANY-maze: wide-format trial/zone columns
  const delim = detectDelimiter(lines.slice(0, 5));
  const headerCells = splitDelimitedLine(lines[0], delim).map((c) => c.toLowerCase());
  const headerJoined = headerCells.join(' | ');
  const hasAnyMazeEntity =
    headerCells.some((c) => c === 'test' || c === 'animal' || c === 'treatment' || c === 'apparatus' || c === 'stage');
  const hasAnyMazeMetric =
    /total\s+distance|distance\s+travel|time\s+in\s+|entries\s+to\s+|open\s+arms|closed\s+arms|time\s+mobile|time\s+immobile|:\s*(?:time|entries|distance)/i.test(
      headerJoined
    );
  if (hasAnyMazeEntity && hasAnyMazeMetric) {
    return 'anymaze';
  }

  return 'unknown';
}

function parseEthoVisionCsv(raw: string, fileName: string): BehavioralImportResult {
  const allLines = normalizeNewlines(raw).split('\n');
  const nonEmptyLines = allLines.filter((l) => l.trim().length > 0);
  const delim = detectDelimiter(nonEmptyLines.slice(0, 20));
  const usesSemicolon = delim === ';';

  const metadata: Record<string, string> = {};
  let declaredHeaderLines = 0;

  for (let i = 0; i < Math.min(allLines.length, 45); i += 1) {
    const cells = splitDelimitedLine(allLines[i], delim);
    const key = (cells[0] || '').replace(/:$/, '').trim();
    const val = (cells[1] || '').trim();
    if (/^number\s+of\s+header\s+lines$/i.test(key)) {
      const parsed = Number.parseInt(val, 10);
      if (Number.isFinite(parsed) && parsed >= 2) {
        declaredHeaderLines = parsed;
      }
      metadata['Header lines'] = String(parsed);
      continue;
    }
    if (
      key &&
      val &&
      /^(?:experiment|trial\s+name|trial\s+id|arena\s+name|subject\s+name|recording\s+date|sample\s+rate|treatment|group)/i.test(
        key
      )
    ) {
      metadata[key] = val;
    }
  }

  // Locate column header row (contains Trial time or Distance moved)
  let columnHeaderIdx = -1;
  if (declaredHeaderLines >= 2 && declaredHeaderLines <= allLines.length) {
    const candidateIdx = declaredHeaderLines - 2;
    const candidateIdx2 = declaredHeaderLines - 1;
    if (/trial\s+time|distance\s+moved|in\s+zone/i.test(allLines[candidateIdx] || '')) {
      columnHeaderIdx = candidateIdx;
    } else if (/trial\s+time|distance\s+moved|in\s+zone/i.test(allLines[candidateIdx2] || '')) {
      columnHeaderIdx = candidateIdx2;
    }
  }
  if (columnHeaderIdx < 0) {
    for (let i = 0; i < Math.min(allLines.length, 60); i += 1) {
      if (/trial\s+time/i.test(allLines[i]) || (/distance\s+moved/i.test(allLines[i]) && /velocity|in\s+zone/i.test(allLines[i]))) {
        columnHeaderIdx = i;
        break;
      }
    }
  }
  if (columnHeaderIdx < 0) {
    throw new Error('Could not locate EthoVision XT column header row (expected Trial time or Distance moved).');
  }

  const colHeaders = splitDelimitedLine(allLines[columnHeaderIdx], delim);
  let dataStartIdx = columnHeaderIdx + 1;
  let unitsRow: string[] = [];

  // EthoVision often includes a units row directly under the column names (e.g., s; cm; cm/s; -)
  if (dataStartIdx < allLines.length) {
    const maybeUnits = splitDelimitedLine(allLines[dataStartIdx], delim);
    const looksLikeUnits = maybeUnits.some((u) => /^(?:s|sec|cm|mm|m|cm\/s|mm\/s|deg|-|%)$/i.test(u));
    const hasNumbers = maybeUnits.some((u) => parseLocaleNumber(u, usesSemicolon) !== null);
    if (looksLikeUnits && !hasNumbers) {
      unitsRow = maybeUnits;
      dataStartIdx += 1;
    }
  }

  const dataLines = allLines.slice(dataStartIdx).filter((l) => l.trim().length > 0);
  if (dataLines.length === 0) {
    throw new Error('EthoVision XT file contains headers but zero data samples.');
  }

  const timeIdx = colHeaders.findIndex((h) => /^trial\s+time$/i.test(h) || /^recording\s+time$/i.test(h));
  const distIdx = colHeaders.findIndex((h) => /distance\s+moved/i.test(h));
  const velIdx = colHeaders.findIndex((h) => /velocity|speed/i.test(h));
  const xIdx = colHeaders.findIndex((h) => /^x\s*center$/i.test(h) || /^x$/i.test(h));
  const yIdx = colHeaders.findIndex((h) => /^y\s*center$/i.test(h) || /^y$/i.test(h));
  const zoneCols = colHeaders
    .map((h, idx) => ({ name: h, idx }))
    .filter(({ name }) => /in\s+zone/i.test(name));

  const times: number[] = [];
  let totalDistance = 0;
  let distSamples = 0;
  const velocities: number[] = [];
  const zoneActiveCounts = new Map<number, number>();
  const zoneEntries = new Map<number, number>();
  const zonePrevState = new Map<number, boolean>();
  for (const z of zoneCols) {
    zoneActiveCounts.set(z.idx, 0);
    zoneEntries.set(z.idx, 0);
    zonePrevState.set(z.idx, false);
  }

  let prevX: number | null = null;
  let prevY: number | null = null;
  let fallbackDistance = 0;

  for (const line of dataLines) {
    const cells = splitDelimitedLine(line, delim);
    if (timeIdx >= 0) {
      const t = parseLocaleNumber(cells[timeIdx], usesSemicolon);
      if (t !== null) times.push(t);
    }
    if (distIdx >= 0) {
      const d = parseLocaleNumber(cells[distIdx], usesSemicolon);
      if (d !== null) {
        totalDistance += d;
        distSamples += 1;
      }
    }
    if (xIdx >= 0 && yIdx >= 0) {
      const x = parseLocaleNumber(cells[xIdx], usesSemicolon);
      const y = parseLocaleNumber(cells[yIdx], usesSemicolon);
      if (x !== null && y !== null) {
        if (prevX !== null && prevY !== null) {
          fallbackDistance += Math.hypot(x - prevX, y - prevY);
        }
        prevX = x;
        prevY = y;
      }
    }
    if (velIdx >= 0) {
      const v = parseLocaleNumber(cells[velIdx], usesSemicolon);
      if (v !== null) velocities.push(v);
    }
    for (const z of zoneCols) {
      const rawVal = (cells[z.idx] || '').trim().toLowerCase();
      const active = rawVal === '1' || rawVal === 'true' || rawVal === 'yes' || Number(rawVal) > 0;
      if (active) {
        zoneActiveCounts.set(z.idx, (zoneActiveCounts.get(z.idx) ?? 0) + 1);
        if (!zonePrevState.get(z.idx)) {
          zoneEntries.set(z.idx, (zoneEntries.get(z.idx) ?? 0) + 1);
        }
      }
      zonePrevState.set(z.idx, active);
    }
  }

  const sampleCount = dataLines.length;
  const durationSec =
    times.length >= 2 ? Math.max(0, times[times.length - 1] - times[0]) : times.length === 1 ? times[0] : sampleCount;
  const distUnit = (distIdx >= 0 && unitsRow[distIdx]) || 'cm';
  const velUnit = (velIdx >= 0 && unitsRow[velIdx]) || `${distUnit}/s`;
  const finalDistance = distSamples > 0 ? totalDistance : fallbackDistance;
  const meanVelocity =
    velocities.length > 0
      ? velocities.reduce((a, b) => a + b, 0) / velocities.length
      : durationSec > 0
        ? finalDistance / durationSec
        : 0;

  const trialLabel =
    metadata['Trial name'] ||
    metadata['Subject name'] ||
    metadata['Experiment'] ||
    fileName.replace(/\.[^.]+$/, '');

  const normalizedHeaders = [
    'Trial / Subject',
    'Samples',
    'Duration (s)',
    `Total distance (${distUnit})`,
    `Mean velocity (${velUnit})`,
    ...zoneCols.flatMap((z) => {
      const cleanZone = z.name.replace(/^in\s+zone\s*/i, '').replace(/[()]/g, '').trim() || z.name;
      return [`${cleanZone} time (%)`, `${cleanZone} entries`];
    }),
  ];

  const zoneValues = zoneCols.flatMap((z) => {
    const active = zoneActiveCounts.get(z.idx) ?? 0;
    const pct = sampleCount > 0 ? (active / sampleCount) * 100 : 0;
    const entries = zoneEntries.get(z.idx) ?? 0;
    return [formatNum(pct, 1), String(entries)];
  });

  const normalizedRows: string[][] = [
    [
      trialLabel,
      String(sampleCount),
      formatNum(durationSec, 2),
      formatNum(finalDistance, 2),
      formatNum(meanVelocity, 2),
      ...zoneValues,
    ],
  ];

  const tableRows: string[][] = [
    ['Detected export format', 'EthoVision XT', metadata['Experiment'] || fileName],
    ['Trial / subject', trialLabel, metadata['Arena name'] ? `Arena: ${metadata['Arena name']}` : 'Single trial time series'],
    ['Samples analyzed, n', String(sampleCount), `Duration ${formatNum(durationSec, 2)} s`],
    [`Total distance moved (${distUnit})`, formatNum(finalDistance, 2), `Mean velocity ${formatNum(meanVelocity, 2)} ${velUnit}`],
  ];

  const figureRows: FigureDataRow[] = [];
  if (zoneCols.length > 0) {
    zoneCols.forEach((z, i) => {
      const cleanZone = z.name.replace(/^in\s+zone\s*/i, '').replace(/[()]/g, '').trim() || `Zone ${i + 1}`;
      const active = zoneActiveCounts.get(z.idx) ?? 0;
      const pct = sampleCount > 0 ? (active / sampleCount) * 100 : 0;
      const entries = zoneEntries.get(z.idx) ?? 0;
      tableRows.push([
        `Zone occupancy: ${cleanZone}`,
        `${formatNum(pct, 1)}%`,
        `${entries} entries (${active}/${sampleCount} frames)`,
      ]);
      figureRows.push({
        id: `etho-zone-${i + 1}`,
        label: cleanZone,
        value: Number(pct.toFixed(1)),
        note: `${entries} entries`,
      });
    });
  } else {
    figureRows.push(
      { id: 'etho-dist', label: `Distance (${distUnit})`, value: Number(finalDistance.toFixed(2)) },
      { id: 'etho-vel', label: `Velocity (${velUnit})`, value: Number(meanVelocity.toFixed(2)) },
      { id: 'etho-dur', label: 'Duration (s)', value: Number(durationSec.toFixed(2)) }
    );
  }

  const stem = fileName.replace(/\.[^.]+$/, '');
  const table: NotebookTable = {
    id: `tbl-ethovision-${Date.now()}`,
    number: 1,
    title: `Table 1. EthoVision XT Behavioral Summary (${trialLabel})`,
    caption: `Normalized trial-level tracking metrics imported from EthoVision XT file "${fileName}".`,
    columns: ['Metric', 'Value', 'Notes / Units'],
    rows: tableRows,
    footnote: 'Imported via ConductScience Lab Notebook behavioral CSV migration parser (EthoVision XT).',
    updatedAt: new Date().toISOString(),
  };

  const figure: NotebookFigure = {
    ...extractFigureFromText({
      title: `EthoVision XT: ${trialLabel}`,
      abstractText: '',
      resultsText: '',
      checklistName: 'ARRIVE 2.0',
      preferredKind: 'bar',
      figureNumber: 1,
    }),
    title: zoneCols.length > 0 ? `Figure 1. Zone Occupancy (%) for ${trialLabel}` : `Figure 1. Locomotor Metrics for ${trialLabel}`,
    xAxisLabel: zoneCols.length > 0 ? 'Arena zone' : 'Behavioral metric',
    yAxisLabel: zoneCols.length > 0 ? 'Time in zone (%)' : 'Measured value',
    caption: `Behavioral summary generated from EthoVision XT export "${fileName}" (${sampleCount} frames, ${formatNum(durationSec, 2)} s).`,
    rows: figureRows,
  };

  const summaryMetrics = [
    { label: 'Format', value: 'EthoVision XT' },
    { label: 'Samples', value: sampleCount.toLocaleString() },
    { label: 'Duration', value: `${formatNum(durationSec, 1)} s` },
    { label: 'Total distance', value: `${formatNum(finalDistance, 1)} ${distUnit}` },
    { label: 'Mean velocity', value: `${formatNum(meanVelocity, 2)} ${velUnit}` },
  ];

  const zoneNarrative =
    zoneCols.length > 0
      ? ` Zone occupancy spanned ${zoneCols
          .map((z) => {
            const cleanZone = z.name.replace(/^in\s+zone\s*/i, '').replace(/[()]/g, '').trim() || z.name;
            const pct = sampleCount > 0 ? ((zoneActiveCounts.get(z.idx) ?? 0) / sampleCount) * 100 : 0;
            const entries = zoneEntries.get(z.idx) ?? 0;
            return `${cleanZone} (${formatNum(pct, 1)}%, ${entries} entries)`;
          })
          .join('; ')}.`
      : '';

  const methodsParagraph = `Tracking coordinates were exported from EthoVision XT (${fileName}) and imported into ConductScience Lab Notebook. The recording contained ${sampleCount} time-series samples over ${formatNum(durationSec, 2)} s.`;
  const resultsParagraph = `In ${trialLabel}, total distance moved was ${formatNum(finalDistance, 2)} ${distUnit} with a mean velocity of ${formatNum(meanVelocity, 2)} ${velUnit}.${zoneNarrative}`;

  const summaryCsv = matrixToCsv(normalizedHeaders, normalizedRows);
  const summaryJson = JSON.stringify(
    {
      format: 'ethovision',
      fileName,
      metadata,
      headers: normalizedHeaders,
      rows: normalizedRows,
      summaryMetrics,
    },
    null,
    2
  );

  return {
    format: 'ethovision',
    formatLabel: 'EthoVision XT',
    fileName,
    metadata,
    headers: normalizedHeaders,
    rows: normalizedRows,
    table,
    figure,
    figureRows,
    summaryMetrics,
    methodsParagraph,
    resultsParagraph,
    summaryCsv,
    summaryJson,
  };
}

function parseAnyMazeCsv(raw: string, fileName: string): BehavioralImportResult {
  const lines = normalizeNewlines(raw)
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('ANY-maze file needs a header row plus at least one trial row.');
  }

  const delim = detectDelimiter(lines.slice(0, 6));
  const usesSemicolon = delim === ';';
  const rawHeaders = splitDelimitedLine(lines[0], delim);
  const dataRows = lines.slice(1).map((l) => splitDelimitedLine(l, delim));

  const treatmentIdx = rawHeaders.findIndex((h) => /^(?:treatment|group|cohort|condition)$/i.test(h));
  const animalIdx = rawHeaders.findIndex((h) => /^(?:animal|subject|animal\s+id|subject\s+id)$/i.test(h));
  const testIdx = rawHeaders.findIndex((h) => /^(?:test|trial|test\s+number)$/i.test(h));

  // Identify numeric metric columns
  const numericCols: Array<{ idx: number; name: string; values: number[] }> = [];
  for (let c = 0; c < rawHeaders.length; c += 1) {
    if (c === treatmentIdx || c === animalIdx || c === testIdx) continue;
    const vals: number[] = [];
    for (const row of dataRows) {
      const n = parseLocaleNumber(row[c], usesSemicolon);
      if (n !== null) vals.push(n);
    }
    if (vals.length >= Math.max(1, Math.floor(dataRows.length * 0.5))) {
      numericCols.push({ idx: c, name: rawHeaders[c] || `Metric ${c + 1}`, values: vals });
    }
  }

  if (numericCols.length === 0) {
    throw new Error('No numeric behavioral metric columns found in ANY-maze export.');
  }

  const primaryMetric =
    numericCols.find((col) => /open\s+arm|time\s+in/i.test(col.name)) ||
    numericCols.find((col) => /distance/i.test(col.name)) ||
    numericCols[0];

  const groups = new Map<string, string[][]>();
  if (treatmentIdx >= 0) {
    for (const row of dataRows) {
      const grp = (row[treatmentIdx] || 'Unassigned').trim() || 'Unassigned';
      const list = groups.get(grp) ?? [];
      list.push(row);
      groups.set(grp, list);
    }
  }

  const tableRows: string[][] = [
    ['Detected export format', 'ANY-maze', `${dataRows.length} trials imported`],
  ];
  if (groups.size > 0) {
    tableRows.push([
      'Treatment groups, n',
      String(groups.size),
      [...groups.entries()].map(([g, rows]) => `${g} (n=${rows.length})`).join(', '),
    ]);
  }

  for (const col of numericCols.slice(0, 10)) {
    const overall = meanAndSd(col.values);
    let groupBreakdown = `n=${col.values.length}`;
    if (groups.size > 1) {
      groupBreakdown = [...groups.entries()]
        .map(([g, rows]) => {
          const vals = rows
            .map((r) => parseLocaleNumber(r[col.idx], usesSemicolon))
            .filter((v): v is number => v !== null);
          const stats = meanAndSd(vals);
          return `${g}: ${formatNum(stats.mean, 2)} (${formatNum(stats.sd, 2)})`;
        })
        .join('; ');
    }
    tableRows.push([
      `${col.name}, mean (SD)`,
      `${formatNum(overall.mean, 2)} (${formatNum(overall.sd, 2)})`,
      groupBreakdown,
    ]);
  }

  const figureRows: FigureDataRow[] = [];
  if (groups.size > 1) {
    let idx = 0;
    for (const [grp, rows] of groups.entries()) {
      idx += 1;
      const vals = rows
        .map((r) => parseLocaleNumber(r[primaryMetric.idx], usesSemicolon))
        .filter((v): v is number => v !== null);
      const { mean, sd } = meanAndSd(vals);
      figureRows.push({
        id: `anymaze-grp-${idx}`,
        label: grp,
        value: Number(mean.toFixed(2)),
        low: Number(Math.max(0, mean - sd).toFixed(2)),
        high: Number((mean + sd).toFixed(2)),
        note: `n=${vals.length}`,
      });
    }
  } else {
    dataRows.slice(0, 16).forEach((row, idx) => {
      const val = parseLocaleNumber(row[primaryMetric.idx], usesSemicolon);
      if (val === null) return;
      const label =
        (animalIdx >= 0 && row[animalIdx]) ||
        (testIdx >= 0 && `Test ${row[testIdx]}`) ||
        `Trial ${idx + 1}`;
      figureRows.push({
        id: `anymaze-trial-${idx + 1}`,
        label,
        value: Number(val.toFixed(2)),
      });
    });
  }

  const stem = fileName.replace(/\.[^.]+$/, '');
  const table: NotebookTable = {
    id: `tbl-anymaze-${Date.now()}`,
    number: 1,
    title: `Table 1. ANY-maze Trial Summary (${stem})`,
    caption: `Group and cohort behavioral summary imported from ANY-maze file "${fileName}" (${dataRows.length} trials).`,
    columns: ['Endpoint', 'Overall Mean (SD)', 'Group Breakdown / Notes'],
    rows: tableRows,
    footnote: 'Imported via ConductScience Lab Notebook behavioral CSV migration parser (ANY-maze).',
    updatedAt: new Date().toISOString(),
  };

  const figure: NotebookFigure = {
    ...extractFigureFromText({
      title: `ANY-maze: ${primaryMetric.name}`,
      abstractText: '',
      resultsText: '',
      checklistName: 'ARRIVE 2.0',
      preferredKind: 'bar',
      figureNumber: 1,
    }),
    title: `Figure 1. ${primaryMetric.name}${groups.size > 1 ? ' by Treatment Group' : ' Across Trials'}`,
    xAxisLabel: groups.size > 1 ? 'Treatment group' : 'Animal / Trial',
    yAxisLabel: primaryMetric.name,
    caption: `Summary of ${primaryMetric.name} imported from ANY-maze export "${fileName}". Error bars represent SD where grouped.`,
    rows: figureRows,
  };

  const primaryStats = meanAndSd(primaryMetric.values);
  const summaryMetrics = [
    { label: 'Format', value: 'ANY-maze' },
    { label: 'Trials', value: String(dataRows.length) },
    { label: 'Groups', value: String(Math.max(1, groups.size)) },
    { label: 'Endpoints', value: String(numericCols.length) },
    { label: primaryMetric.name, value: `${formatNum(primaryStats.mean, 2)} +/- ${formatNum(primaryStats.sd, 2)}` },
  ];

  const methodsParagraph = `Wide-format trial metrics were exported from ANY-maze (${fileName}) and imported into ConductScience Lab Notebook (${dataRows.length} trials across ${numericCols.length} behavioral endpoints).`;
  const resultsParagraph = `Across ${dataRows.length} ANY-maze trials, overall ${primaryMetric.name} averaged ${formatNum(primaryStats.mean, 2)} (SD ${formatNum(primaryStats.sd, 2)}).${
    groups.size > 1
      ? ` Group means spanned ${figureRows.map((r) => `${r.label}: ${r.value}`).join(', ')}.`
      : ''
  }`;

  const summaryCsv = matrixToCsv(rawHeaders, dataRows);
  const summaryJson = JSON.stringify(
    {
      format: 'anymaze',
      fileName,
      trialCount: dataRows.length,
      groups: [...groups.keys()],
      headers: rawHeaders,
      rows: dataRows,
      summaryMetrics,
    },
    null,
    2
  );

  return {
    format: 'anymaze',
    formatLabel: 'ANY-maze',
    fileName,
    metadata: {
      Trials: String(dataRows.length),
      Groups: groups.size > 0 ? [...groups.keys()].join(', ') : 'Single cohort',
    },
    headers: rawHeaders,
    rows: dataRows,
    table,
    figure,
    figureRows,
    summaryMetrics,
    methodsParagraph,
    resultsParagraph,
    summaryCsv,
    summaryJson,
  };
}

function parseDeepLabCutCsv(raw: string, fileName: string): BehavioralImportResult {
  const lines = normalizeNewlines(raw)
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 4) {
    throw new Error('DeepLabCut CSV needs 3 header rows (scorer, bodyparts, coords) plus at least one frame row.');
  }

  const delim = detectDelimiter(lines.slice(0, 4));
  const usesSemicolon = delim === ';';
  const scorerRow = splitDelimitedLine(lines[0], delim);
  const bodypartsRow = splitDelimitedLine(lines[1], delim);
  const coordsRow = splitDelimitedLine(lines[2], delim);
  const frameLines = lines.slice(3);

  const scorerName = scorerRow[1] || 'DeepLabCut';

  // Map each bodypart to its (x, y, likelihood) column indexes
  const bodypartMap = new Map<string, { x?: number; y?: number; likelihood?: number }>();
  const bodypartOrder: string[] = [];
  for (let c = 1; c < bodypartsRow.length; c += 1) {
    const bp = (bodypartsRow[c] || '').trim();
    const coord = (coordsRow[c] || '').trim().toLowerCase();
    if (!bp) continue;
    if (!bodypartMap.has(bp)) {
      bodypartMap.set(bp, {});
      bodypartOrder.push(bp);
    }
    const entry = bodypartMap.get(bp)!;
    if (coord === 'x') entry.x = c;
    else if (coord === 'y') entry.y = c;
    else if (coord === 'likelihood') entry.likelihood = c;
  }

  if (bodypartOrder.length === 0) {
    throw new Error('DeepLabCut CSV contains no recognizable bodyparts in row 2.');
  }

  interface BodypartAcc {
    name: string;
    totalFrames: number;
    trackedFrames: number;
    likelihoodSum: number;
    likelihoodCount: number;
    displacementPx: number;
    stepCount: number;
    prevX: number | null;
    prevY: number | null;
  }

  const accs: BodypartAcc[] = bodypartOrder.map((name) => ({
    name,
    totalFrames: 0,
    trackedFrames: 0,
    likelihoodSum: 0,
    likelihoodCount: 0,
    displacementPx: 0,
    stepCount: 0,
    prevX: null,
    prevY: null,
  }));

  for (const line of frameLines) {
    const cells = splitDelimitedLine(line, delim);
    for (const acc of accs) {
      const cols = bodypartMap.get(acc.name)!;
      const x = cols.x !== undefined ? parseLocaleNumber(cells[cols.x], usesSemicolon) : null;
      const y = cols.y !== undefined ? parseLocaleNumber(cells[cols.y], usesSemicolon) : null;
      const lik =
        cols.likelihood !== undefined ? parseLocaleNumber(cells[cols.likelihood], usesSemicolon) : null;

      acc.totalFrames += 1;
      if (lik !== null) {
        acc.likelihoodSum += lik;
        acc.likelihoodCount += 1;
      }
      const isTracked = x !== null && y !== null && (lik === null || lik >= DLC_LIKELIHOOD_THRESHOLD);
      if (isTracked) {
        acc.trackedFrames += 1;
        if (acc.prevX !== null && acc.prevY !== null) {
          acc.displacementPx += Math.hypot(x - acc.prevX, y - acc.prevY);
          acc.stepCount += 1;
        }
        acc.prevX = x;
        acc.prevY = y;
      } else {
        acc.prevX = null;
        acc.prevY = null;
      }
    }
  }

  const totalFrames = frameLines.length;
  const headers = [
    'Bodypart',
    'Frames',
    'Tracked frames (>=0.6)',
    'Tracked fraction (%)',
    'Mean likelihood',
    'Total displacement (px)',
    'Mean speed (px/frame)',
  ];

  const rows: string[][] = accs.map((acc) => {
    const trackedPct = acc.totalFrames > 0 ? (acc.trackedFrames / acc.totalFrames) * 100 : 0;
    const meanLik = acc.likelihoodCount > 0 ? acc.likelihoodSum / acc.likelihoodCount : 0;
    const meanSpeed = acc.stepCount > 0 ? acc.displacementPx / acc.stepCount : 0;
    return [
      acc.name,
      String(acc.totalFrames),
      String(acc.trackedFrames),
      formatNum(trackedPct, 1),
      formatNum(meanLik, 3),
      formatNum(acc.displacementPx, 2),
      formatNum(meanSpeed, 3),
    ];
  });

  const overallTrackedPct =
    accs.length > 0
      ? accs.reduce((sum, a) => sum + (a.totalFrames > 0 ? (a.trackedFrames / a.totalFrames) * 100 : 0), 0) /
        accs.length
      : 0;
  const leadBodypart = accs[0];
  const leadSpeed = leadBodypart && leadBodypart.stepCount > 0 ? leadBodypart.displacementPx / leadBodypart.stepCount : 0;

  const tableRows: string[][] = [
    ['Detected export format', 'DeepLabCut', `Scorer: ${scorerName}`],
    ['Frames analyzed, n', String(totalFrames), `${accs.length} bodyparts, likelihood threshold >= ${DLC_LIKELIHOOD_THRESHOLD}`],
    ['Mean tracked fraction', `${formatNum(overallTrackedPct, 1)}%`, 'Across all keypoints'],
    ...accs.map((acc) => {
      const pct = acc.totalFrames > 0 ? (acc.trackedFrames / acc.totalFrames) * 100 : 0;
      const speed = acc.stepCount > 0 ? acc.displacementPx / acc.stepCount : 0;
      return [
        `Bodypart: ${acc.name}`,
        `${formatNum(acc.displacementPx, 1)} px (${formatNum(speed, 2)} px/frame)`,
        `${formatNum(pct, 1)}% tracked (${acc.trackedFrames}/${acc.totalFrames} frames)`,
      ];
    }),
  ];

  const figureRows: FigureDataRow[] = accs.map((acc, i) => {
    const pct = acc.totalFrames > 0 ? (acc.trackedFrames / acc.totalFrames) * 100 : 0;
    return {
      id: `dlc-bp-${i + 1}`,
      label: acc.name,
      value: Number(acc.displacementPx.toFixed(1)),
      note: `${formatNum(pct, 1)}% tracked`,
    };
  });

  const stem = fileName.replace(/\.[^.]+$/, '');
  const table: NotebookTable = {
    id: `tbl-dlc-${Date.now()}`,
    number: 1,
    title: `Table 1. DeepLabCut Keypoint Summary (${stem})`,
    caption: `Per-bodypart tracking quality (likelihood >= ${DLC_LIKELIHOOD_THRESHOLD}) and cumulative displacement imported from "${fileName}".`,
    columns: ['Keypoint / Metric', 'Displacement / Speed', 'Tracking Quality'],
    rows: tableRows,
    footnote: `Likelihood threshold set to >= ${DLC_LIKELIHOOD_THRESHOLD} per DeepLabCut quality filtering convention.`,
    updatedAt: new Date().toISOString(),
  };

  const figure: NotebookFigure = {
    ...extractFigureFromText({
      title: `DeepLabCut Displacement: ${stem}`,
      abstractText: '',
      resultsText: '',
      checklistName: 'ARRIVE 2.0',
      preferredKind: 'bar',
      figureNumber: 1,
    }),
    title: `Figure 1. Bodypart Displacement (px) from ${stem}`,
    xAxisLabel: 'Bodypart',
    yAxisLabel: 'Total displacement (px)',
    caption: `Cumulative frame-to-frame Euclidean displacement for keypoints meeting likelihood >= ${DLC_LIKELIHOOD_THRESHOLD} (${totalFrames} frames, scorer ${scorerName}).`,
    rows: figureRows,
  };

  const summaryMetrics = [
    { label: 'Format', value: 'DeepLabCut' },
    { label: 'Frames', value: totalFrames.toLocaleString() },
    { label: 'Bodyparts', value: String(accs.length) },
    { label: 'Tracked (>=0.6)', value: `${formatNum(overallTrackedPct, 1)}%` },
    { label: `${leadBodypart?.name || 'Lead'} speed`, value: `${formatNum(leadSpeed, 2)} px/frame` },
  ];

  const methodsParagraph = `Pose coordinates were exported from DeepLabCut (scorer: ${scorerName}; file: ${fileName}) and imported into ConductScience Lab Notebook. Keypoint frames with likelihood >= ${DLC_LIKELIHOOD_THRESHOLD} were retained to compute frame-to-frame Euclidean displacement and speed.`;
  const resultsParagraph = `Across ${totalFrames} frames and ${accs.length} bodyparts, mean tracked fraction at likelihood >= ${DLC_LIKELIHOOD_THRESHOLD} was ${formatNum(overallTrackedPct, 1)}%.${
    leadBodypart
      ? ` ${leadBodypart.name} traveled ${formatNum(leadBodypart.displacementPx, 1)} px (${formatNum(leadSpeed, 2)} px/frame).`
      : ''
  }`;

  const summaryCsv = matrixToCsv(headers, rows);
  const summaryJson = JSON.stringify(
    {
      format: 'deeplabcut',
      fileName,
      scorer: scorerName,
      likelihoodThreshold: DLC_LIKELIHOOD_THRESHOLD,
      frameCount: totalFrames,
      headers,
      rows,
      summaryMetrics,
    },
    null,
    2
  );

  return {
    format: 'deeplabcut',
    formatLabel: 'DeepLabCut',
    fileName,
    metadata: {
      Scorer: scorerName,
      Frames: String(totalFrames),
      Bodyparts: bodypartOrder.join(', '),
    },
    headers,
    rows,
    table,
    figure,
    figureRows,
    summaryMetrics,
    methodsParagraph,
    resultsParagraph,
    summaryCsv,
    summaryJson,
  };
}

/**
 * Parses an EthoVision XT, ANY-maze, or DeepLabCut CSV/TSV into normalized behavioral matrices,
 * Table 1, Figure Studio rows, and downloadable summaries.
 */
export function parseBehavioralCsv(raw: string, fileName = 'behavioral-export.csv'): BehavioralImportResult {
  const format = detectBehavioralCsvFormat(raw);
  if (format === 'ethovision') return parseEthoVisionCsv(raw, fileName);
  if (format === 'anymaze') return parseAnyMazeCsv(raw, fileName);
  if (format === 'deeplabcut') return parseDeepLabCutCsv(raw, fileName);
  throw new Error(
    'Unrecognized behavioral export format. Supported formats: EthoVision XT, ANY-maze, and DeepLabCut 3-row CSV.'
  );
}

/**
 * Converts a parsed behavioral import result into a ready-to-open `NotebookDocument`
 * with ARRIVE 2.0 checklist, Table 1, Figure 1, and starter Methods/Results prose.
 */
export function buildNotebookDocumentFromBehavioralImport(
  result: BehavioralImportResult,
  opts?: { defaultAuthor?: string; isSignedIn?: boolean }
): NotebookDocument {
  const stem = result.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Behavioral Study';
  const doc = buildDocumentFromSeed({
    source: 'blank',
    posterCode: '',
    title: `${result.formatLabel} Import: ${stem}`,
    track: `${result.formatLabel} Migration`,
    authors: opts?.defaultAuthor || '',
    school: '',
    checklistName: 'ARRIVE 2.0',
    checklistFocus: [],
    journalSlug: 'conductscience-journal',
    doi: '',
    claimToken: '',
    background: '',
    methods: result.methodsParagraph,
    results: result.resultsParagraph,
    conclusions: '',
    structuredAbstract: `${result.methodsParagraph} ${result.resultsParagraph}`,
    question: '',
    specialty: 'Behavioral Neuroscience',
    datasetName: result.fileName,
    isSignedIn: Boolean(opts?.isSignedIn),
  });
  doc.id = `migrate-${result.format}-${Date.now()}`;
  doc.tables = [result.table];
  doc.figures = [result.figure];
  doc.format = 'original-research';
  doc.writerPieceType = 'original-research';
  return doc;
}

export const SAMPLE_BEHAVIORAL_FIXTURES: Record<
  DetectedBehavioralFormat,
  { fileName: string; label: string; csv: string }
> = {
  ethovision: {
    fileName: 'epm-cohort-b-trial-04.csv',
    label: 'EthoVision XT sample',
    csv: [
      'Number of header lines:;9',
      'Experiment;Elevated Plus Maze Cohort B',
      'Trial name;Trial 04 - Mouse B4',
      'Arena name;EPM Arena 1',
      'Subject name;Mouse B4',
      'Recording date;2026-12-10',
      'Sample rate;10',
      'Trial time;X center;Y center;Distance moved;Velocity;In zone(Open arm);In zone(Closed arm)',
      's;cm;cm;cm;cm/s;-;-',
      '0,0;0,0;0,0;0,0;0,0;1;0',
      '0,5;2,5;0,4;2,53;5,06;1;0',
      '1,0;5,1;0,8;2,63;5,26;1;0',
      '1,5;4,8;2,0;1,24;2,48;0;1',
      '2,0;4,5;4,6;2,62;5,24;0;1',
      '2,5;4,2;6,8;2,22;4,44;0;1',
      '3,0;3,9;3,4;3,41;6,82;1;0',
      '3,5;1,8;1,2;3,04;6,08;1;0',
    ].join('\n'),
  },
  anymaze: {
    fileName: 'anymaze-epm-results.csv',
    label: 'ANY-maze sample',
    csv: [
      'Test,Animal,Treatment,Total distance (m),Mean speed (m/s),Time in open arms (s),Entries to open arms,Time in closed arms (s)',
      '1,M01,Vehicle,14.2,0.047,68.4,7,189.2',
      '2,M02,Vehicle,13.6,0.045,62.1,6,196.8',
      '3,M03,Vehicle,15.1,0.050,74.0,8,181.5',
      '4,M04,Diazepam 1mg/kg,16.4,0.055,134.8,14,126.4',
      '5,M05,Diazepam 1mg/kg,15.9,0.053,128.5,13,131.0',
      '6,M06,Diazepam 1mg/kg,17.2,0.057,142.3,15,118.9',
    ].join('\n'),
  },
  deeplabcut: {
    fileName: 'openfield_DLC_resnet50_epmDec10.csv',
    label: 'DeepLabCut sample',
    csv: [
      'scorer,DLC_resnet50_OpenFieldDec10,DLC_resnet50_OpenFieldDec10,DLC_resnet50_OpenFieldDec10,DLC_resnet50_OpenFieldDec10,DLC_resnet50_OpenFieldDec10,DLC_resnet50_OpenFieldDec10',
      'bodyparts,nose,nose,nose,tailbase,tailbase,tailbase',
      'coords,x,y,likelihood,x,y,likelihood',
      '0,120.4,210.2,0.98,100.1,205.0,0.96',
      '1,124.8,212.6,0.97,103.5,206.8,0.95',
      '2,131.2,216.0,0.95,108.9,209.4,0.92',
      '3,139.0,219.5,0.42,115.2,212.1,0.89',
      '4,142.6,221.4,0.94,120.4,214.8,0.94',
      '5,149.1,226.2,0.96,126.0,218.2,0.93',
    ].join('\n'),
  },
};
