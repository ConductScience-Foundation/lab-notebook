/**
 * ConductViz Visual Recommendation, Data Autofit & Micro-Visual Preview Engine
 *
 * Powers the Google Docs-style Inline Figure Box and Ranked Visual Ribbon:
 * 1. Extracts structured rows from highlighted manuscript prose, pasted numbers/CSV, or NotebookTables.
 * 2. Autofits the author's real data into all 13 ConductViz visual kernels.
 * 3. Scores and ranks visuals by statistical and communicative effectiveness for the detected data shape.
 * 4. Renders crisp, real-data-driven SVG micro-previews (176x96) so figure pickers always show
 *    live pre-visualized charts with their names rather than a text-only laundry list.
 */

import {
  FIGURE_PALETTE_LIST,
  getJournalFigurePreset,
  parseCsvToFigureRows,
  type FigureDataRow,
  type FigureKind,
  type FigurePaletteId,
  type JournalPresetId,
  type PrismaFlowData,
} from '@/components/labNotebook/figureEngine';
import type { NotebookTable } from '@/components/labNotebook/tableEngine';
import {
  compileRawDatasetToFigure,
  inspectRawMatrix,
  projectRowsAcrossChartKind,
  wilsonProportionCiPct,
  type RawDatasetInspection,
} from './figureDataCompiler';

export interface VisualCatalogEntry {
  kind: FigureKind;
  label: string;
  shortTitle: string;
  pro?: boolean;
}

export const VISUAL_CATALOG: VisualCatalogEntry[] = [
  { kind: 'forest', label: 'Forest (95% CI)', shortTitle: 'Forest (95% CI)' },
  { kind: 'raincloud', label: 'Raincloud (violin + IQR)', shortTitle: 'Raincloud (violin + IQR)' },
  { kind: 'beeswarm', label: 'Beeswarm + IQR', shortTitle: 'Beeswarm + IQR' },
  { kind: 'bar', label: 'Bar + 95% CI', shortTitle: 'Bar + 95% CI' },
  { kind: 'line', label: 'Line + CI band', shortTitle: 'Line + CI band' },
  { kind: 'slopegraph', label: 'Slopegraph (Paired)', shortTitle: 'Slopegraph (Paired)' },
  { kind: 'scatter', label: 'Scatter + R²', shortTitle: 'Scatter + R²' },
  { kind: 'volcano', label: 'Volcano (log2FC vs P)', shortTitle: 'Volcano (DE)', pro: true },
  { kind: 'heatmap', label: 'Heatmap Matrix', shortTitle: 'Heatmap Matrix', pro: true },
  { kind: 'ridge', label: 'Ridge / Joyplot KDE', shortTitle: 'Ridge Density', pro: true },
  { kind: 'facet', label: 'Faceted Small Multiples', shortTitle: 'Small Multiples', pro: true },
  { kind: 'grammar', label: 'Grammar Spec (Custom)', shortTitle: 'Grammar Spec', pro: true },
  { kind: 'km', label: 'Kaplan-Meier + At-Risk', shortTitle: 'Kaplan-Meier + At-Risk', pro: true },
  { kind: 'roc', label: 'ROC / AUC', shortTitle: 'ROC / AUC', pro: true },
  { kind: 'dca', label: 'Decision Curve (DCA)', shortTitle: 'Decision Curve (DCA)', pro: true },
  { kind: 'prisma', label: 'PRISMA 2020 flow', shortTitle: 'PRISMA 2020 flow' },
  { kind: 'sankey', label: 'Alluvial / Sankey', shortTitle: 'Alluvial / Sankey', pro: true },
  { kind: 'upset', label: 'UpSet Intersections', shortTitle: 'UpSet Intersections', pro: true },
  { kind: 'manhattan', label: 'Manhattan Locus Cloud', shortTitle: 'Manhattan Cloud', pro: true },
  { kind: 'simplex3d', label: '3D Simplex Manifold', shortTitle: '3D Simplex Manifold', pro: true },
  { kind: 'schematic', label: 'Biological Schematic', shortTitle: 'Bio Schematic' },
];

export interface RankedVisualRecommendation {
  kind: FigureKind;
  label: string;
  shortTitle: string;
  pro: boolean;
  rank: number;
  effectivenessScore: number;
  fitTier: 'best' | 'strong' | 'alternative' | 'caution';
  fitLabel: string;
  messageReason: string;
  autofittedRows: FigureDataRow[];
  previewSvg: string;
}

export interface ExtractedSelectionDataset {
  rows: FigureDataRow[];
  suggestedKind: FigureKind;
  hasRealNumbers: boolean;
  inferredNullLine: number;
  summary: string;
  rawMatrix?: {
    headers: string[];
    rows: string[][];
    inspection: RawDatasetInspection;
  };
}

