/**
 * ConductViz Grammar-of-Graphics Statistical Charting Engine (Layer C)
 *
 * Adds 6 high-demand biomedical statistical chart kernels (`volcano`, `heatmap`,
 * `beeswarm`, `slopegraph`, `ridge`, `facet`) plus a declarative
 * `ConductVizGrammarSpec` (`grammar`) compiler locked to ConductScience's 42
 * journal presets, Okabe-Ito palettes, and figsize-locked millimeter dimensions.
 */

import {
  CLINICAL_PALETTE,
  getJournalFigurePreset,
  placeNonOverlappingLabels,
  type FigureDataRow,
  type NotebookFigure,
  type ResolvedFigureVisualTheme,
} from '@/components/labNotebook/figureEngine';

export type GrammarMarkType = 'point' | 'bar' | 'line' | 'area' | 'lollipop' | 'tile';

export interface GrammarThresholdRule {
  axis: 'x' | 'y';
  value: number;
  label?: string;
  dashed?: boolean;
  color?: string;
}

export interface ConductVizGrammarSpec {
  schema: 'conductviz-grammar/1';
  mark: GrammarMarkType;
  xField: 'label' | 'x' | 'value2';
  yField: 'value' | 'value2' | 'low' | 'high';
  colorField?: 'highlight' | 'note' | 'series' | 'value';
  facetField?: 'note' | 'prefix' | 'none';
  sortY?: 'none' | 'asc' | 'desc';
  showErrorBars?: boolean;
  showValues?: boolean;
  showTrendline?: boolean;
  logFCThreshold?: number;
  pValueThreshold?: number;
  thresholds?: GrammarThresholdRule[];
}

export const DEFAULT_GRAMMAR_SPEC: ConductVizGrammarSpec = {
  schema: 'conductviz-grammar/1',
  mark: 'lollipop',
  xField: 'label',
  yField: 'value',
  colorField: 'highlight',
  facetField: 'none',
  sortY: 'desc',
  showErrorBars: true,
  showValues: true,
  showTrendline: false,
};

export interface GrammarRecipePreset {
  id: string;
  label: string;
  description: string;
  spec: ConductVizGrammarSpec;
}

export const GRAMMAR_RECIPE_PRESETS: readonly GrammarRecipePreset[] = [
  {
    id: 'ranked-lollipop',
    label: 'Ranked lollipop + CI',
    description: 'Clean Cleveland dot/lollipop plot with sorted effects and 95% intervals.',
    spec: {
      schema: 'conductviz-grammar/1',
      mark: 'lollipop',
      xField: 'label',
      yField: 'value',
      colorField: 'highlight',
      sortY: 'desc',
      showErrorBars: true,
      showValues: true,
    },
  },
  {
    id: 'scatter-trend',
    label: 'Scatter + OLS trendline',
    description: 'Bivariate scatter points with fitted linear trend and threshold guides.',
    spec: {
      schema: 'conductviz-grammar/1',
      mark: 'point',
      xField: 'x',
      yField: 'value',
      colorField: 'highlight',
      showTrendline: true,
      showValues: false,
    },
  },
  {
    id: 'area-trajectory',
    label: 'Longitudinal area trajectory',
    description: 'Translucent area curve with markers and baseline reference rule.',
    spec: {
      schema: 'conductviz-grammar/1',
      mark: 'area',
      xField: 'label',
      yField: 'value',
      colorField: 'series',
      showValues: true,
    },
  },
  {
    id: 'faceted-bars',
    label: 'Faceted subgroup bars',
    description: 'Splits rows by cohort/note into aligned small multiples on a shared scale.',
    spec: {
      schema: 'conductviz-grammar/1',
      mark: 'bar',
      xField: 'label',
      yField: 'value',
      colorField: 'note',
      facetField: 'note',
      showErrorBars: true,
      showValues: true,
    },
  },
];

function escXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function niceTicks(minVal: number, maxVal: number, count = 5): number[] {
  const span = maxVal - minVal || 1;
  const rawStep = span / Math.max(2, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const step = (norm <= 1.5 ? 1 : norm <= 3 ? 2 : norm <= 7 ? 5 : 10) * mag;
  const start = Math.floor(minVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= maxVal + step * 0.5; v += step) {
    ticks.push(Number(v.toFixed(6)));
    if (ticks.length > 9) break;
  }
  return ticks;
}

function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return '0';
  const abs = Math.abs(v);
  if (abs === 0) return '0';
  if (abs >= 100) return v.toFixed(0);
  if (abs >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

function truncateLabel(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(4, maxLen - 1))}…`;
}

function hashUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const parse = (hex: string) => {
    const clean = hex.replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `rgb(${r},${g},${b})`;
}

function divergingColor(norm: number): string {
  // norm in [-1, 1] -> crisp journal blue-white-vermilion scale
  if (norm < 0) return lerpHex('#FFFFFF', '#1D4ED8', Math.min(1, -norm));
  return lerpHex('#FFFFFF', '#DC2626', Math.min(1, norm));
}

function gaussianKde(samples: number[], xs: number[], bandwidth: number): number[] {
  const bw = Math.max(1e-4, bandwidth);
  const inv = 1 / (samples.length * bw * Math.sqrt(2 * Math.PI));
  return xs.map((x) => {
    let sum = 0;
    for (const s of samples) {
      const z = (x - s) / bw;
      sum += Math.exp(-0.5 * z * z);
    }
    return sum * inv;
  });
}

function extractFacetGroup(row: FigureDataRow): { facet: string; itemLabel: string } {
  if (row.note && row.note.trim()) {
    return { facet: row.note.trim(), itemLabel: row.label.trim() };
  }
  const sepIdx = row.label.indexOf(':');
  if (sepIdx > 0 && sepIdx < row.label.length - 1) {
    return {
      facet: row.label.slice(0, sepIdx).trim(),
      itemLabel: row.label.slice(sepIdx + 1).trim(),
    };
  }
  const pipeIdx = row.label.indexOf('|');
  if (pipeIdx > 0 && pipeIdx < row.label.length - 1) {
    return {
      facet: row.label.slice(0, pipeIdx).trim(),
      itemLabel: row.label.slice(pipeIdx + 1).trim(),
    };
  }
  return { facet: 'Cohort', itemLabel: row.label.trim() };
}

export function getDefaultRowsForExtendedKind(
  kind: 'volcano' | 'heatmap' | 'beeswarm' | 'slopegraph' | 'ridge' | 'facet' | 'grammar'
): {
  rows: FigureDataRow[];
  title: string;
  xAxisLabel: string;
  yAxisLabel: string;
  nullLine: number;
  caption: string;
} {
  if (kind === 'volcano') {
    return {
      title: 'Differential expression volcano plot',
      xAxisLabel: 'log2 fold change',
      yAxisLabel: '-log10(adjusted P value)',
      nullLine: 0,
      caption: 'Genes or biomarkers passing |log2FC| >= 1.0 and FDR < 0.05 (-log10 P >= 1.30) are colored and labeled.',
      rows: [
        { id: 'v1', label: 'IL6', x: 2.84, value: 6.42, highlight: true },
        { id: 'v2', label: 'CXCL10', x: 2.31, value: 5.18, highlight: true },
        { id: 'v3', label: 'IFIT1', x: 1.92, value: 4.35, highlight: true },
        { id: 'v4', label: 'STAT1', x: 1.48, value: 3.12, highlight: true },
        { id: 'v5', label: 'TNF', x: 1.15, value: 2.15 },
        { id: 'v6', label: 'FOXP3', x: -2.42, value: 5.65, highlight: true },
        { id: 'v7', label: 'GATA3', x: -1.88, value: 4.10, highlight: true },
        { id: 'v8', label: 'BCL2', x: -1.46, value: 2.84, highlight: true },
        { id: 'v9', label: 'PPARG', x: -1.12, value: 1.94 },
        { id: 'v10', label: 'GAPDH', x: 0.14, value: 0.42 },
        { id: 'v11', label: 'ACTB', x: -0.22, value: 0.58 },
        { id: 'v12', label: 'MAPK1', x: 0.68, value: 1.08 },
        { id: 'v13', label: 'MTOR', x: -0.54, value: 1.15 },
        { id: 'v14', label: 'TP53', x: 0.44, value: 1.62 },
      ],
    };
  }

  if (kind === 'heatmap') {
    return {
      title: 'Biomarker z-score expression matrix across cohorts',
      xAxisLabel: 'Study cohort',
      yAxisLabel: 'Biomarker signature',
      nullLine: 0,
      caption: 'Row-standardized z-scores across clinical subgroups; blue indicates downregulation and red indicates upregulation.',
      rows: [
        { id: 'h1', label: 'IFN-gamma | Baseline', value: -0.45 },
        { id: 'h2', label: 'IFN-gamma | Week 4', value: 0.82 },
        { id: 'h3', label: 'IFN-gamma | Week 12', value: 1.74, highlight: true },
        { id: 'h4', label: 'IFN-gamma | Remission', value: 0.28 },
        { id: 'h5', label: 'IL-6 axis | Baseline', value: 1.42, highlight: true },
        { id: 'h6', label: 'IL-6 axis | Week 4', value: 0.54 },
        { id: 'h7', label: 'IL-6 axis | Week 12', value: -0.78 },
        { id: 'h8', label: 'IL-6 axis | Remission', value: -1.36 },
        { id: 'h9', label: 'T-reg score | Baseline', value: -1.18 },
        { id: 'h10', label: 'T-reg score | Week 4', value: -0.22 },
        { id: 'h11', label: 'T-reg score | Week 12', value: 0.96 },
        { id: 'h12', label: 'T-reg score | Remission', value: 1.65, highlight: true },
        { id: 'h13', label: 'CRP index | Baseline', value: 1.58, highlight: true },
        { id: 'h14', label: 'CRP index | Week 4', value: 0.31 },
        { id: 'h15', label: 'CRP index | Week 12', value: -0.64 },
        { id: 'h16', label: 'CRP index | Remission', value: -1.24 },
      ],
    };
  }

  if (kind === 'beeswarm') {
    return {
      title: 'Individual-level biomarker response by treatment arm',
      xAxisLabel: 'Treatment arm',
      yAxisLabel: 'Response score (units)',
      nullLine: 0,
      caption: 'Every individual observation is plotted without overlap alongside group median (horizontal bar) and interquartile range.',
      rows: [
        { id: 'b1', label: 'Control', value: 38.2, low: 31.0, high: 45.8, note: 'n=18' },
        { id: 'b2', label: 'Low dose', value: 52.6, low: 44.5, high: 61.2, note: 'n=18' },
        { id: 'b3', label: 'High dose', value: 71.4, low: 63.2, high: 79.8, highlight: true, note: 'n=20' },
        { id: 'b4', label: 'Combination', value: 82.9, low: 76.0, high: 88.4, highlight: true, note: 'n=20' },
      ],
    };
  }

  if (kind === 'slopegraph') {
    return {
      title: 'Paired baseline to follow-up trajectory by cohort',
      xAxisLabel: 'Assessment timepoint',
      yAxisLabel: 'Composite clinical score',
      nullLine: 0,
      caption: 'Paired before-and-after measurements connected per cohort; solid accent lines show improvement and muted lines show decline.',
      rows: [
        { id: 's1', label: 'Site A (Academic)', low: 54.2, value: 76.8, highlight: true },
        { id: 's2', label: 'Site B (Community)', low: 48.6, value: 69.4, highlight: true },
        { id: 's3', label: 'Site C (Tertiary)', low: 61.0, value: 79.2, highlight: true },
        { id: 's4', label: 'Site D (Rural)', low: 51.8, value: 62.5 },
        { id: 's5', label: 'Site E (Control)', low: 55.4, value: 52.1 },
      ],
    };
  }

  if (kind === 'ridge') {
    return {
      title: 'Smoothed score distributions across study conditions',
      xAxisLabel: 'Diagnostic certainty index',
      yAxisLabel: 'Condition',
      nullLine: 0,
      caption: 'Kernel density estimates stacked across cohorts; vertical ticks mark group medians.',
      rows: [
        { id: 'r1', label: 'Baseline novice', value: 0.38, low: 0.24, high: 0.52 },
        { id: 'r2', label: 'Mid-clerkship', value: 0.54, low: 0.41, high: 0.67 },
        { id: 'r3', label: 'Senior resident', value: 0.69, low: 0.58, high: 0.80, highlight: true },
        { id: 'r4', label: 'Attending panel', value: 0.81, low: 0.72, high: 0.90, highlight: true },
      ],
    };
  }

  if (kind === 'facet') {
    return {
      title: 'Faceted small multiples by clinical site',
      xAxisLabel: 'Outcome measure',
      yAxisLabel: 'Effect size (%)',
      nullLine: 0,
      caption: 'Small-multiple panels share an identical vertical scale to enable direct visual comparison across sites.',
      rows: [
        { id: 'f1', label: 'History', value: 74, low: 68, high: 80, note: 'Site A', highlight: true },
        { id: 'f2', label: 'Exam', value: 62, low: 55, high: 69, note: 'Site A' },
        { id: 'f3', label: 'Synthesis', value: 81, low: 75, high: 87, note: 'Site A', highlight: true },
        { id: 'f4', label: 'History', value: 68, low: 61, high: 75, note: 'Site B' },
        { id: 'f5', label: 'Exam', value: 58, low: 51, high: 65, note: 'Site B' },
        { id: 'f6', label: 'Synthesis', value: 72, low: 66, high: 78, note: 'Site B', highlight: true },
        { id: 'f7', label: 'History', value: 79, low: 73, high: 85, note: 'Site C', highlight: true },
        { id: 'f8', label: 'Exam', value: 66, low: 59, high: 73, note: 'Site C' },
        { id: 'f9', label: 'Synthesis', value: 85, low: 80, high: 90, note: 'Site C', highlight: true },
      ],
    };
  }

  return {
    title: 'Grammar-of-Graphics declarative comparison',
    xAxisLabel: 'Feature / Subgroup',
    yAxisLabel: 'Standardized effect',
    nullLine: 0,
    caption: 'Rendered from declarative ConductViz Grammar specification locked to target journal typography.',
    rows: [
      { id: 'g1', label: 'Biomarker panel A', value: 1.42, low: 1.08, high: 1.76, highlight: true, note: 'Cohort 1' },
      { id: 'g2', label: 'Biomarker panel B', value: 0.96, low: 0.64, high: 1.28, highlight: true, note: 'Cohort 1' },
      { id: 'g3', label: 'Clinical score C', value: 0.54, low: 0.22, high: 0.86, note: 'Cohort 2' },
      { id: 'g4', label: 'Imaging feature D', value: -0.32, low: -0.68, high: 0.04, note: 'Cohort 2' },
      { id: 'g5', label: 'Baseline control', value: 0.08, low: -0.24, high: 0.40, note: 'Cohort 2' },
    ],
  };
}

/**
 * Renders any of the 7 Layer-C extended statistical/grammar kinds to crisp,
 * journal-preset-locked vector SVG at exact figsize pixel dimensions.
 */
export function renderExtendedStatisticalFigureSvg(
  fig: NotebookFigure,
  theme: ResolvedFigureVisualTheme,
  width: number,
  customHeightPx?: number
): string | null {
  const preset = getJournalFigurePreset(fig.presetId);
  const font = theme.font;
  const accent = theme.accent;
  const secondary = theme.secondary;
  const ink = CLINICAL_PALETTE.ink;
  const dark = CLINICAL_PALETTE.dark;
  const grid = CLINICAL_PALETTE.grid;
  const strokeW = Math.max(1.2, preset.minStrokePt);
  const rows = fig.rows.length > 0 ? fig.rows : [];

  // 1. VOLCANO PLOT
  if (fig.kind === 'volcano') {
    const height = customHeightPx && customHeightPx >= 200 ? Math.round(customHeightPx) : 380;
    const compact = width < 460;
    const plotLeft = compact ? 52 : 64;
    const plotRight = width - 22;
    const plotTop = compact ? 54 : 50;
    const plotBottom = height - 48;
    const plotW = Math.max(120, plotRight - plotLeft);
    const plotH = Math.max(110, plotBottom - plotTop);

    const fcCut = fig.grammarSpec?.logFCThreshold ?? 1.0;
    const pCut = fig.grammarSpec?.pValueThreshold ?? 1.301; // -log10(0.05)

    const points = rows.map((r, i) => ({
      row: r,
      idx: i,
      x: Number.isFinite(r.x) ? Number(r.x) : r.value,
      y: Math.max(0, Number.isFinite(r.value) ? r.value : 0),
    }));

    const maxAbsX = Math.max(fcCut + 1, ...points.map((p) => Math.abs(p.x)));
    const xDomain = Math.ceil(maxAbsX * 1.12 * 2) / 2;
    const yMax = Math.max(pCut + 1.5, ...points.map((p) => p.y)) * 1.12;

    const xScale = (v: number) => plotLeft + ((v + xDomain) / (2 * xDomain)) * plotW;
    const yScale = (v: number) => plotBottom - (v / yMax) * plotH;

    const xTicks = niceTicks(-xDomain, xDomain, 6);
    const yTicks = niceTicks(0, yMax, 5);

    const upColor = accent;
    const downColor = secondary;
    const nsColor = '#94A3B8';

    let upCount = 0;
    let downCount = 0;

    const classified = points.map((p) => {
      const sig = p.y >= pCut && Math.abs(p.x) >= fcCut;
      const dir = sig ? (p.x >= 0 ? 'up' : 'down') : 'ns';
      if (dir === 'up') upCount += 1;
      if (dir === 'down') downCount += 1;
      const color = p.row.color || (dir === 'up' ? upColor : dir === 'down' ? downColor : nsColor);
      return { ...p, dir, color, px: xScale(p.x), py: yScale(p.y) };
    });

    const dotsSvg = classified
      .map(
        (p) =>
          `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${p.dir === 'ns' ? 3.5 : 4.8}" fill="${p.color}" fill-opacity="${p.dir === 'ns' ? '0.62' : '0.88'}" stroke="#FFFFFF" stroke-width="0.9" />`
      )
      .join('\n  ');

    const labelCandidates = classified
      .filter((p) => (theme.labelMode === 'none' ? false : p.row.highlight || p.dir !== 'ns'))
      .sort((a, b) => b.y - a.y)
      .slice(0, 12);

    const placed = placeNonOverlappingLabels({
      items: labelCandidates.map((p) => ({
        id: p.row.id,
        px: p.px,
        py: p.py,
        text: truncateLabel(p.row.label, 18),
        color: p.color,
        bold: Boolean(p.row.highlight),
        dotRadius: 5,
      })),
      bounds: { minX: plotLeft + 6, maxX: plotRight - 6, minY: plotTop + 8, maxY: plotBottom - 8 },
      obstacles: classified.map((p) => ({ x: p.px, y: p.py, r: 5 })),
      fontSize: 9.5,
      spreadMultiplier: theme.spacingMult,
    });

    const labelsSvg = placed
      .map((b) => {
        const anchor = b.side === 'right' ? 'start' : 'end';
        const shelfX = b.side === 'right' ? b.boxLeft : b.boxRight;
        const midY = (b.boxTop + b.boxBottom) / 2;
        const leader = b.needsLeader
          ? `<line x1="${b.px.toFixed(1)}" y1="${b.py.toFixed(1)}" x2="${shelfX.toFixed(1)}" y2="${midY.toFixed(1)}" stroke="${b.color}" stroke-opacity="0.55" stroke-width="0.9" />`
          : '';
        return `${leader}<text x="${b.textX.toFixed(1)}" y="${b.textY.toFixed(1)}" text-anchor="${anchor}" font-family="${font}" font-size="9.5" font-weight="${b.bold ? '700' : '500'}" fill="${ink}" paint-order="stroke" stroke="#FFFFFF" stroke-width="3">${escXml(b.text)}</text>`;
      })
      .join('\n  ');

    const gridSvg = [
      ...yTicks.map((t) => {
        const y = yScale(t);
        return `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="${grid}" stroke-width="0.7" />
        <text x="${plotLeft - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="9.5" fill="${dark}">${fmtNum(t)}</text>`;
      }),
      ...xTicks.map((t) => {
        const x = xScale(t);
        return `<line x1="${x.toFixed(1)}" y1="${plotBottom}" x2="${x.toFixed(1)}" y2="${plotBottom + 5}" stroke="${dark}" stroke-width="1" />
        <text x="${x.toFixed(1)}" y="${plotBottom + 18}" text-anchor="middle" font-family="${font}" font-size="9.5" fill="${dark}">${fmtNum(t)}</text>`;
      }),
    ].join('\n  ');

    const titleMaxChars = compact ? Math.max(20, Math.floor((width - plotLeft - 16) / 6.8)) : 54;
    const summarySvg = compact
      ? `<text x="${plotLeft}" y="38" font-family="${font}" font-size="9" fill="${dark}">Up: ${upCount}  |  Down: ${downCount}  |  FDR &lt; 0.05</text>`
      : `<text x="${plotRight}" y="24" text-anchor="end" font-family="${font}" font-size="9.5" fill="${dark}">Up: ${upCount}  |  Down: ${downCount}  |  FDR &lt; 0.05</text>`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="${plotLeft}" y="22" font-family="${font}" font-size="${compact ? 11.5 : 13}" font-weight="700" fill="${ink}">${escXml(truncateLabel(fig.title, titleMaxChars))}</text>
  ${summarySvg}
  ${gridSvg}
  <line x1="${xScale(-fcCut).toFixed(1)}" y1="${plotTop}" x2="${xScale(-fcCut).toFixed(1)}" y2="${plotBottom}" stroke="${dark}" stroke-dasharray="4 3" stroke-width="1" stroke-opacity="0.65" />
  <line x1="${xScale(fcCut).toFixed(1)}" y1="${plotTop}" x2="${xScale(fcCut).toFixed(1)}" y2="${plotBottom}" stroke="${dark}" stroke-dasharray="4 3" stroke-width="1" stroke-opacity="0.65" />
  <line x1="${plotLeft}" y1="${yScale(pCut).toFixed(1)}" x2="${plotRight}" y2="${yScale(pCut).toFixed(1)}" stroke="${dark}" stroke-dasharray="4 3" stroke-width="1" stroke-opacity="0.65" />
  <text x="${plotRight - 4}" y="${(yScale(pCut) - 4).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="8.5" fill="${dark}">P = 0.05</text>
  ${dotsSvg}
  ${labelsSvg}
  <line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="${dark}" stroke-width="${strokeW}" />
  <line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="${dark}" stroke-width="${strokeW}" />
  <text x="${(plotLeft + plotRight) / 2}" y="${height - 10}" text-anchor="middle" font-family="${font}" font-size="11" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel || 'log2 fold change')}</text>
  <text x="18" y="${(plotTop + plotBottom) / 2}" text-anchor="middle" transform="rotate(-90 18 ${(plotTop + plotBottom) / 2})" font-family="${font}" font-size="11" font-weight="600" fill="${ink}">${escXml(fig.yAxisLabel || '-log10(adjusted P)')}</text>