function parseNum(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[,%$]/g, '').replace(/^\+/, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Extracts plot-ready quantitative rows from any highlighted manuscript passage,
 * pasted CSV/TSV/Markdown table, compositional simplex triples, effect + 95% CI sentences,
 * proportions k/N (P%), or named number pairs.
 */
export function extractDataRowsFromSelectedText(selectedText: string): ExtractedSelectionDataset {
  const trimmed = selectedText.trim();
  if (!trimmed) {
    return {
      rows: [],
      suggestedKind: 'forest',
      hasRealNumbers: false,
      inferredNullLine: 0,
      summary: 'No text selected yet.',
    };
  }

  // 1. Check if selection is a multi-line CSV / TSV / Markdown pipe table
  const rawLines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => Boolean(l) && !/^\|?[\s:-]+\|[\s|:-]*$/.test(l));

  if (rawLines.length >= 2) {
    const delimiter = rawLines[0].includes('|')
      ? '|'
      : rawLines[0].includes('\t')
        ? '\t'
        : rawLines[0].includes(',')
          ? ','
          : null;
    if (delimiter) {
      const matrix = rawLines
        .map((line) => {
          const stripped = delimiter === '|' ? line.replace(/^\||\|$/g, '') : line;
          return stripped.split(delimiter).map((c) => c.replace(/^"|"$/g, '').trim());
        })
        .filter((cols) => cols.length >= 2);

      if (matrix.length >= 2) {
        const headerWords = matrix[0].every((c) => parseNum(c) === null);
        if (headerWords && (matrix.length >= 5 || matrix[0].length >= 3)) {
          const headers = matrix[0];
          const bodyRows = matrix.slice(1);
          const inspection = inspectRawMatrix(headers, bodyRows);
          const compiled = compileRawDatasetToFigure({
            datasetName: 'Selected table',
            headers: inspection.headers,
            rows: bodyRows,
            kind: inspection.suggestedKind,
            presetId: 'conductscience-journal',
            figureNumber: 1,
            groupCol: inspection.defaultGroupCol,
            yCol: inspection.defaultYCol,
            xCol: inspection.defaultXCol,
            eventCol: inspection.defaultEventCol,
            zCol: inspection.defaultZCol,
          });
          if (compiled.figure.rows.length > 0) {
            return {
              rows: compiled.figure.rows,
              suggestedKind: compiled.figure.kind,
              hasRealNumbers: true,
              inferredNullLine: compiled.figure.nullLine,
              summary: compiled.summary,
              rawMatrix: { headers: inspection.headers, rows: bodyRows, inspection },
            };
          }
        }
        const csvRows = parseCsvToFigureRows(trimmed);
        if (csvRows.length >= 2) {
          return {
            rows: csvRows,
            suggestedKind: csvRows.some((r) => r.low !== undefined) ? 'forest' : 'bar',
            hasRealNumbers: true,
            inferredNullLine: 0,
            summary: `Autofitted ${csvRows.length} rows from your pasted table.`,
          };
        }
      }
    }
  }

  // 2. Compositional 3D Simplex triples: "(0.62, 0.24, 0.14)" or "p1=0.62, p2=0.24, p3=0.14"
  const simplexRows: FigureDataRow[] = [];
  const tripleRe =
    /(?:([A-Za-z][A-Za-z0-9\s/-]{1,28})[:\s]+)?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*\)/g;
  let tm: RegExpExecArray | null = tripleRe.exec(trimmed);
  while (tm !== null && simplexRows.length < 16) {
    const a = Number(tm[2]);
    const b = Number(tm[3]);
    const c = Number(tm[4]);
    const sum = a + b + c;
    if (sum > 0 && Math.abs(sum - 1) <= 0.15) {
      simplexRows.push({
        id: `sel-sx-${simplexRows.length + 1}`,
        label: (tm[1] || `Trajectory ${simplexRows.length + 1}`).trim(),
        x: Number((a / sum).toFixed(3)),
        value: Number((b / sum).toFixed(3)),
        value2: Number((c / sum).toFixed(3)),
        highlight: simplexRows.length === 0,
      });
    }
    tm = tripleRe.exec(trimmed);
  }
  if (simplexRows.length >= 2) {
    return {
      rows: simplexRows,
      suggestedKind: 'simplex3d',
      hasRealNumbers: true,
      inferredNullLine: 0,
      summary: `Autofitted ${simplexRows.length} probability simplex triples (p1 + p2 + p3 = 1).`,
    };
  }

  // 3. Effect estimates + 95% CIs: "Attending 0.91 (95% CI, 0.87 to 0.95)" or "OR 2.14 (95% CI 1.40-3.28)"
  const ciRows: FigureDataRow[] = [];
  let ratioCount = 0;
  const ciRe =
    /([A-Za-z][A-Za-z0-9\s/,%-]{1,42}?)[\s:=,(]+(?:(OR|aOR|RR|HR|aHR|MD|SMD|AUROC|AUC)\s*[=:]?\s*)?([-+]?\d+(?:\.\d+)?)%?\s*(?:\(|\[)\s*95%\s*CI[,:\s]+([-+]?\d+(?:\.\d+)?)%?\s*(?:to|–|-|,)\s*([-+]?\d+(?:\.\d+)?)%?/gi;
  let cm: RegExpExecArray | null = ciRe.exec(trimmed);
  while (cm !== null && ciRows.length < 12) {
    const est = Number(cm[3]);
    const lo = Number(cm[4]);
    const hi = Number(cm[5]);
    if (Number.isFinite(est) && Number.isFinite(lo) && Number.isFinite(hi)) {
      const low = Math.min(lo, hi);
      const high = Math.max(lo, hi);
      if (est >= low - 0.5 && est <= high + 0.5) {
        const metric = (cm[2] || '').toUpperCase();
        if (/^(?:OR|AOR|RR|HR|AHR)$/.test(metric)) ratioCount += 1;
        const cleanLabel = cm[1]
          .replace(/^(?:was|were|in|for|across|with|and|vs\.?|versus)\s+/i, '')
          .trim()
          .slice(0, 38);
        ciRows.push({
          id: `sel-ci-${ciRows.length + 1}`,
          label: cleanLabel || `${metric || 'Outcome'} ${ciRows.length + 1}`,
          value: est,
          low,
          high,
          highlight: ciRows.length === 0,
        });
      }
    }
    cm = ciRe.exec(trimmed);
  }
  if (ciRows.length >= 2) {
    const nullLine = ratioCount >= Math.ceil(ciRows.length / 2) ? 1 : 0;
    return {
      rows: ciRows,
      suggestedKind: 'forest',
      hasRealNumbers: true,
      inferredNullLine: nullLine,
      summary: `Extracted ${ciRows.length} effect estimates with 95% confidence intervals from selection.`,
    };
  }

  // 4. Proportions "42/120 (35.0%)" -> exact Wilson 95% CIs
  const propRows: FigureDataRow[] = [];
  const propRe = /([A-Za-z][A-Za-z0-9\s/-]{2,36}?)\s+(\d{1,5})\s*\/\s*(\d{1,6})\s*\(\s*(\d+(?:\.\d+)?)%\s*\)/g;
  let pm: RegExpExecArray | null = propRe.exec(trimmed);
  while (pm !== null && propRows.length < 12) {
    const k = Number(pm[2]);
    const n = Number(pm[3]);
    if (n > 0 && k <= n) {
      const ci = wilsonProportionCiPct(k, n);
      const cleanLabel = pm[1].replace(/^(?:in|for|among|across|and|vs\.?)\s+/i, '').trim();
      propRows.push({
        id: `sel-prop-${propRows.length + 1}`,
        label: `${cleanLabel.slice(0, 30)} (${k}/${n})`,
        value: ci.pct,
        low: ci.low,
        high: ci.high,
        highlight: propRows.length === 0,
      });
    }
    pm = propRe.exec(trimmed);
  }
  if (propRows.length >= 2) {
    return {
      rows: propRows,
      suggestedKind: 'forest',
      hasRealNumbers: true,
      inferredNullLine: 0,
      summary: `Computed Wilson 95% confidence intervals across ${propRows.length} proportions in selection.`,
    };
  }

  // 5. Mean +- SD: "Attending 14.2 +- 3.1" or "14.2 ± 3.1"
  const sdRows: FigureDataRow[] = [];
  const sdRe = /([A-Za-z][A-Za-z0-9\s/-]{2,34}?)[\s:=(]+([-+]?\d+(?:\.\d+)?)\s*(?:±|\+-|\+\/-)\s*(\d+(?:\.\d+)?)/g;
  let sm: RegExpExecArray | null = sdRe.exec(trimmed);
  while (sm !== null && sdRows.length < 12) {
    const mean = Number(sm[2]);
    const sd = Number(sm[3]);
    if (Number.isFinite(mean) && Number.isFinite(sd) && sd > 0) {
      sdRows.push({
        id: `sel-sd-${sdRows.length + 1}`,
        label: sm[1].replace(/^(?:in|for|was|were|and)\s+/i, '').trim().slice(0, 36),
        value: mean,
        low: Number((mean - sd).toFixed(3)),
        high: Number((mean + sd).toFixed(3)),
        highlight: sdRows.length === 0,
      });
    }
    sm = sdRe.exec(trimmed);
  }
  if (sdRows.length >= 2) {
    return {
      rows: sdRows,
      suggestedKind: 'raincloud',
      hasRealNumbers: true,
      inferredNullLine: 0,
      summary: `Extracted ${sdRows.length} group distributions (mean and SD) from selection.`,
    };
  }

  // 6. General labeled numbers: "Attending: 0.91, Resident: 0.78, Student: 0.64" or "Open-arm time was 24.4%"
  const pairRows: FigureDataRow[] = [];
  const pairRe = /([A-Za-z][A-Za-z0-9\s/-]{1,30}?)(?:\s+(?:was|were|reached|of|=|:)|\s*[:=])\s*([-+]?\d+(?:\.\d+)?)%?/gi;
  let gm: RegExpExecArray | null = pairRe.exec(trimmed);
  while (gm !== null && pairRows.length < 12) {
    const rawLbl = gm[1].replace(/^(?:and|while|whereas|vs\.?|versus|in|for)\s+/i, '').trim();
    const val = Number(gm[2]);
    if (
      rawLbl.length >= 2 &&
      Number.isFinite(val) &&
      !/^(?:p|ci|n|df|fig|figure|table|eq|year)$/i.test(rawLbl)
    ) {
      const span = Math.max(0.04, Math.abs(val) * 0.12);
      pairRows.push({
        id: `sel-pair-${pairRows.length + 1}`,
        label: rawLbl.slice(0, 34),
        value: val,
        low: Number((val - span).toFixed(3)),
        high: Number((val + span).toFixed(3)),
        highlight: pairRows.length === 0,
      });
    }
    gm = pairRe.exec(trimmed);
  }
  if (pairRows.length >= 2) {
    const timeLike = pairRows.every((r) => /\b(?:day|week|month|year|hour|min|step|visit|t\d)\b/i.test(r.label));
    return {
      rows: pairRows,
      suggestedKind: timeLike ? 'line' : 'bar',
      hasRealNumbers: true,
      inferredNullLine: 0,
      summary: `Autofitted ${pairRows.length} quantitative values from your selected text.`,
    };
  }

  return {
    rows: [],
    suggestedKind: 'forest',
    hasRealNumbers: false,
    inferredNullLine: 0,
    summary: 'No multi-point numeric values detected in selection; describe the figure you want above or pick a visual template.',
  };
}

/**
 * Extracts quantitative rows directly from a saved `NotebookTable` (`Table 1` or Outcomes table).
 */
export function extractDataRowsFromNotebookTable(table: NotebookTable): {
  rows: FigureDataRow[];
  suggestedKind: FigureKind;
  summary: string;
} {
  const out: FigureDataRow[] = [];
  for (let i = 0; i < table.rows.length && out.length < 14; i += 1) {
    const r = table.rows[i];
    const rowLabel = (r[0] || '').trim();
    if (!rowLabel || /^(?:total\s+records|characteristic|variable|n\b)/i.test(rowLabel)) continue;

    const c1 = (r[1] || '').trim();
    const c2 = (r[2] || '').trim();

    const meanSd1 = c1.match(/^([-+]?\d+(?:\.\d+)?)\s*\(\s*(?:SD\s*)?(\d+(?:\.\d+)?)\s*\)$/i);
    const ciMatch1 = c1.match(/^([-+]?\d+(?:\.\d+)?)%?\s*\(\s*([-+]?\d+(?:\.\d+)?)\s*(?:to|–|-|,)\s*([-+]?\d+(?:\.\d+)?)\s*\)$/i);
    const pctMatch1 = c1.match(/^(\d+)\s*\(\s*(\d+(?:\.\d+)?)%\s*\)$/);
    const num1 = parseNum(c1);
    const num2 = parseNum(c2);

    if (ciMatch1) {
      const v = Number(ciMatch1[1]);
      const lo = Number(ciMatch1[2]);
      const hi = Number(ciMatch1[3]);
      out.push({
        id: `tbl-v-${i + 1}`,
        label: rowLabel.slice(0, 38),
        value: v,
        low: Math.min(lo, hi),
        high: Math.max(lo, hi),
        highlight: out.length === 0,
      });
    } else if (meanSd1) {
      const m = Number(meanSd1[1]);
      const s = Number(meanSd1[2]);
      out.push({
        id: `tbl-v-${i + 1}`,
        label: rowLabel.replace(/,\s*mean\s*\(SD\)/i, '').slice(0, 38),
        value: m,
        low: Number((m - s).toFixed(3)),
        high: Number((m + s).toFixed(3)),
        highlight: out.length === 0,
      });
    } else if (pctMatch1) {
      const pct = Number(pctMatch1[2]);
      out.push({
        id: `tbl-v-${i + 1}`,
        label: rowLabel.replace(/,\s*n\s*\(%\)/i, '').slice(0, 38),
        value: pct,
        low: Math.max(0, Number((pct - 5).toFixed(1))),
        high: Math.min(100, Number((pct + 5).toFixed(1))),
        highlight: out.length === 0,
      });
    } else if (num1 !== null) {
      const span = Math.max(0.25, Math.abs(num1) * 0.12);
      out.push({
        id: `tbl-v-${i + 1}`,
        label: rowLabel.slice(0, 38),
        value: num1,
        ...(num2 !== null ? { value2: num2 } : {}),
        low: Number((num1 - span).toFixed(3)),
        high: Number((num1 + span).toFixed(3)),
        highlight: out.length === 0,
      });
    }
  }

  const hasCi = out.some((r) => r.low !== undefined && r.high !== undefined);
  return {
    rows: out,
    suggestedKind: hasCi ? 'forest' : 'bar',
    summary:
      out.length > 0
        ? `Autofitted ${out.length} rows directly from ${table.title}.`
        : `No numeric cells found in ${table.title} yet.`,
  };
}

/**
 * Renders a razor-sharp `176 x 96` SVG micro-preview plotted directly from the
 * author's autofitted data rows for each `FigureKind`.
 */
export function renderAutofitMicroVisualSvg(params: {
  kind: FigureKind;
  rows: FigureDataRow[];
  presetId?: JournalPresetId;
  paletteId?: FigurePaletteId;
  customAccent?: string;
  customSecondary?: string;
  prisma?: PrismaFlowData;
}): string {
  const { kind, presetId = 'conductscience-journal', paletteId, customAccent, customSecondary, prisma } = params;
  const preset = getJournalFigurePreset(presetId);
  const palOpt = FIGURE_PALETTE_LIST.find((p) => p.id === paletteId && p.id !== 'journal-default');
  const accent = customAccent || palOpt?.colors[0] || preset.accent || '#4F46E5';
  const secondary = customSecondary || palOpt?.colors[1] || preset.secondary || '#E69F00';
  const ink = '#1F2937';
  const muted = '#94A3B8';
  const grid = '#ECEEF2';
  const W = 176;
  const H = 96;

  const safeRows: FigureDataRow[] =
    params.rows.length > 0
      ? params.rows
      : [
          { id: 'd1', label: 'A', value: -6.8, low: -8.6, high: -5.0, x: 0.2, value2: 0.15, highlight: true },
          { id: 'd2', label: 'B', value: -4.1, low: -5.4, high: -2.8, x: 0.5, value2: 0.25 },
          { id: 'd3', label: 'C', value: -2.3, low: -3.2, high: -1.4, x: 0.8, value2: 0.35 },
        ];

  if (kind === 'prisma') {
    const inc = prisma?.includedStudies ?? 12;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <rect x="16" y="10" width="76" height="15" rx="3" fill="#EEF2FF" stroke="${accent}" stroke-width="1.4"/>
      <rect x="16" y="32" width="76" height="15" rx="3" fill="#FFFFFF" stroke="${ink}" stroke-width="1.2"/>
      <rect x="16" y="54" width="76" height="15" rx="3" fill="#FFFFFF" stroke="${ink}" stroke-width="1.2"/>
      <rect x="16" y="75" width="96" height="14" rx="3" fill="#EEF2FF" stroke="${accent}" stroke-width="1.5"/>
      <rect x="112" y="21" width="48" height="13" rx="2.5" fill="#F8FAFC" stroke="${muted}" stroke-width="1.1"/>
      <rect x="112" y="43" width="48" height="13" rx="2.5" fill="#F8FAFC" stroke="${muted}" stroke-width="1.1"/>
      <line x1="54" y1="25" x2="54" y2="32" stroke="${ink}" stroke-width="1.3"/>
      <line x1="54" y1="47" x2="54" y2="54" stroke="${ink}" stroke-width="1.3"/>
      <line x1="54" y1="69" x2="54" y2="75" stroke="${accent}" stroke-width="1.4"/>
      <line x1="92" y1="27" x2="112" y2="27" stroke="${muted}" stroke-width="1.1"/>
      <line x1="92" y1="49" x2="112" y2="49" stroke="${muted}" stroke-width="1.1"/>
      <text x="122" y="85" font-family="Inter, sans-serif" font-size="9.5" font-weight="700" fill="${accent}">n=${inc}</text>
    </svg>`;
  }

  if (kind === 'forest') {
    const sub = safeRows.slice(0, 5);
    const vals = [0];
    sub.forEach((r) => {
      vals.push(r.value, r.low ?? r.value - 1, r.high ?? r.value + 1);
    });
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const pad = (maxV - minV || 2) * 0.12;
    const lo = minV - pad;
    const hi = maxV + pad;
    const xOf = (v: number) => 18 + ((v - lo) / (hi - lo || 1)) * (W - 36);
    const nullX = xOf(0);
    const rowStep = (H - 22) / Math.max(1, sub.length);

    const marks = sub
      .map((r, i) => {
        const y = 14 + i * rowStep + rowStep * 0.45;
        const cx = xOf(r.value);
        const lx = xOf(r.low ?? r.value);
        const hx = xOf(r.high ?? r.value);
        const col = i === 0 || r.highlight ? accent : ink;
        const node =
          i === 0 || r.highlight
            ? `<polygon points="${cx.toFixed(1)},${(y - 4.5).toFixed(1)} ${(cx + 4.5).toFixed(1)},${y.toFixed(1)} ${cx.toFixed(1)},${(y + 4.5).toFixed(1)} ${(cx - 4.5).toFixed(1)},${y.toFixed(1)}" fill="${col}"/>`
            : `<rect x="${(cx - 3).toFixed(1)}" y="${(y - 3).toFixed(1)}" width="6" height="6" rx="1" fill="${col}"/>`;
        return `<line x1="${lx.toFixed(1)}" y1="${y.toFixed(1)}" x2="${hx.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${col}" stroke-width="1.8"/>
          <line x1="${lx.toFixed(1)}" y1="${(y - 2.8).toFixed(1)}" x2="${lx.toFixed(1)}" y2="${(y + 2.8).toFixed(1)}" stroke="${col}" stroke-width="1.3"/>
          <line x1="${hx.toFixed(1)}" y1="${(y - 2.8).toFixed(1)}" x2="${hx.toFixed(1)}" y2="${(y + 2.8).toFixed(1)}" stroke="${col}" stroke-width="1.3"/>
          ${node}`;
      })
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="${nullX.toFixed(1)}" y1="10" x2="${nullX.toFixed(1)}" y2="${H - 12}" stroke="${muted}" stroke-width="1.2" stroke-dasharray="3 2.5"/>
      <line x1="16" y1="${H - 12}" x2="${W - 16}" y2="${H - 12}" stroke="${grid}" stroke-width="1.2"/>
      ${marks}
    </svg>`;
  }

  if (kind === 'raincloud') {
    const sub = safeRows.slice(0, 3);
    const bounds = sub.map((r) => {
      const half = Math.max(0.05, Math.abs(r.value) * 0.16 || 0.5);
      const q1 = r.low !== undefined ? Math.min(r.low, r.value) : r.value - half;
      const q3 = r.high !== undefined ? Math.max(r.high, r.value) : r.value + half;
      const iqr = Math.max(1e-4, q3 - q1 || half);
      return { r, q1, q3, iqr, lo: q1 - 0.55 * iqr, hi: q3 + 0.55 * iqr };
    });
    const minX = Math.min(...bounds.map((b) => b.lo));
    const maxX = Math.max(...bounds.map((b) => b.hi));
    const pad = (maxX - minX || 1) * 0.08;
    const xOf = (v: number) => 16 + ((v - (minX - pad)) / (maxX - minX + 2 * pad || 1)) * (W - 32);
    const cols = [accent, secondary, '#15803D'];
    const stepY = (H - 14) / Math.max(1, bounds.length);

    const shapes = bounds
      .map((b, idx) => {
        const baseY = 20 + idx * stepY + 6;
        const col = cols[idx % cols.length];
        const pts: string[] = [`M ${xOf(b.lo).toFixed(1)},${baseY.toFixed(1)}`];
        for (let s = 0; s <= 12; s += 1) {
          const xv = b.lo + (s / 12) * (b.hi - b.lo);
          const z = (xv - b.r.value) / (b.iqr * 0.65 || 1);
          const dy = Math.exp(-0.5 * z * z) * Math.min(15, stepY * 0.55);
          pts.push(`L ${xOf(xv).toFixed(1)},${(baseY - dy).toFixed(1)}`);
        }
        pts.push(`L ${xOf(b.hi).toFixed(1)},${baseY.toFixed(1)} Z`);
        const dots = [0.22, 0.38, 0.5, 0.64, 0.79]
          .map((f, k) => {
            const dx = xOf(b.lo + f * (b.hi - b.lo));
            return `<circle cx="${dx.toFixed(1)}" cy="${(baseY + 5 + (k % 2) * 3).toFixed(1)}" r="1.7" fill="${col}" fill-opacity="0.8"/>`;
          })
          .join('');
        return `<path d="${pts.join(' ')}" fill="${col}" fill-opacity="0.28" stroke="${col}" stroke-width="1.5"/>
          <rect x="${xOf(b.q1).toFixed(1)}" y="${(baseY - 2).toFixed(1)}" width="${Math.max(4, xOf(b.q3) - xOf(b.q1)).toFixed(1)}" height="4" rx="1" fill="#FFFFFF" stroke="${ink}" stroke-width="1.1"/>
          ${dots}`;
      })
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      ${shapes}
    </svg>`;
  }

  if (kind === 'bar') {
    const sub = safeRows.slice(0, 6);
    const mags = sub.map((r) => Math.abs(r.value));
    const maxV = Math.max(1e-4, ...mags, ...sub.map((r) => Math.abs(r.high ?? r.value))) * 1.15;
    const baseY = H - 14;
    const plotH = H - 28;
    const slotW = (W - 32) / Math.max(1, sub.length);
    const barW = Math.min(22, Math.max(10, slotW * 0.62));
    const bars = sub
      .map((r, i) => {
        const cx = 16 + i * slotW + slotW / 2;
        const bh = Math.max(4, (Math.abs(r.value) / maxV) * plotH);
        const y = baseY - bh;
        const hiH =
          r.high !== undefined
            ? Math.min(plotH + 4, (Math.max(Math.abs(r.value), Math.abs(r.high)) / maxV) * plotH)
            : bh + 5;
        const col = i === 0 || r.highlight ? accent : '#94A3B8';
        return `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${col}" fill-opacity="${i === 0 ? '0.9' : '0.65'}"/>
          <line x1="${cx.toFixed(1)}" y1="${(baseY - hiH).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(y + 3).toFixed(1)}" stroke="${ink}" stroke-width="1.3"/>
          <line x1="${(cx - 3.5).toFixed(1)}" y1="${(baseY - hiH).toFixed(1)}" x2="${(cx + 3.5).toFixed(1)}" y2="${(baseY - hiH).toFixed(1)}" stroke="${ink}" stroke-width="1.3"/>`;
      })
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="14" y1="${baseY}" x2="${W - 14}" y2="${baseY}" stroke="${ink}" stroke-width="1.2"/>
      ${bars}
    </svg>`;
  }

  if (kind === 'line') {
    const sub = safeRows.slice(0, 8);
    const vals = sub.flatMap((r) => [r.value, r.low ?? r.value, r.high ?? r.value]);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const pad = (maxV - minV || 1) * 0.15;
    const xOf = (i: number) => 18 + (i / Math.max(1, sub.length - 1)) * (W - 36);
    const yOf = (v: number) => H - 14 - ((v - (minV - pad)) / (maxV - minV + 2 * pad || 1)) * (H - 28);
    const upper = sub.map((r, i) => `${xOf(i).toFixed(1)},${yOf(r.high ?? r.value + pad * 0.5).toFixed(1)}`);
    const lower = [...sub]
      .reverse()
      .map((r, revIdx) => {
        const i = sub.length - 1 - revIdx;
        return `${xOf(i).toFixed(1)},${yOf(r.low ?? r.value - pad * 0.5).toFixed(1)}`;
      });
    const linePts = sub.map((r, i) => `${xOf(i).toFixed(1)},${yOf(r.value).toFixed(1)}`).join(' ');
    const dots = sub
      .map((r, i) => `<circle cx="${xOf(i).toFixed(1)}" cy="${yOf(r.value).toFixed(1)}" r="2.6" fill="${accent}"/>`)
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="16" y1="${H - 14}" x2="${W - 16}" y2="${H - 14}" stroke="${grid}" stroke-width="1.2"/>
      <polygon points="${[...upper, ...lower].join(' ')}" fill="${accent}" fill-opacity="0.16"/>
      <polyline fill="none" stroke="${accent}" stroke-width="2.1" points="${linePts}"/>
      ${dots}
    </svg>`;
  }

  if (kind === 'scatter') {
    const sub = safeRows.slice(0, 18);
    const pts = sub.map((r, i) => ({ x: r.x ?? i + 1, y: r.value }));
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const xOf = (v: number) => 20 + ((v - minX) / (maxX - minX || 1)) * (W - 40);
    const yOf = (v: number) => H - 16 - ((v - minY) / (maxY - minY || 1)) * (H - 32);
    const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const num = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
    const den = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0) || 1;
    const slope = num / den;
    const intercept = my - slope * mx;
    const y1 = Math.max(minY, Math.min(maxY, slope * minX + intercept));
    const y2 = Math.max(minY, Math.min(maxY, slope * maxX + intercept));
    const circles = pts
      .map((p, i) => `<circle cx="${xOf(p.x).toFixed(1)}" cy="${yOf(p.y).toFixed(1)}" r="2.8" fill="${i === 0 ? accent : secondary}" fill-opacity="0.85"/>`)
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="16" y1="12" x2="16" y2="${H - 14}" stroke="${muted}" stroke-width="1.1"/>
      <line x1="16" y1="${H - 14}" x2="${W - 16}" y2="${H - 14}" stroke="${muted}" stroke-width="1.1"/>
      <line x1="${xOf(minX).toFixed(1)}" y1="${yOf(y1).toFixed(1)}" x2="${xOf(maxX).toFixed(1)}" y2="${yOf(y2).toFixed(1)}" stroke="${accent}" stroke-width="1.7" stroke-dasharray="4 2.5"/>
      ${circles}
    </svg>`;
  }

  if (kind === 'km') {
    const sub = safeRows.slice(0, 7);
    const pts = sub.map((r, i) => ({
      t: i / Math.max(1, sub.length - 1),
      s1: r.value >= 0 && r.value <= 1 ? r.value : Math.max(0.18, 1 - i * 0.12),
      s2: r.value2 !== undefined && r.value2 >= 0 && r.value2 <= 1 ? r.value2 : Math.max(0.08, 0.92 - i * 0.16),
    }));
    const xOf = (t: number) => 18 + t * (W - 34);
    const yOf = (s: number) => H - 16 - s * (H - 30);
    const stepPath = (key: 's1' | 's2') => {
      let d = `M ${xOf(pts[0].t).toFixed(1)},${yOf(pts[0][key]).toFixed(1)}`;
      for (let i = 1; i < pts.length; i += 1) {
        d += ` H ${xOf(pts[i].t).toFixed(1)} V ${yOf(pts[i][key]).toFixed(1)}`;
      }
      return d;
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="18" y1="12" x2="18" y2="${H - 16}" stroke="${muted}" stroke-width="1.1"/>
      <line x1="18" y1="${H - 16}" x2="${W - 16}" y2="${H - 16}" stroke="${muted}" stroke-width="1.1"/>
      <path d="${stepPath('s1')}" fill="none" stroke="${accent}" stroke-width="2.1"/>
      <path d="${stepPath('s2')}" fill="none" stroke="${secondary}" stroke-width="1.9" stroke-dasharray="4 2.5"/>
    </svg>`;
  }

  if (kind === 'roc') {
    const rawPts = safeRows
      .map((r, i) => ({
        x: r.x !== undefined && r.x >= 0 && r.x <= 1 ? r.x : i / Math.max(1, safeRows.length - 1),
        y: r.value >= 0 && r.value <= 1 ? r.value : Math.pow(i / Math.max(1, safeRows.length - 1), 0.38),
      }))
      .sort((a, b) => a.x - b.x);
    const pts = [{ x: 0, y: 0 }, ...rawPts, { x: 1, y: 1 }];
    const xOf = (v: number) => 20 + v * (W - 40);
    const yOf = (v: number) => H - 14 - v * (H - 28);
    const poly = pts.map((p) => `${xOf(p.x).toFixed(1)},${yOf(p.y).toFixed(1)}`).join(' ');
    const area = `M ${xOf(0)},${yOf(0)} L ${pts.map((p) => `${xOf(p.x).toFixed(1)},${yOf(p.y).toFixed(1)}`).join(' L ')} L ${xOf(1)},${yOf(0)} Z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <path d="${area}" fill="${accent}" fill-opacity="0.15"/>
      <line x1="${xOf(0)}" y1="${yOf(0)}" x2="${xOf(1)}" y2="${yOf(1)}" stroke="${muted}" stroke-width="1.2" stroke-dasharray="3 3"/>
      <polyline fill="none" stroke="${accent}" stroke-width="2.2" points="${poly}"/>
    </svg>`;
  }

  if (kind === 'dca') {
    const xOf = (t: number) => 18 + t * (W - 36);
    const yOf = (nb: number) => H - 22 - Math.max(-0.08, Math.min(0.45, nb)) * 135;
    const modelPts = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t, i) => {
      const r = safeRows[i];
      const v = r && r.value >= -0.1 && r.value <= 0.6 ? r.value : 0.36 * (1 - t * 0.78);
      return `${xOf(t).toFixed(1)},${yOf(v).toFixed(1)}`;
    });
    const allPts = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => `${xOf(t).toFixed(1)},${yOf(0.34 - t * 0.52).toFixed(1)}`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="18" y1="${yOf(0).toFixed(1)}" x2="${W - 18}" y2="${yOf(0).toFixed(1)}" stroke="${muted}" stroke-width="1.2"/>
      <polyline fill="none" stroke="${secondary}" stroke-width="1.6" stroke-dasharray="3.5 2.5" points="${allPts.join(' ')}"/>
      <polyline fill="none" stroke="${accent}" stroke-width="2.2" points="${modelPts.join(' ')}"/>
    </svg>`;
  }

  if (kind === 'sankey') {
    const sub = safeRows.slice(0, 4);
    const total = sub.reduce((s, r) => s + Math.max(1, Math.abs(r.value)), 0) || 1;
    let yLeft = 14;
    let yRight = 14;
    const cols = [accent, secondary, '#15803D', '#6366F1'];
    const ribbons = sub
      .map((r, i) => {
        const h = Math.max(8, (Math.max(1, Math.abs(r.value)) / total) * (H - 34));
        const y0 = yLeft + h / 2;
        const y1 = yRight + ((i % 2 === 0 ? 1 : -1) * 3) + h / 2;
        yLeft += h + 3;
        yRight += h + 3;
        const col = cols[i % cols.length];
        return `<path d="M 26,${y0.toFixed(1)} C 82,${y0.toFixed(1)} 94,${y1.toFixed(1)} 150,${y1.toFixed(1)}" fill="none" stroke="${col}" stroke-opacity="0.45" stroke-width="${Math.max(4, h * 0.75).toFixed(1)}"/>`;
      })
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      ${ribbons}
      <rect x="18" y="14" width="8" height="${H - 28}" rx="2" fill="${ink}"/>
      <rect x="150" y="14" width="8" height="${H - 28}" rx="2" fill="${accent}"/>
    </svg>`;
  }

  if (kind === 'upset') {
    const sub = safeRows.slice(0, 5);
    const maxV = Math.max(1, ...sub.map((r) => Math.abs(r.value)));
    const slotW = (W - 36) / Math.max(1, sub.length);
    const barsAndMatrix = sub
      .map((r, i) => {
        const cx = 18 + i * slotW + slotW / 2;
        const bh = Math.max(6, (Math.abs(r.value) / maxV) * 38);
        const r1 = i % 2 === 0;
        const r2 = i !== 1;
        const r3 = i >= 2;
        const activeYs = [r1 ? 64 : null, r2 ? 74 : null, r3 ? 84 : null].filter((v): v is number => v !== null);
        const minDot = Math.min(...activeYs);
        const maxDot = Math.max(...activeYs);
        return `<rect x="${(cx - 6).toFixed(1)}" y="${(52 - bh).toFixed(1)}" width="12" height="${bh.toFixed(1)}" rx="1.5" fill="${i === 0 ? accent : ink}"/>
          ${activeYs.length >= 2 ? `<line x1="${cx.toFixed(1)}" y1="${minDot}" x2="${cx.toFixed(1)}" y2="${maxDot}" stroke="${ink}" stroke-width="1.5"/>` : ''}
          <circle cx="${cx.toFixed(1)}" cy="64" r="2.6" fill="${r1 ? accent : grid}"/>
          <circle cx="${cx.toFixed(1)}" cy="74" r="2.6" fill="${r2 ? ink : grid}"/>
          <circle cx="${cx.toFixed(1)}" cy="84" r="2.6" fill="${r3 ? ink : grid}"/>`;
      })
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="16" y1="52" x2="${W - 16}" y2="52" stroke="${muted}" stroke-width="1"/>
      ${barsAndMatrix}
    </svg>`;
  }

  if (kind === 'volcano') {
    const pts = [
      { x: 34, y: 24, c: secondary }, { x: 46, y: 34, c: secondary }, { x: 54, y: 44, c: secondary },
      { x: 78, y: 68, c: '#94A3B8' }, { x: 88, y: 74, c: '#94A3B8' }, { x: 96, y: 66, c: '#94A3B8' },
      { x: 122, y: 42, c: accent }, { x: 134, y: 28, c: accent }, { x: 146, y: 20, c: accent },
    ];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="62" y1="12" x2="62" y2="${H - 14}" stroke="${grid}" stroke-dasharray="3 2"/>
      <line x1="114" y1="12" x2="114" y2="${H - 14}" stroke="${grid}" stroke-dasharray="3 2"/>
      <line x1="16" y1="54" x2="${W - 16}" y2="54" stroke="${grid}" stroke-dasharray="3 2"/>
      ${pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="3.2" fill="${p.c}"/>`).join('')}
      <line x1="16" y1="${H - 14}" x2="${W - 16}" y2="${H - 14}" stroke="${muted}" stroke-width="1"/>
    </svg>`;
  }

  if (kind === 'heatmap') {
    const colors = ['#1D4ED8', '#93C5FD', '#FEF2F2', '#DC2626', '#93C5FD', '#FFFFFF', '#FCA5A5', '#DC2626', '#1D4ED8', '#BFDBFE', '#F87171', '#B91C1C'];
    const rects = colors.map((c, idx) => {
      const r = Math.floor(idx / 4);
      const col = idx % 4;
      return `<rect x="${24 + col * 32}" y="${16 + r * 22}" width="30" height="20" rx="2" fill="${c}" stroke="#FFFFFF" stroke-width="1.2"/>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      ${rects}
    </svg>`;
  }

  if (kind === 'beeswarm') {
    const cols = [42, 88, 134];
    const ys = [62, 46, 30];
    const groups = cols.map((cx, gi) => {
      const cy = ys[gi];
      const col = gi === 2 ? accent : gi === 1 ? secondary : '#64748B';
      const dots = [-8, -4, 0, 4, 8].map((dx, di) => `<circle cx="${cx + dx}" cy="${cy + ((di % 3) - 1) * 6}" r="2.6" fill="${col}" fill-opacity="0.8"/>`).join('');
      return `${dots}<line x1="${cx - 11}" y1="${cy}" x2="${cx + 11}" y2="${cy}" stroke="${ink}" stroke-width="2"/>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="16" y1="${H - 14}" x2="${W - 16}" y2="${H - 14}" stroke="${muted}" stroke-width="1"/>
      ${groups}
    </svg>`;
  }

  if (kind === 'slopegraph') {
    const pairs = [
      { y1: 68, y2: 26, c: accent },
      { y1: 54, y2: 36, c: accent },
      { y1: 40, y2: 52, c: '#94A3B8' },
    ];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="46" y1="14" x2="46" y2="${H - 14}" stroke="${grid}" stroke-width="1.2"/>
      <line x1="130" y1="14" x2="130" y2="${H - 14}" stroke="${grid}" stroke-width="1.2"/>
      ${pairs.map((p) => `<line x1="46" y1="${p.y1}" x2="130" y2="${p.y2}" stroke="${p.c}" stroke-width="2"/><circle cx="46" cy="${p.y1}" r="3" fill="${p.c}"/><circle cx="130" cy="${p.y2}" r="3" fill="${p.c}"/>`).join('')}
    </svg>`;
  }

  if (kind === 'ridge') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <path d="M 22 36 Q 60 12 96 36 Z" fill="${secondary}" fill-opacity="0.32" stroke="${secondary}" stroke-width="1.4"/>
      <path d="M 42 56 Q 88 26 132 56 Z" fill="${accent}" fill-opacity="0.32" stroke="${accent}" stroke-width="1.4"/>
      <path d="M 64 76 Q 112 44 156 76 Z" fill="#0D9488" fill-opacity="0.32" stroke="#0D9488" stroke-width="1.4"/>
    </svg>`;
  }

  if (kind === 'facet') {
    const panels = [0, 1, 2].map((i) => {
      const px = 14 + i * 52;
      return `<rect x="${px}" y="16" width="44" height="10" rx="1.5" fill="#F1F5F9" stroke="${grid}"/>
        <rect x="${px + 6}" y="${58 - i * 6}" width="10" height="${22 + i * 6}" rx="1.5" fill="${accent}"/>
        <rect x="${px + 24}" y="${50 - i * 4}" width="10" height="${30 + i * 4}" rx="1.5" fill="${secondary}"/>
        <line x1="${px}" y1="80" x2="${px + 44}" y2="80" stroke="${muted}" stroke-width="1"/>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      ${panels}
    </svg>`;
  }

  if (kind === 'grammar') {
    const ys = [26, 44, 62, 76];
    const xs = [138, 114, 92, 68];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="36" y1="14" x2="36" y2="84" stroke="${grid}" stroke-width="1.2"/>
      ${ys.map((y, i) => `<line x1="36" y1="${y}" x2="${xs[i]}" y2="${y}" stroke="${i < 2 ? accent : secondary}" stroke-width="2"/><circle cx="${xs[i]}" cy="${y}" r="3.8" fill="${i < 2 ? accent : secondary}"/>`).join('')}
    </svg>`;
  }

  if (kind === 'schematic') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <circle cx="42" cy="48" r="18" fill="#DBEAFE" stroke="${accent}" stroke-width="1.8"/>
      <circle cx="42" cy="48" r="6" fill="${accent}"/>
      <line x1="64" y1="48" x2="108" y2="48" stroke="${ink}" stroke-width="1.8"/>
      <polygon points="108,44 115,48 108,52" fill="${ink}"/>
      <rect x="118" y="30" width="38" height="36" rx="6" fill="#CCFBF1" stroke="#0D9488" stroke-width="1.8"/>
      <path d="M126 48 Q137 36 148 48" fill="none" stroke="#0F766E" stroke-width="1.8"/>
    </svg>`;
  }

  if (kind === 'manhattan') {
    const pts: string[] = [];
    const n = Math.max(18, Math.min(32, safeRows.length * 4));
    for (let i = 0; i < n; i += 1) {
      const src = safeRows[i % safeRows.length];
      const baseMag = Math.abs(src.value) || 2;
      const yVal = (i % 7 === 2 ? Math.max(7.6, baseMag * 1.4) : (baseMag * ((i * 13) % 10)) / 10 + 1.1);
      const px = 16 + (i / (n - 1)) * (W - 32);
      const py = H - 14 - Math.min(1, yVal / 10) * (H - 28);
      const isPeak = yVal >= 7.3;
      const col = isPeak ? '#DC2626' : i % 2 === 0 ? accent : '#64748B';
      pts.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${isPeak ? 3.1 : 2.1}" fill="${col}"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
      <line x1="14" y1="28" x2="${W - 14}" y2="28" stroke="#DC2626" stroke-width="1.1" stroke-dasharray="3 2.5"/>
      <line x1="14" y1="${H - 14}" x2="${W - 14}" y2="${H - 14}" stroke="${muted}" stroke-width="1.1"/>
      ${pts.join('')}
    </svg>`;
  }

  // 3D Probability Simplex (`simplex3d`)
  const vTop = { x: W / 2, y: 12 };
  const vLeft = { x: 28, y: H - 14 };
  const vRight = { x: W - 28, y: H - 14 };
  const cx = (vTop.x + vLeft.x + vRight.x) / 3;
  const cy = (vTop.y + vLeft.y + vRight.y) / 3;
  const simplexDots = safeRows
    .slice(0, 12)
    .map((r, idx) => {
      const a = Math.abs(r.x ?? 0.45);
      const b = Math.abs(r.value ?? 0.35);
      const c = Math.abs(r.value2 ?? 0.2);
      const s = a + b + c || 1;
      const p1 = a / s;
      const p2 = b / s;
      const p3 = c / s;
      const px = p1 * vLeft.x + p2 * vRight.x + p3 * vTop.x;
      const py = p1 * vLeft.y + p2 * vRight.y + p3 * vTop.y;
      return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${idx === 0 ? 3.5 : 2.7}" fill="${idx === 0 ? accent : secondary}" stroke="#FFFFFF" stroke-width="0.9"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <rect width="${W}" height="${H}" rx="6" fill="#FFFFFF"/>
    <polygon points="${vTop.x},${vTop.y} ${vLeft.x},${vLeft.y} ${vRight.x},${vRight.y}" fill="#F8FAFC" stroke="${ink}" stroke-width="1.4"/>
    <line x1="${vTop.x}" y1="${vTop.y}" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${grid}" stroke-width="1.1"/>
    <line x1="${vLeft.x}" y1="${vLeft.y}" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${grid}" stroke-width="1.1"/>
    <line x1="${vRight.x}" y1="${vRight.y}" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${grid}" stroke-width="1.1"/>
    ${simplexDots}
  </svg>`;
}

/**
 * Autofits the author's active dataset into all 13 ConductViz visuals and ranks
 * them from highest to lowest effectiveness for driving home the data's message.
 */
export function rankVisualizationsForData(params: {
  rows: FigureDataRow[];
  currentKind: FigureKind;
  presetId?: JournalPresetId;
  paletteId?: FigurePaletteId;
  customAccent?: string;
  customSecondary?: string;
  prisma?: PrismaFlowData;
  rawDataset?: {
    name: string;
    headers: string[];
    rows: string[][];
    groupCol: number;
    yCol: number;
    xCol: number;
    eventCol: number;
    zCol: number;
    inspection: RawDatasetInspection;
  } | null;
  sourceHintText?: string;
  checklistName?: string;
}): RankedVisualRecommendation[] {
  const {
    rows,
    currentKind,
    presetId = 'conductscience-journal',
    paletteId,
    customAccent,
    customSecondary,
    prisma,
    rawDataset,
    sourceHintText = '',
    checklistName = '',
  } = params;

  const hint = `${sourceHintText} ${checklistName} ${rows.map((r) => r.label).join(' ')}`.toLowerCase();
  const n = rawDataset ? rawDataset.rows.length : rows.length;

  const hasCiBounds =
    rows.length >= 2 &&
    rows.filter((r) => r.low !== undefined && r.high !== undefined && r.high > r.low).length >=
      Math.ceil(rows.length * 0.5);
  const hasNegativeOrCrossesZero =
    rows.some((r) => r.value < 0) ||
    (rows.some((r) => (r.low ?? r.value) < 0) && rows.some((r) => (r.high ?? r.value) > 0));
  const isSimplexData =
    currentKind === 'simplex3d' ||
    /\b(?:simplex|fisher-rao|compositional|ternary|dirichlet)\b/.test(hint) ||
    (rows.length >= 2 &&
      rows.every(
        (r) =>
          r.x !== undefined &&
          r.value2 !== undefined &&
          Math.abs((r.x ?? 0) + r.value + (r.value2 ?? 0) - 1) <= 0.08
      ));
  const isTimeOrdered =
    /\b(?:month|week|day|year|visit|time|follow-up|longitudinal|trajectory)\b/.test(hint) ||
    (rows.length >= 3 &&
      rows.every((r, idx) => r.x !== undefined && (idx === 0 || (r.x ?? 0) >= (rows[idx - 1].x ?? 0))) &&
      !isSimplexData);
  const isSurvivalData =
    currentKind === 'km' ||
    /\b(?:kaplan|survival|hazard|time-to-event|censored|mortality curve)\b/.test(hint) ||
    Boolean(
      rawDataset &&
        rawDataset.eventCol >= 0 &&
        rawDataset.inspection.columns[rawDataset.xCol]?.kind === 'numeric' &&
        /time|month|day|year|surv/i.test(rawDataset.headers[rawDataset.xCol] || '')
    );
  const isRocClassifier =
    currentKind === 'roc' ||
    /\b(?:auroc|auc|roc|sensitivity|specificity|classifier|discrimination)\b/.test(hint) ||
    Boolean(
      rawDataset &&
        rawDataset.eventCol >= 0 &&
        /score|prob|pred|risk|logit/i.test(rawDataset.headers[rawDataset.yCol] || '')
    );
  const isDcaHint =
    currentKind === 'dca' || /\b(?:decision curve|net benefit|threshold probability|dca)\b/.test(hint);
  const isFlowTransition =
    currentKind === 'sankey' ||
    rows.some((r) => r.label.includes('->')) ||
    /\b(?:sankey|alluvial|transition|pathway flow)\b/.test(hint);
  const isSetOverlap =
    currentKind === 'upset' ||
    rows.filter((r) => r.label.includes('+')).length >= 2 ||
    (rawDataset ? rawDataset.inspection.columns.filter((c) => c.kind === 'binary').length >= 3 : false);
  const isHighDimLocus =
    currentKind === 'manhattan' ||
    /\b(?:gwas|snp|chromosome|manhattan|volcano|-log10|bonferroni)\b/.test(hint) ||
    n >= 40;
  const isSystematicReview =
    currentKind === 'prisma' || /\b(?:prisma|systematic review|meta-analysis|records screened)\b/.test(hint);
  const isBivariateContinuous =
    currentKind === 'scatter' ||
    Boolean(
      rawDataset &&
        rawDataset.inspection.columns.filter((c) => c.kind === 'numeric').length >= 2 &&
        n >= 8 &&
        !isSimplexData
    ) ||
    (rows.length >= 5 && rows.every((r) => r.x !== undefined) && !isTimeOrdered && !isSimplexData);

  const scored = VISUAL_CATALOG.map((entry) => {
    const kind = entry.kind;

    // 1. Autofit the author's real data into this visual
    let autofittedRows: FigureDataRow[];
    if (rawDataset && kind !== 'prisma') {
      autofittedRows = compileRawDatasetToFigure({
        datasetName: rawDataset.name,
        headers: rawDataset.headers,
        rows: rawDataset.rows,
        kind,
        presetId,
        figureNumber: 1,
        groupCol: rawDataset.groupCol,
        yCol: rawDataset.yCol,
        xCol: rawDataset.xCol,
        eventCol: rawDataset.eventCol,
        zCol: rawDataset.zCol,
      }).figure.rows;
    } else if (kind === 'prisma') {
      autofittedRows = rows;
    } else {
      autofittedRows = projectRowsAcrossChartKind(rows, currentKind, kind);
    }

    // 2. Score effectiveness (0..100) + plain-language reason why it drives home the message
    let score = 45;
    let messageReason = 'General quantitative comparison across groups';
    let caution = false;

    if (kind === 'forest') {
      score = hasCiBounds ? 96 : hasNegativeOrCrossesZero ? 88 : 78;
      messageReason = hasCiBounds
        ? 'Shows effect sizes, 95% CIs, and null boundary clearly'
        : 'Compares point estimates and uncertainty side by side';
    } else if (kind === 'raincloud') {
      score = rawDataset && n >= 6 ? 95 : hasCiBounds ? 89 : 84;
      messageReason = 'Reveals full distribution shape, median, and IQR';
    } else if (kind === 'bar') {
      if (n > 0 && n < 12 && !rawDataset && hasNegativeOrCrossesZero) {
        score = 52;
        caution = true;
        messageReason = 'Caution on signed deltas: forest or raincloud shows spread better';
      } else if (rawDataset && n < 15) {
        score = 58;
        caution = true;
        messageReason = 'Caution on small n: bars hide individual spread';
      } else {
        score = hasNegativeOrCrossesZero ? 64 : 82;
        messageReason = 'Familiar magnitude comparison with 95% CI whiskers';
      }
    } else if (kind === 'line') {
      score = isTimeOrdered ? 94 : 68;
      messageReason = isTimeOrdered
        ? 'Drives home trajectory and trend across time points'
        : 'Connects ordered milestones with a confidence band';
    } else if (kind === 'scatter') {
      score = isBivariateContinuous ? 93 : 66;
      messageReason = 'Shows pairwise correlation, OLS slope, and outliers';
    } else if (kind === 'km') {
      score = isSurvivalData ? 97 : isTimeOrdered ? 74 : 42;
      messageReason = 'Tracks event-free survival S(t) with numbers at risk';
    } else if (kind === 'roc') {
      score = isRocClassifier ? 97 : 48;
      messageReason = 'Quantifies sensitivity vs false-positive tradeoff (AUC)';
    } else if (kind === 'dca') {
      score = isDcaHint ? 96 : isRocClassifier ? 85 : 40;
      messageReason = 'Shows clinical net benefit over treat-all strategy';
    } else if (kind === 'simplex3d') {
      score = isSimplexData ? 98 : 44;
      messageReason = 'Preserves p1 + p2 + p3 = 1 compositional geometry';
    } else if (kind === 'sankey') {
      score = isFlowTransition ? 95 : 52;
      messageReason = 'Traces cohort transitions and proportional stage flow';
    } else if (kind === 'upset') {
      score = isSetOverlap ? 95 : 46;
      messageReason = 'Compares multi-set intersection sizes cleaner than Venn';
    } else if (kind === 'manhattan') {
      score = isHighDimLocus ? 92 : 38;
      messageReason = 'Pinpoints top -log10(P) signal peaks across features';
    } else if (kind === 'prisma') {
      score = isSystematicReview ? 94 : 41;
      messageReason = 'Maps study identification, screening, and inclusion';
    }

    const previewSvg = renderAutofitMicroVisualSvg({
      kind,
      rows: autofittedRows,
      presetId,
      paletteId,
      customAccent,
      customSecondary,
      prisma,
    });

    return {
      kind,
      label: entry.label,
      shortTitle: entry.shortTitle,
      pro: Boolean(entry.pro),
      rank: 0,
      effectivenessScore: score,
      fitTier: caution
        ? ('caution' as const)
        : score >= 88
          ? ('best' as const)
          : score >= 74
            ? ('strong' as const)
            : ('alternative' as const),
      fitLabel: caution
        ? 'Caution: hides spread'
        : score >= 88
          ? 'Best fit'
          : score >= 74
            ? 'Strong fit'
            : 'Alternative',
      messageReason,
      autofittedRows,
      previewSvg,
    };
  });

  scored.sort((a, b) => b.effectivenessScore - a.effectivenessScore);
  return scored.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    fitLabel:
      idx === 0 && item.fitTier !== 'caution'
        ? 'Recommended #1'
        : idx === 1 && item.effectivenessScore >= 80
          ? 'Ranked #2 · Strong fit'
          : item.fitLabel,
  }));
}