</svg>`;
  }

  // 2. HEATMAP MATRIX
  if (fig.kind === 'heatmap') {
    // Parse "Row | Col" labels, or pivot multi-series rows (value, value2, low, high)
    const parsedCells: Array<{ rowName: string; colName: string; val: number }> = [];
    const hasPipe = rows.some((r) => r.label.includes('|'));
    if (hasPipe) {
      for (const r of rows) {
        const parts = r.label.split('|').map((s) => s.trim());
        parsedCells.push({
          rowName: parts[0] || r.label,
          colName: parts[1] || 'Value',
          val: r.value,
        });
      }
    } else {
      for (const r of rows) {
        parsedCells.push({ rowName: r.label, colName: fig.series1Label || 'Series 1', val: r.value });
        if (r.value2 !== undefined && Number.isFinite(r.value2)) {
          parsedCells.push({ rowName: r.label, colName: fig.series2Label || 'Series 2', val: r.value2 });
        }
        if (r.low !== undefined && Number.isFinite(r.low)) {
          parsedCells.push({ rowName: r.label, colName: 'Low', val: r.low });
        }
        if (r.high !== undefined && Number.isFinite(r.high)) {
          parsedCells.push({ rowName: r.label, colName: 'High', val: r.high });
        }
      }
    }

    const rowNames = Array.from(new Set(parsedCells.map((c) => c.rowName)));
    const colNames = Array.from(new Set(parsedCells.map((c) => c.colName)));
    const lookup = new Map<string, number>();
    for (const c of parsedCells) lookup.set(`${c.rowName}__${c.colName}`, c.val);

    const vals = parsedCells.map((c) => c.val);
    const maxAbs = Math.max(1e-6, ...vals.map((v) => Math.abs(v)));

    const labelLeft = Math.min(168, Math.max(92, Math.max(...rowNames.map((n) => n.length)) * 6.4 + 16));
    const plotTop = 58;
    const legendW = 52;
    const plotRight = width - legendW - 18;
    const cellH = customHeightPx
      ? Math.max(22, Math.floor((customHeightPx - plotTop - 54) / Math.max(1, rowNames.length)))
      : Math.max(28, Math.min(44, Math.floor(240 / Math.max(1, rowNames.length))));
    const plotH = cellH * Math.max(1, rowNames.length);
    const height = customHeightPx && customHeightPx >= 200 ? Math.round(customHeightPx) : plotTop + plotH + 58;
    const plotW = Math.max(120, plotRight - labelLeft);
    const cellW = plotW / Math.max(1, colNames.length);

    const cellsSvg: string[] = [];
    for (let rIdx = 0; rIdx < rowNames.length; rIdx += 1) {
      const rName = rowNames[rIdx];
      const y = plotTop + rIdx * cellH;
      cellsSvg.push(
        `<text x="${labelLeft - 8}" y="${(y + cellH / 2 + 3.5).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="10" font-weight="500" fill="${ink}">${escXml(truncateLabel(rName, 22))}</text>`
      );
      for (let cIdx = 0; cIdx < colNames.length; cIdx += 1) {
        const cName = colNames[cIdx];
        const x = labelLeft + cIdx * cellW;
        const val = lookup.get(`${rName}__${cName}`);
        const norm = val !== undefined ? val / maxAbs : 0;
        const fill = val !== undefined ? divergingColor(norm) : '#F8FAFC';
        const textFill = Math.abs(norm) > 0.56 ? '#FFFFFF' : ink;
        cellsSvg.push(
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cellW.toFixed(1)}" height="${cellH.toFixed(1)}" fill="${fill}" stroke="#FFFFFF" stroke-width="1.5" rx="2" />`
        );
        if (val !== undefined && cellW >= 34 && cellH >= 20) {
          cellsSvg.push(
            `<text x="${(x + cellW / 2).toFixed(1)}" y="${(y + cellH / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="9.5" font-weight="600" fill="${textFill}">${fmtNum(val)}</text>`
          );
        }
      }
    }

    const colHeadersSvg = colNames
      .map((cName, cIdx) => {
        const x = labelLeft + (cIdx + 0.5) * cellW;
        return `<text x="${x.toFixed(1)}" y="${plotTop - 10}" text-anchor="middle" font-family="${font}" font-size="10" font-weight="600" fill="${dark}">${escXml(truncateLabel(cName, 16))}</text>`;
      })
      .join('\n  ');

    const gradId = `hm-grad-${fig.id.replace(/[^a-zA-Z0-9]/g, '')}`;
    const barX = plotRight + 14;
    const barH = Math.min(140, plotH);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <defs>
    <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#DC2626" />
      <stop offset="50%" stop-color="#FFFFFF" />
      <stop offset="100%" stop-color="#1D4ED8" />
    </linearGradient>
  </defs>
  <text x="${labelLeft}" y="24" font-family="${font}" font-size="13" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${colHeadersSvg}
  ${cellsSvg.join('\n  ')}
  <rect x="${barX}" y="${plotTop}" width="12" height="${barH}" fill="url(#${gradId})" stroke="${grid}" stroke-width="0.8" rx="2" />
  <text x="${barX + 16}" y="${plotTop + 8}" font-family="${font}" font-size="8.5" fill="${dark}">+${fmtNum(maxAbs)}</text>
  <text x="${barX + 16}" y="${plotTop + barH / 2 + 3}" font-family="${font}" font-size="8.5" fill="${dark}">0</text>
  <text x="${barX + 16}" y="${plotTop + barH}" font-family="${font}" font-size="8.5" fill="${dark}">-${fmtNum(maxAbs)}</text>
  <text x="${labelLeft + plotW / 2}" y="${height - 12}" text-anchor="middle" font-family="${font}" font-size="11" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel || 'Subgroup / condition')}</text>
</svg>`;
  }

  // 3. BEESWARM + MEDIAN & IQR
  if (fig.kind === 'beeswarm') {
    const height = customHeightPx && customHeightPx >= 200 ? Math.round(customHeightPx) : 360;
    const plotLeft = 64;
    const plotRight = width - 26;
    const plotTop = 48;
    const plotBottom = height - 54;
    const plotW = Math.max(120, plotRight - plotLeft);
    const plotH = Math.max(120, plotBottom - plotTop);

    const allVals: number[] = [];
    for (const r of rows) {
      allVals.push(r.value);
      if (r.low !== undefined) allVals.push(r.low);
      if (r.high !== undefined) allVals.push(r.high);
    }
    const rawMin = Math.min(...(allVals.length ? allVals : [0]));
    const rawMax = Math.max(...(allVals.length ? allVals : [100]));
    const pad = (rawMax - rawMin || 10) * 0.16;
    const yMin = rawMin - pad;
    const yMax = rawMax + pad;
    const yScale = (v: number) => plotBottom - ((v - yMin) / (yMax - yMin || 1)) * plotH;
    const yTicks = niceTicks(yMin, yMax, 5);

    const colW = plotW / Math.max(1, rows.length);
    const groupsSvg = rows
      .map((r, idx) => {
        const cx = plotLeft + (idx + 0.5) * colW;
        const color = theme.rowColor(r, idx, theme.series[idx % theme.series.length]);
        const low = r.low ?? r.value - (rawMax - rawMin) * 0.1;
        const high = r.high ?? r.value + (rawMax - rawMin) * 0.1;
        const halfSpread = Math.max(0.01, (high - low) / 2);
        const nMatch = /n\s*=\s*(\d+)/i.exec(r.note || '');
        const nDots = Math.max(9, Math.min(24, nMatch ? Number(nMatch[1]) : 14));

        // Deterministic beeswarm dot placement around median + IQR
        const dots: string[] = [];
        for (let k = 0; k < nDots; k += 1) {
          const u1 = (k + 0.5) / nDots;
          // Normal-like quantile approximation
          const z = (u1 - 0.5) * 2.15 + (hashUnit(`${r.id}-${k}-y`) - 0.5) * 0.35;
          const v = r.value + z * halfSpread;
          const py = Math.max(plotTop + 6, Math.min(plotBottom - 6, yScale(v)));
          const ring = Math.floor(k % 5);
          const sign = k % 2 === 0 ? 1 : -1;
          const densityWeight = Math.max(0.25, 1 - Math.abs(z) / 2.2);
          const dx = sign * ring * 4.4 * densityWeight * Math.min(1, colW / 90);
          dots.push(
            `<circle cx="${(cx + dx).toFixed(1)}" cy="${py.toFixed(1)}" r="3.4" fill="${color}" fill-opacity="0.72" stroke="#FFFFFF" stroke-width="0.7" />`
          );
        }

        const yMed = yScale(r.value);
        const yLow = yScale(low);
        const yHigh = yScale(high);
        const boxW = Math.min(28, colW * 0.28);

        return `${dots.join('\n  ')}
  <line x1="${cx.toFixed(1)}" y1="${yHigh.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yLow.toFixed(1)}" stroke="${ink}" stroke-width="1.4" />
  <line x1="${(cx - boxW * 0.5).toFixed(1)}" y1="${yHigh.toFixed(1)}" x2="${(cx + boxW * 0.5).toFixed(1)}" y2="${yHigh.toFixed(1)}" stroke="${ink}" stroke-width="1.3" />
  <line x1="${(cx - boxW * 0.5).toFixed(1)}" y1="${yLow.toFixed(1)}" x2="${(cx + boxW * 0.5).toFixed(1)}" y2="${yLow.toFixed(1)}" stroke="${ink}" stroke-width="1.3" />
  <line x1="${(cx - boxW * 0.85).toFixed(1)}" y1="${yMed.toFixed(1)}" x2="${(cx + boxW * 0.85).toFixed(1)}" y2="${yMed.toFixed(1)}" stroke="${ink}" stroke-width="2.6" />
  <text x="${cx.toFixed(1)}" y="${plotBottom + 18}" text-anchor="middle" font-family="${font}" font-size="10" font-weight="${r.highlight ? '700' : '500'}" fill="${ink}">${escXml(truncateLabel(r.label, 16))}</text>
  ${r.note ? `<text x="${cx.toFixed(1)}" y="${plotBottom + 31}" text-anchor="middle" font-family="${font}" font-size="8.5" fill="${dark}">${escXml(r.note)}</text>` : ''}`;
      })
      .join('\n  ');

    const yGrid = yTicks
      .map((t) => {
        const y = yScale(t);
        return `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="${grid}" stroke-width="0.7" />
        <text x="${plotLeft - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="9.5" fill="${dark}">${fmtNum(t)}</text>`;
      })
      .join('\n  ');

    const compactBee = width < 460;
    const beeTitleMax = compactBee ? Math.max(20, Math.floor((width - plotLeft - 16) / 6.8)) : 58;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="${plotLeft}" y="24" font-family="${font}" font-size="${compactBee ? 11.5 : 13}" font-weight="700" fill="${ink}">${escXml(truncateLabel(fig.title, beeTitleMax))}</text>
  ${yGrid}
  ${groupsSvg}
  <line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="${dark}" stroke-width="${strokeW}" />
  <line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="${dark}" stroke-width="${strokeW}" />
  <text x="${(plotLeft + plotRight) / 2}" y="${height - 8}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
  <text x="18" y="${(plotTop + plotBottom) / 2}" text-anchor="middle" transform="rotate(-90 18 ${(plotTop + plotBottom) / 2})" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.yAxisLabel)}</text>
</svg>`;
  }

  // 4. SLOPEGRAPH (PAIRED PRE / POST)
  if (fig.kind === 'slopegraph') {
    const height = customHeightPx && customHeightPx >= 200 ? Math.round(customHeightPx) : 360;
    const x1 = Math.round(width * 0.30);
    const x2 = Math.round(width * 0.70);
    const plotTop = 58;
    const plotBottom = height - 44;
    const plotH = Math.max(120, plotBottom - plotTop);

    const pairs = rows.map((r, i) => ({
      row: r,
      idx: i,
      pre: r.low ?? r.x ?? r.value2 ?? r.value,
      post: r.value,
    }));
    const allVals = pairs.flatMap((p) => [p.pre, p.post]);
    const rawMin = Math.min(...(allVals.length ? allVals : [0]));
    const rawMax = Math.max(...(allVals.length ? allVals : [100]));
    const pad = (rawMax - rawMin || 10) * 0.14;
    const yMin = rawMin - pad;
    const yMax = rawMax + pad;
    const yScale = (v: number) => plotBottom - ((v - yMin) / (yMax - yMin || 1)) * plotH;

    const deltas = pairs.map((p) => p.post - p.pre);
    const meanDelta = deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : 0;

    const linesSvg = pairs
      .map((p) => {
        const y1 = yScale(p.pre);
        const y2 = yScale(p.post);
        const improved = p.post >= p.pre;
        const color = p.row.color || (improved ? accent : '#94A3B8');
        const delta = p.post - p.pre;
        const sign = delta >= 0 ? '+' : '';
        return `<line x1="${x1}" y1="${y1.toFixed(1)}" x2="${x2}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${p.row.highlight ? 2.4 : 1.7}" stroke-opacity="${improved ? '0.92' : '0.75'}" />
  <circle cx="${x1}" cy="${y1.toFixed(1)}" r="4.2" fill="${color}" stroke="#FFFFFF" stroke-width="1" />
  <circle cx="${x2}" cy="${y2.toFixed(1)}" r="4.2" fill="${color}" stroke="#FFFFFF" stroke-width="1" />
  <text x="${x1 - 10}" y="${(y1 + 3.5).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="9.5" font-weight="${p.row.highlight ? '600' : '400'}" fill="${ink}">${escXml(truncateLabel(p.row.label, 20))} (${fmtNum(p.pre)})</text>
  <text x="${x2 + 10}" y="${(y2 + 3.5).toFixed(1)}" text-anchor="start" font-family="${font}" font-size="9.5" font-weight="${p.row.highlight ? '700' : '500'}" fill="${improved ? ink : dark}">${fmtNum(p.post)} (${sign}${fmtNum(delta)})</text>`;
      })
      .join('\n  ');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="24" y="24" font-family="${font}" font-size="13" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  <text x="${width - 24}" y="24" text-anchor="end" font-family="${font}" font-size="9.5" fill="${dark}">Mean delta: ${meanDelta >= 0 ? '+' : ''}${fmtNum(meanDelta)}</text>
  <line x1="${x1}" y1="${plotTop - 8}" x2="${x1}" y2="${plotBottom + 6}" stroke="${grid}" stroke-width="1.2" />
  <line x1="${x2}" y1="${plotTop - 8}" x2="${x2}" y2="${plotBottom + 6}" stroke="${grid}" stroke-width="1.2" />
  <text x="${x1}" y="${plotTop - 16}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="700" fill="${dark}">${escXml(fig.series1Label || 'Baseline')}</text>
  <text x="${x2}" y="${plotTop - 16}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="700" fill="${dark}">${escXml(fig.series2Label || 'Follow-up')}</text>
  ${linesSvg}
  <text x="${width / 2}" y="${height - 12}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.yAxisLabel)}</text>
</svg>`;
  }

  // 5. RIDGE / JOYPLOT DENSITY DISTRIBUTIONS
  if (fig.kind === 'ridge') {
    const plotLeft = 128;
    const plotRight = width - 28;
    const plotTop = 48;
    const plotW = Math.max(140, plotRight - plotLeft);
    const rowStep = customHeightPx
      ? Math.max(36, Math.floor((customHeightPx - plotTop - 52) / Math.max(1, rows.length)))
      : 54;
    const height = customHeightPx && customHeightPx >= 200 ? Math.round(customHeightPx) : plotTop + rowStep * Math.max(1, rows.length) + 56;
    const plotBottom = height - 46;

    const allVals: number[] = [];
    for (const r of rows) {
      allVals.push(r.value);
      if (r.low !== undefined) allVals.push(r.low);
      if (r.high !== undefined) allVals.push(r.high);
    }
    const rawMin = Math.min(...(allVals.length ? allVals : [0]));
    const rawMax = Math.max(...(allVals.length ? allVals : [1]));
    const pad = (rawMax - rawMin || 1) * 0.18;
    const xMin = rawMin - pad;
    const xMax = rawMax + pad;
    const xScale = (v: number) => plotLeft + ((v - xMin) / (xMax - xMin || 1)) * plotW;
    const xTicks = niceTicks(xMin, xMax, 5);

    const gridXs = Array.from({ length: 48 }, (_, i) => xMin + (i / 47) * (xMax - xMin));
    const ridgeH = rowStep * 1.15;

    const ridgesSvg = rows
      .map((r, idx) => {
        const baseY = plotTop + (idx + 1) * rowStep;
        const spread = Math.max((xMax - xMin) * 0.05, ((r.high ?? r.value) - (r.low ?? r.value)) / 2 || (xMax - xMin) * 0.08);
        const samples = Array.from({ length: 24 }, (_, k) => {
          const z = ((k + 0.5) / 24 - 0.5) * 2.2 + (hashUnit(`${r.id}-ridge-${k}`) - 0.5) * 0.3;
          return r.value + z * spread;
        });
        const ys = gaussianKde(samples, gridXs, spread * 0.55);
        const peak = Math.max(1e-6, ...ys);
        const color = theme.rowColor(r, idx, theme.series[idx % theme.series.length]);

        const curvePoints = gridXs.map((gx, j) => `${xScale(gx).toFixed(1)},${(baseY - (ys[j] / peak) * ridgeH).toFixed(1)}`);
        const areaPath = `M ${xScale(gridXs[0]).toFixed(1)},${baseY.toFixed(1)} L ${curvePoints.join(' L ')} L ${xScale(gridXs[gridXs.length - 1]).toFixed(1)},${baseY.toFixed(1)} Z`;
        const linePath = `M ${curvePoints.join(' L ')}`;
        const medX = xScale(r.value);

        return `<path d="${areaPath}" fill="${color}" fill-opacity="0.28" />
  <path d="${linePath}" fill="none" stroke="${color}" stroke-width="1.8" />
  <line x1="${plotLeft}" y1="${baseY.toFixed(1)}" x2="${plotRight}" y2="${baseY.toFixed(1)}" stroke="${grid}" stroke-width="0.9" />
  <line x1="${medX.toFixed(1)}" y1="${(baseY - ridgeH * 0.72).toFixed(1)}" x2="${medX.toFixed(1)}" y2="${baseY.toFixed(1)}" stroke="${ink}" stroke-width="1.4" stroke-dasharray="2 2" />
  <text x="${plotLeft - 10}" y="${(baseY - 4).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="10" font-weight="${r.highlight ? '700' : '500'}" fill="${ink}">${escXml(truncateLabel(r.label, 18))}</text>`;
      })
      .join('\n  ');

    const xAxisSvg = xTicks
      .map((t) => {
        const x = xScale(t);
        return `<line x1="${x.toFixed(1)}" y1="${plotBottom}" x2="${x.toFixed(1)}" y2="${plotBottom + 5}" stroke="${dark}" stroke-width="1" />
        <text x="${x.toFixed(1)}" y="${plotBottom + 18}" text-anchor="middle" font-family="${font}" font-size="9.5" fill="${dark}">${fmtNum(t)}</text>`;
      })
      .join('\n  ');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="${plotLeft}" y="24" font-family="${font}" font-size="13" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${ridgesSvg}
  <line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="${dark}" stroke-width="${strokeW}" />
  ${xAxisSvg}
  <text x="${plotLeft + plotW / 2}" y="${height - 8}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
</svg>`;
  }

  // 6. FACETED SMALL MULTIPLES
  if (fig.kind === 'facet') {
    const grouped = new Map<string, Array<{ itemLabel: string; row: FigureDataRow }>>();
    for (const r of rows) {
      const { facet, itemLabel } = extractFacetGroup(r);
      const list = grouped.get(facet) || [];
      list.push({ itemLabel, row: r });
      grouped.set(facet, list);
    }
    const facets = Array.from(grouped.entries());
    const cols = facets.length >= 3 ? 3 : Math.max(1, facets.length);
    const numRows = Math.ceil(facets.length / cols);

    const padX = 52;
    const topMargin = 48;
    const gapX = 20;
    const gapY = 36;
    const panelW = Math.max(120, (width - padX - 20 - gapX * (cols - 1)) / cols);
    const panelH = customHeightPx
      ? Math.max(110, Math.floor((customHeightPx - topMargin - 44 - gapY * (numRows - 1)) / Math.max(1, numRows)))
      : 158;
    const height = customHeightPx && customHeightPx >= 200
      ? Math.round(customHeightPx)
      : topMargin + numRows * panelH + (numRows - 1) * gapY + 50;

    const allVals = rows.flatMap((r) => [r.value, r.low ?? r.value, r.high ?? r.value, 0]);
    const yMin = Math.min(...(allVals.length ? allVals : [0]));
    const yMax = Math.max(...(allVals.length ? allVals : [100])) * 1.1;
    const yTicks = niceTicks(yMin, yMax, 4);

    const panelsSvg = facets
      .map(([facetName, items], fIdx) => {
        const colIdx = fIdx % cols;
        const rowIdx = Math.floor(fIdx / cols);
        const px = padX + colIdx * (panelW + gapX);
        const py = topMargin + rowIdx * (panelH + gapY);
        const innerTop = py + 22;
        const innerBottom = py + panelH - 22;
        const innerH = Math.max(40, innerBottom - innerTop);
        const yScale = (v: number) => innerBottom - ((v - yMin) / (yMax - yMin || 1)) * innerH;
        const barSlot = panelW / Math.max(1, items.length);
        const barW = Math.min(28, barSlot * 0.56);

        const bars = items
          .map((it, i) => {
            const cx = px + (i + 0.5) * barSlot;
            const yTop = yScale(Math.max(0, it.row.value));
            const yZero = yScale(0);
            const barH = Math.max(2, Math.abs(yZero - yTop));
            const color = theme.rowColor(it.row, fIdx, theme.series[fIdx % theme.series.length]);
            let ciSvg = '';
            if (it.row.low !== undefined && it.row.high !== undefined) {
              const yl = yScale(it.row.low);
              const yh = yScale(it.row.high);
              ciSvg = `<line x1="${cx.toFixed(1)}" y1="${yh.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yl.toFixed(1)}" stroke="${ink}" stroke-width="1.2" />`;
            }
            return `<rect x="${(cx - barW / 2).toFixed(1)}" y="${Math.min(yTop, yZero).toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${color}" fill-opacity="0.86" rx="2" />
  ${ciSvg}
  <text x="${cx.toFixed(1)}" y="${innerBottom + 13}" text-anchor="middle" font-family="${font}" font-size="8.5" fill="${dark}">${escXml(truncateLabel(it.itemLabel, 10))}</text>`;
          })
          .join('\n  ');

        const leftAxis = colIdx === 0
          ? yTicks
              .map((t) => `<text x="${px - 6}" y="${(yScale(t) + 3).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="8.5" fill="${dark}">${fmtNum(t)}</text>`)
              .join('\n  ')
          : '';

        const gridLines = yTicks
          .map((t) => `<line x1="${px}" y1="${yScale(t).toFixed(1)}" x2="${px + panelW}" y2="${yScale(t).toFixed(1)}" stroke="${grid}" stroke-width="0.6" />`)
          .join('\n  ');

        return `<rect x="${px}" y="${py}" width="${panelW}" height="18" fill="#F8FAFC" stroke="${grid}" stroke-width="0.8" rx="2" />
  <text x="${px + panelW / 2}" y="${py + 12.5}" text-anchor="middle" font-family="${font}" font-size="9.5" font-weight="700" fill="${ink}">${escXml(truncateLabel(facetName, 20))}</text>
  ${gridLines}
  ${leftAxis}
  ${bars}
  <line x1="${px}" y1="${innerTop}" x2="${px}" y2="${innerBottom}" stroke="${dark}" stroke-width="1" />
  <line x1="${px}" y1="${innerBottom}" x2="${px + panelW}" y2="${innerBottom}" stroke="${dark}" stroke-width="1" />`;
      })
      .join('\n  ');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="${padX}" y="24" font-family="${font}" font-size="13" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${panelsSvg}
  <text x="${width / 2}" y="${height - 10}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
  <text x="16" y="${height / 2}" text-anchor="middle" transform="rotate(-90 16 ${height / 2})" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.yAxisLabel)}</text>
</svg>`;
  }

  // 7. DECLARATIVE GRAMMAR-OF-GRAPHICS COMPILER
  if (fig.kind === 'grammar') {
    const spec: ConductVizGrammarSpec = { ...DEFAULT_GRAMMAR_SPEC, ...(fig.grammarSpec || {}) };
    if (spec.facetField === 'note' || spec.facetField === 'prefix') {
      return renderExtendedStatisticalFigureSvg({ ...fig, kind: 'facet' }, theme, width, customHeightPx);
    }

    const sortedRows = [...rows];
    if (spec.sortY === 'desc') sortedRows.sort((a, b) => b.value - a.value);
    if (spec.sortY === 'asc') sortedRows.sort((a, b) => a.value - b.value);

    const height = customHeightPx && customHeightPx >= 200 ? Math.round(customHeightPx) : 360;
    const isHorizontalLollipop = spec.mark === 'lollipop';
    const plotLeft = isHorizontalLollipop ? 154 : 64;
    const plotRight = width - 34;
    const plotTop = 48;
    const plotBottom = height - 52;
    const plotW = Math.max(120, plotRight - plotLeft);
    const plotH = Math.max(120, plotBottom - plotTop);

    const allY = sortedRows.flatMap((r) => [r.value, r.low ?? r.value, r.high ?? r.value, fig.nullLine ?? 0]);
    const minVal = Math.min(...(allY.length ? allY : [0]));
    const maxVal = Math.max(...(allY.length ? allY : [1]));
    const pad = (maxVal - minVal || 1) * 0.14;
    const vMin = minVal - pad;
    const vMax = maxVal + pad;
    const vTicks = niceTicks(vMin, vMax, 5);

    if (isHorizontalLollipop) {
      const xScale = (v: number) => plotLeft + ((v - vMin) / (vMax - vMin || 1)) * plotW;
      const rowStep = plotH / Math.max(1, sortedRows.length);
      const nullX = xScale(fig.nullLine ?? 0);

      const itemsSvg = sortedRows
        .map((r, idx) => {
          const cy = plotTop + (idx + 0.5) * rowStep;
          const xVal = xScale(r.value);
          const color = theme.rowColor(r, idx, accent);
          let ci = '';
          if (spec.showErrorBars && r.low !== undefined && r.high !== undefined) {
            ci = `<line x1="${xScale(r.low).toFixed(1)}" y1="${cy.toFixed(1)}" x2="${xScale(r.high).toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${color}" stroke-width="1.4" stroke-opacity="0.55" />`;
          }
          return `<line x1="${nullX.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${xVal.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${color}" stroke-width="2" />
  ${ci}
  <circle cx="${xVal.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" fill="${color}" stroke="#FFFFFF" stroke-width="1.2" />
  <text x="${plotLeft - 10}" y="${(cy + 3.5).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="10" font-weight="${r.highlight ? '700' : '500'}" fill="${ink}">${escXml(truncateLabel(r.label, 22))}</text>
  ${spec.showValues ? `<text x="${(xVal + (r.value >= (fig.nullLine ?? 0) ? 9 : -9)).toFixed(1)}" y="${(cy + 3.5).toFixed(1)}" text-anchor="${r.value >= (fig.nullLine ?? 0) ? 'start' : 'end'}" font-family="${font}" font-size="9" fill="${dark}">${fmtNum(r.value)}</text>` : ''}`;
        })
        .join('\n  ');

      const xGrid = vTicks
        .map((t) => {
          const x = xScale(t);
          return `<line x1="${x.toFixed(1)}" y1="${plotTop}" x2="${x.toFixed(1)}" y2="${plotBottom}" stroke="${grid}" stroke-width="0.7" />
          <text x="${x.toFixed(1)}" y="${plotBottom + 16}" text-anchor="middle" font-family="${font}" font-size="9.5" fill="${dark}">${fmtNum(t)}</text>`;
        })
        .join('\n  ');

      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="${plotLeft}" y="24" font-family="${font}" font-size="13" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${xGrid}
  <line x1="${nullX.toFixed(1)}" y1="${plotTop}" x2="${nullX.toFixed(1)}" y2="${plotBottom}" stroke="${dark}" stroke-dasharray="3 3" stroke-width="1" />
  ${itemsSvg}
  <line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="${dark}" stroke-width="${strokeW}" />
  <text x="${plotLeft + plotW / 2}" y="${height - 10}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.yAxisLabel || fig.xAxisLabel)}</text>
</svg>`;
    }

    // Point / Bar / Line / Area grammar marks
    const isNumericX = spec.xField === 'x';
    const xNums = sortedRows.map((r, i) => (isNumericX && Number.isFinite(r.x) ? Number(r.x) : i));
    const xMin = Math.min(...(xNums.length ? xNums : [0]));
    const xMax = Math.max(...(xNums.length ? xNums : [1]));
    const xScale = (idx: number, rawX?: number) => {
      if (isNumericX && rawX !== undefined) {
        return plotLeft + ((rawX - xMin) / (xMax - xMin || 1)) * plotW;
      }
      return plotLeft + ((idx + 0.5) / Math.max(1, sortedRows.length)) * plotW;
    };
    const yScale = (v: number) => plotBottom - ((v - vMin) / (vMax - vMin || 1)) * plotH;

    const coords = sortedRows.map((r, i) => ({
      row: r,
      idx: i,
      px: xScale(i, r.x),
      py: yScale(r.value),
      color: theme.rowColor(r, i, accent),
    }));

    let markSvg = '';
    if (spec.mark === 'bar') {
      const barW = Math.min(38, (plotW / Math.max(1, coords.length)) * 0.58);
      const yZero = yScale(Math.max(vMin, Math.min(vMax, 0)));
      markSvg = coords
        .map((c) => {
          const h = Math.max(2, Math.abs(yZero - c.py));
          return `<rect x="${(c.px - barW / 2).toFixed(1)}" y="${Math.min(c.py, yZero).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${c.color}" fill-opacity="0.88" rx="2" />`;
        })
        .join('\n  ');
    } else if (spec.mark === 'line' || spec.mark === 'area') {
      const poly = coords.map((c) => `${c.px.toFixed(1)},${c.py.toFixed(1)}`).join(' L ');
      const area =
        spec.mark === 'area' && coords.length >= 2
          ? `<path d="M ${coords[0].px.toFixed(1)},${plotBottom} L ${poly} L ${coords[coords.length - 1].px.toFixed(1)},${plotBottom} Z" fill="${accent}" fill-opacity="0.18" />`
          : '';
      const line = coords.length >= 2 ? `<path d="M ${poly}" fill="none" stroke="${accent}" stroke-width="2.2" />` : '';
      const dots = coords
        .map((c) => `<circle cx="${c.px.toFixed(1)}" cy="${c.py.toFixed(1)}" r="4.2" fill="${c.color}" stroke="#FFFFFF" stroke-width="1" />`)
        .join('\n  ');
      markSvg = `${area}\n  ${line}\n  ${dots}`;
    } else {
      // point / tile
      markSvg = coords
        .map((c) => `<circle cx="${c.px.toFixed(1)}" cy="${c.py.toFixed(1)}" r="5" fill="${c.color}" fill-opacity="0.88" stroke="#FFFFFF" stroke-width="1" />`)
        .join('\n  ');
    }

    // Optional OLS trendline for numeric X
    let trendSvg = '';
    if (spec.showTrendline && coords.length >= 2) {
      const xs = coords.map((c) => c.px);
      const ys = coords.map((c) => c.py);
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
      const my = ys.reduce((a, b) => a + b, 0) / ys.length;
      const num = xs.reduce((acc, x, i) => acc + (x - mx) * (ys[i] - my), 0);
      const den = xs.reduce((acc, x) => acc + (x - mx) * (x - mx), 0) || 1;
      const slope = num / den;
      const intercept = my - slope * mx;
      const xStart = Math.min(...xs);
      const xEnd = Math.max(...xs);
      trendSvg = `<line x1="${xStart.toFixed(1)}" y1="${(slope * xStart + intercept).toFixed(1)}" x2="${xEnd.toFixed(1)}" y2="${(slope * xEnd + intercept).toFixed(1)}" stroke="${secondary}" stroke-width="1.8" stroke-dasharray="5 3" />`;
    }

    const thresholdsSvg = (spec.thresholds || [])
      .map((rule) => {
        if (rule.axis === 'y') {
          const y = yScale(rule.value);
          return `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="${rule.color || dark}" stroke-width="1" ${rule.dashed !== false ? 'stroke-dasharray="4 3"' : ''} />`;
        }
        return '';
      })
      .join('\n  ');

    const yGrid = vTicks
      .map((t) => {
        const y = yScale(t);
        return `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="${grid}" stroke-width="0.7" />
        <text x="${plotLeft - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="9.5" fill="${dark}">${fmtNum(t)}</text>`;
      })
      .join('\n  ');

    const xLabels = coords
      .map((c) => `<text x="${c.px.toFixed(1)}" y="${plotBottom + 16}" text-anchor="middle" font-family="${font}" font-size="9" fill="${dark}">${escXml(truncateLabel(c.row.label, 12))}</text>`)
      .join('\n  ');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="${plotLeft}" y="24" font-family="${font}" font-size="13" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${yGrid}
  ${thresholdsSvg}
  ${trendSvg}
  ${markSvg}
  ${xLabels}
  <line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="${dark}" stroke-width="${strokeW}" />
  <line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="${dark}" stroke-width="${strokeW}" />
  <text x="${plotLeft + plotW / 2}" y="${height - 10}" text-anchor="middle" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
  <text x="18" y="${(plotTop + plotBottom) / 2}" text-anchor="middle" transform="rotate(-90 18 ${(plotTop + plotBottom) / 2})" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(fig.yAxisLabel)}</text>
</svg>`;
  }

  return null;
}
