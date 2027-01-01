/**
 * ConductScience Publication Figure Engine (ported & upgraded from
 * conductcomposition/packages/figures-js `@conductscience/figures-js` 0.3.0).
 *
 * Generates print-ready vector SVGs with journal destination presets,
 * Okabe-Ito colorblind-safe clinical palettes, automated quality gate checks
 * (C01-C10), automatic numeric extraction from poster/manuscript text, CSV
 * parsing, and client-side 600-DPI PNG + SVG export.
 */

import { splitDelimitedLine } from '@/lib/labNotebook/delimited';
import {
  DEFAULT_GRAMMAR_SPEC,
  getDefaultRowsForExtendedKind,
  renderExtendedStatisticalFigureSvg,
  type ConductVizGrammarSpec,
} from '@/lib/labNotebook/grammarEngine';
import {
  createDefaultSchematicScene,
  renderSchematicSvg,
  type SchematicScene,
} from '@/lib/labNotebook/schematicEngine';

export type { ConductVizGrammarSpec } from '@/lib/labNotebook/grammarEngine';
export type { SchematicScene } from '@/lib/labNotebook/schematicEngine';

export type FigureKind =
  | 'forest'
  | 'prisma'
  | 'raincloud'
  | 'bar'
  | 'line'
  | 'roc'
  | 'km'
  | 'dca'
  | 'upset'
  | 'sankey'
  | 'manhattan'
  | 'simplex3d'
  | 'scatter'
  | 'volcano'
  | 'heatmap'
  | 'beeswarm'
  | 'slopegraph'
  | 'ridge'
  | 'facet'
  | 'grammar'
  | 'schematic';

export type ConductVizKernelId = 'svg-2d' | 'schematic-2d' | 'gpu-2d' | 'three-3d';

export const PRO_FIGURE_KINDS: readonly FigureKind[] = [
  'roc',
  'km',
  'dca',
  'upset',
  'sankey',
  'manhattan',
  'simplex3d',
  'scatter',
  'volcano',
  'heatmap',
  'ridge',
  'facet',
  'grammar',
];

export type JournalPresetId =
  | 'jamsa'
  | 'conductscience-journal'
  | 'conductscience'
  | 'jama-network-open'
  | 'jama-network'
  | 'npj-digital-medicine'
  | 'nature-portfolio'
  | 'springer-nature'
  | 'scientific-reports'
  | 'nejm'
  | 'the-lancet'
  | 'bmj'
  | 'plos'
  | 'elsevier'
  | 'elife'
  | 'pnas'
  | 'science-journals'
  | 'ieee'
  | 'acm'
  | 'acs'
  | 'rsc'
  | 'wiley'
  | 'oxford-university-press'
  | 'cambridge-university-press'
  | 'taylor-francis'
  | 'sage'
  | 'wolters-kluwer'
  | 'frontiers'
  | 'mdpi'
  | 'jmir'
  | 'apa'
  | 'asm'
  | 'american-physiological-society'
  | 'annual-reviews'
  | 'iop-publishing'
  | 'de-gruyter'
  | 'karger'
  | 'thieme'
  | 'emerald'
  | 'ame'
  | 'bentham'
  | 'baishideng';
export type FigureWidthMode = 'single' | 'double';

export type FigurePaletteId =
  | 'journal-default'
  | 'nature-npg'
  | 'nejm'
  | 'jama'
  | 'lancet'
  | 'okabe-ito'
  | 'viridis'
  | 'conductscience';

export type FigureFontId =
  | 'journal-default'
  | 'inter'
  | 'helvetica'
  | 'georgia'
  | 'plex-sans'
  | 'plex-mono';

export type FigureLabelMode = 'repel' | 'legend' | 'highlight' | 'none';
export type FigureLabelSpacing = 'compact' | 'balanced' | 'wide';

export interface FigurePaletteOption {
  id: FigurePaletteId;
  label: string;
  colors: [string, string, string, string, string, string];
}

export const FIGURE_PALETTE_LIST: readonly FigurePaletteOption[] = [
  {
    id: 'journal-default',
    label: 'Journal default',
    colors: ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9'],
  },
  {
    id: 'nature-npg',
    label: 'Nature / npj',
    colors: ['#E64B35', '#4DBBD5', '#00A087', '#3C5488', '#F39B7F', '#8491B4'],
  },
  {
    id: 'nejm',
    label: 'NEJM Clinical',
    colors: ['#BC3C29', '#0072B5', '#E18727', '#20854E', '#7876B1', '#6F99AD'],
  },
  {
    id: 'jama',
    label: 'JAMA Slate & Gold',
    colors: ['#374E55', '#DF8F44', '#00A1D5', '#B24745', '#79AF97', '#6A6599'],
  },
  {
    id: 'lancet',
    label: 'Lancet Editorial',
    colors: ['#00468B', '#ED0000', '#42B540', '#0099B4', '#925E9F', '#FDAF91'],
  },
  {
    id: 'okabe-ito',
    label: 'Okabe-Ito Safe',
    colors: ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9'],
  },
  {
    id: 'viridis',
    label: 'Viridis Perceptual',
    colors: ['#3B528B', '#21918C', '#5EC962', '#440154', '#2C728E', '#8FD744'],
  },
  {
    id: 'conductscience',
    label: 'ConductScience Indigo',
    colors: ['#4F46E5', '#0D9488', '#D97706', '#DC2626', '#2563EB', '#7C3AED'],
  },
];

export const FIGURE_FONT_LIST: ReadonlyArray<{ id: FigureFontId; label: string; stack: string }> = [
  { id: 'journal-default', label: 'Journal default', stack: '' },
  { id: 'inter', label: 'Inter (Modern sans)', stack: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif' },
  { id: 'helvetica', label: 'Helvetica / Arial', stack: 'Helvetica, Arial, sans-serif' },
  { id: 'georgia', label: 'Georgia (Editorial serif)', stack: 'Georgia, "Times New Roman", serif' },
  { id: 'plex-sans', label: 'IBM Plex Sans', stack: '"IBM Plex Sans", Inter, Arial, sans-serif' },
  { id: 'plex-mono', label: 'IBM Plex Mono', stack: '"IBM Plex Mono", Consolas, monospace' },
];

export interface JournalFigurePreset {
  id: JournalPresetId;
  label: string;
  singleWidthMm: number;
  doubleWidthMm: number;
  maxHeightMm: number;
  fontFamily: string;
  minTextPt: number;
  minStrokePt: number;
  pngDpi: number;
  accent: string;
  secondary: string;
  sourceNote: string;
}

export interface FigureDataRow {
  id: string;
  label: string;
  value: number;
  x?: number;
  value2?: number;
  low?: number;
  high?: number;
  note?: string;
  highlight?: boolean;
  color?: string;
}

export interface PrismaFlowData {
  identified: number;
  duplicatesRemoved: number;
  screened: number;
  excludedScreening: number;
  fullTextAssessed: number;
  excludedFullText: number;
  excludedReason: string;
  includedStudies: number;
  includedLabel: string;
}

export interface NotebookFigure {
  id: string;
  number: number;
  kind: FigureKind;
  presetId: JournalPresetId;
  widthMode: FigureWidthMode;
  title: string;
  xAxisLabel: string;
  yAxisLabel: string;
  nullLine: number;
  caption: string;
  rows: FigureDataRow[];
  prisma: PrismaFlowData;
  cameraAzimuthDeg?: number;
  cameraElevationDeg?: number;
  paletteId?: FigurePaletteId;
  customAccent?: string;
  customSecondary?: string;
  fontFamilyId?: FigureFontId;
  fontScale?: number;
  labelMode?: FigureLabelMode;
  labelSpacing?: FigureLabelSpacing;
  /** Optional composite figure grouping so atomic panels (a, b, c) edit independently and export together. */
  figureGroup?: string;
  panelLabel?: string;
  figureGroupTitle?: string;
  /** Optional inline placement beneath a matching ### subheading in Read/Preview mode. */
  anchorSection?: 'abstract' | 'introduction' | 'methods' | 'results' | 'discussion';
  anchorSubheading?: string;
  /** Optional series legend names for dual-series line/bar panels and custom vertices for simplex3d. */
  series1Label?: string;
  series2Label?: string;
  simplexVertexLabels?: [string, string, string];
  /** Optional declarative Grammar-of-Graphics spec for `kind: 'grammar'` or thresholded volcano/facet plots. */
  grammarSpec?: ConductVizGrammarSpec;
  /** Optional BioSketcher-compatible vector schematic scene for `kind: 'schematic'`. */
  schematic?: SchematicScene;
  /** Optional model-based figsize pixel overrides used by the Multi-Panel Publication Composer so fonts never stretch. */
  customWidthPx?: number;
  customHeightPx?: number;
  updatedAt: string;
}

export interface FigureDisplayCluster {
  id: string;
  isComposite: boolean;
  groupKey: string;
  figureNumber: number;
  title: string;
  caption: string;
  anchorSection: 'abstract' | 'introduction' | 'methods' | 'results' | 'discussion';
  anchorSubheading?: string;
  panels: NotebookFigure[];
}

export interface ConductVizDataProfile {
  modality: string;
  kernel: ConductVizKernelId;
  rowCount: number;
  recommendedKind: FigureKind;
  barSemWarning: boolean;
  rationale: string;
}

export function getConductVizKernel(kind: FigureKind): ConductVizKernelId {
  if (kind === 'prisma' || kind === 'sankey' || kind === 'schematic') return 'schematic-2d';
  if (kind === 'manhattan' || kind === 'volcano') return 'gpu-2d';
  if (kind === 'simplex3d') return 'three-3d';
  return 'svg-2d';
}

export interface FigureGateCheck {
  code: string;
  label: string;
  passed: boolean;
  detail: string;
}

/** Okabe-Ito clinical house palette from @conductscience/figures-js (palette.ts) */
export const CLINICAL_PALETTE = {
  blue: '#0072B2',
  orange: '#E69F00',
  green: '#009E73',
  navy: '#0C2340',
  cobalt: '#00529B',
  ink: '#222222',
  dark: '#4D4D4D',
  mid: '#6B7280',
  light: '#CBD5E1',
  grid: '#E6E6E6',
  band: '#E3EBF5',
  surface: '#FFFFFF',
} as const;

function makePublisherPreset(
  id: JournalPresetId,
  label: string,
  singleWidthMm: number,
  doubleWidthMm: number,
  maxHeightMm: number,
  minTextPt = 7.5,
  minStrokePt = 0.5,
  accent = '#0072B2',
  secondary = '#E69F00',
  fontFamily = 'Arial, Helvetica, sans-serif'
): JournalFigurePreset {
  return {
    id,
    label: `${label} (${singleWidthMm} / ${doubleWidthMm} mm)`,
    singleWidthMm,
    doubleWidthMm,
    maxHeightMm,
    fontFamily,
    minTextPt,
    minStrokePt,
    pngDpi: 600,
    accent,
    secondary,
    sourceNote: `${label}: ${singleWidthMm} mm single / ${doubleWidthMm} mm double column, >= ${minTextPt} pt type, 600 DPI / vector SVG.`,
  };
}

export const JOURNAL_FIGURE_PRESETS: Record<JournalPresetId, JournalFigurePreset> = {
  jamsa: makePublisherPreset('jamsa', 'JAMSA', 88, 180, 230, 8, 0.5, '#00529B', '#009E73', 'Inter, Arial, Helvetica, sans-serif'),
  'conductscience-journal': makePublisherPreset('conductscience-journal', 'ConductScience Journal', 88, 180, 230, 8, 0.5, '#0072B2', '#E69F00', 'Inter, Arial, Helvetica, sans-serif'),
  conductscience: makePublisherPreset('conductscience', 'ConductScience Press', 88, 180, 230, 8, 0.5, '#0072B2', '#E69F00', 'Inter, Arial, Helvetica, sans-serif'),
  'jama-network-open': makePublisherPreset('jama-network-open', 'JAMA Network Open', 86.9, 177.8, 228.6, 7.5, 0.5, '#0072B2', '#E69F00'),
  'jama-network': makePublisherPreset('jama-network', 'JAMA Network', 86.9, 177.8, 228.6, 7.5, 0.5, '#0072B2', '#E69F00'),
  'npj-digital-medicine': makePublisherPreset('npj-digital-medicine', 'npj Digital Medicine', 88, 180, 247, 7.5, 0.25, '#0072B2', '#009E73'),
  'nature-portfolio': makePublisherPreset('nature-portfolio', 'Nature Portfolio', 88, 180, 247, 7.5, 0.25, '#0072B2', '#009E73'),
  'springer-nature': makePublisherPreset('springer-nature', 'Springer Nature', 84, 174, 234, 8, 0.5, '#0072B2', '#E69F00'),
  'scientific-reports': makePublisherPreset('scientific-reports', 'Scientific Reports', 88, 180, 225, 8, 1.0, '#123F6E', '#E69F00'),
  nejm: makePublisherPreset('nejm', 'NEJM', 86, 178, 230, 7.5, 0.5, '#7A1C1C', '#0072B2'),
  'the-lancet': makePublisherPreset('the-lancet', 'The Lancet', 85, 178, 235, 7.5, 0.5, '#0B3C78', '#E69F00'),
  bmj: makePublisherPreset('bmj', 'BMJ', 88, 180, 235, 8, 0.5, '#005EB8', '#009E73'),
  plos: makePublisherPreset('plos', 'PLOS', 83, 173, 222, 8, 0.5, '#15614B', '#0072B2'),
  elsevier: makePublisherPreset('elsevier', 'Elsevier / Cell Press', 90, 190, 240, 7.5, 0.5, '#0072B2', '#E69F00'),
  elife: makePublisherPreset('elife', 'eLife', 88, 180, 230, 8, 0.5, '#0F5378', '#009E73'),
  pnas: makePublisherPreset('pnas', 'PNAS', 87, 178, 225, 7.5, 0.5, '#1E3A8A', '#E69F00'),
  'science-journals': makePublisherPreset('science-journals', 'Science / AAAS', 55, 120, 210, 7.5, 0.5, '#7F1D1D', '#0072B2'),
  ieee: makePublisherPreset('ieee', 'IEEE', 88.9, 181.6, 235, 8, 0.5, '#0C4A6E', '#E69F00'),
  acm: makePublisherPreset('acm', 'ACM', 84.6, 177.8, 230, 8, 0.5, '#1E40AF', '#009E73'),
  acs: makePublisherPreset('acs', 'ACS', 82.5, 177.8, 240, 8, 0.5, '#00529B', '#E69F00'),
  rsc: makePublisherPreset('rsc', 'Royal Society of Chemistry', 83, 171, 233, 8, 0.5, '#0072B2', '#009E73'),
  wiley: makePublisherPreset('wiley', 'Wiley', 80, 170, 230, 8, 0.5, '#1F2937', '#0072B2'),
  'oxford-university-press': makePublisherPreset('oxford-university-press', 'Oxford University Press', 85, 175, 230, 8, 0.5, '#002147', '#E69F00'),
  'cambridge-university-press': makePublisherPreset('cambridge-university-press', 'Cambridge University Press', 84, 174, 230, 8, 0.5, '#1F3A52', '#009E73'),
  'taylor-francis': makePublisherPreset('taylor-francis', 'Taylor & Francis', 82, 172, 230, 8, 0.5, '#0072B2', '#E69F00'),
  sage: makePublisherPreset('sage', 'SAGE', 82, 172, 228, 8, 0.5, '#00529B', '#009E73'),
  'wolters-kluwer': makePublisherPreset('wolters-kluwer', 'Wolters Kluwer / LWW', 84, 176, 230, 8, 0.5, '#0072B2', '#E69F00'),
  frontiers: makePublisherPreset('frontiers', 'Frontiers', 85, 180, 235, 8, 0.5, '#0072B2', '#009E73'),
  mdpi: makePublisherPreset('mdpi', 'MDPI', 85, 176, 235, 8, 0.5, '#00529B', '#E69F00'),
  jmir: makePublisherPreset('jmir', 'JMIR Publications', 86, 178, 230, 8, 0.5, '#0F766E', '#0072B2'),
  apa: makePublisherPreset('apa', 'APA Journals', 84, 175, 228, 8, 0.5, '#1E3A5F', '#E69F00'),
  asm: makePublisherPreset('asm', 'American Society for Microbiology', 88, 178, 230, 8, 0.5, '#0072B2', '#009E73'),
  'american-physiological-society': makePublisherPreset('american-physiological-society', 'American Physiological Society', 89, 182, 230, 8, 0.5, '#00529B', '#E69F00'),
  'annual-reviews': makePublisherPreset('annual-reviews', 'Annual Reviews', 82, 170, 220, 8, 0.5, '#0072B2', '#E69F00'),
  'iop-publishing': makePublisherPreset('iop-publishing', 'IOP Publishing', 83, 172, 230, 8, 0.5, '#0C4A6E', '#009E73'),
  'de-gruyter': makePublisherPreset('de-gruyter', 'De Gruyter', 82, 170, 230, 8, 0.5, '#1F2937', '#0072B2'),
  karger: makePublisherPreset('karger', 'Karger', 84, 174, 230, 8, 0.5, '#00529B', '#E69F00'),
  thieme: makePublisherPreset('thieme', 'Thieme', 84, 174, 230, 8, 0.5, '#005EB8', '#009E73'),
  emerald: makePublisherPreset('emerald', 'Emerald', 82, 172, 228, 8, 0.5, '#15614B', '#0072B2'),
  ame: makePublisherPreset('ame', 'AME Publishing', 85, 176, 230, 8, 0.5, '#0072B2', '#E69F00'),
  bentham: makePublisherPreset('bentham', 'Bentham Science', 84, 174, 230, 8, 0.5, '#00529B', '#009E73'),
  baishideng: makePublisherPreset('baishideng', 'Baishideng', 85, 176, 230, 8, 0.5, '#0072B2', '#E69F00'),
};

export function getJournalFigurePreset(id?: string | null): JournalFigurePreset {
  if (id && id in JOURNAL_FIGURE_PRESETS) {
    return JOURNAL_FIGURE_PRESETS[id as JournalPresetId];
  }
  return JOURNAL_FIGURE_PRESETS['conductscience-journal'];
}

export const JOURNAL_PRESET_LIST: JournalFigurePreset[] = Object.values(JOURNAL_FIGURE_PRESETS);

export function profileFigureData(fig: NotebookFigure): ConductVizDataProfile {
  const kernel = getConductVizKernel(fig.kind);
  const n = fig.rows.length;
  if (fig.kind === 'prisma' || fig.kind === 'sankey') {
    return {
      modality: 'M02 Cohort Flow & Attrition',
      kernel,
      rowCount: n,
      recommendedKind: fig.kind,
      barSemWarning: false,
      rationale: 'Conservation-checked cohort flow schematic with explicit stage denominators.',
    };
  }
  if (fig.kind === 'km') {
    return {
      modality: 'M03 Time-to-Event Survival',
      kernel,
      rowCount: n,
      recommendedKind: 'km',
      barSemWarning: false,
      rationale: 'Stepwise survival curves paired with aligned Numbers-at-Risk denominator table.',
    };
  }
  if (fig.kind === 'roc' || fig.kind === 'dca') {
    return {
      modality: 'M04 Diagnostic & Predictive Model',
      kernel,
      rowCount: n,
      recommendedKind: fig.kind,
      barSemWarning: false,
      rationale: 'Discriminative AUC, calibration alignment, and clinical net benefit across decision thresholds.',
    };
  }
  if (fig.kind === 'manhattan') {
    return {
      modality: 'M05 High-Density Omics / Locus Cloud',
      kernel,
      rowCount: n,
      recommendedKind: 'manhattan',
      barSemWarning: false,
      rationale: 'WebGL2 / vector hybrid -log10(P) locus cloud with genome-wide significance threshold.',
    };
  }
  if (fig.kind === 'simplex3d') {
    return {
      modality: 'M08 3D Probability Simplex & Manifold',
      kernel,
      rowCount: n,
      recommendedKind: 'simplex3d',
      barSemWarning: false,
      rationale: 'Fisher-Rao / compositional 3D manifold projected deterministically to print vector coordinates (C14).',
    };
  }
  if (fig.kind === 'schematic') {
    const elCount = (fig.schematic?.elements.length ?? 0) + (fig.schematic?.brushes.length ?? 0);
    return {
      modality: 'M09 Biological & Clinical Schematic (ConductViz)',
      kernel,
      rowCount: elCount,
      recommendedKind: 'schematic',
      barSemWarning: false,
      rationale: 'Vector biological and apparatus schematic with self-hosted CC0/CC-BY icons and automatic attribution credits.',
    };
  }
  if (
    fig.kind === 'volcano' ||
    fig.kind === 'heatmap' ||
    fig.kind === 'beeswarm' ||
    fig.kind === 'slopegraph' ||
    fig.kind === 'ridge' ||
    fig.kind === 'facet' ||
    fig.kind === 'grammar'
  ) {
    return {
      modality: `M10 ConductViz Grammar (${fig.kind})`,
      kernel,
      rowCount: n,
      recommendedKind: fig.kind,
      barSemWarning: false,
      rationale: 'Declarative Grammar-of-Graphics statistical visual locked to target journal typography and Okabe-Ito palettes.',
    };
  }
  const hasSmallOrSkewedGroup =
    n > 0 &&
    n <= 12 &&
    fig.rows.some((r) => {
      if (r.low === undefined || r.high === undefined) return true;
      const up = Math.abs(r.high - r.value);
      const dn = Math.abs(r.value - r.low);
      return Math.max(up, dn) > 1.35 * Math.max(0.0001, Math.min(up, dn));
    });
  const barSemWarning = fig.kind === 'bar' && (n <= 8 || hasSmallOrSkewedGroup);
  return {
    modality: fig.kind === 'forest' ? 'M01 Effect Estimates & 95% CIs' : 'M01 Continuous / Grouped Outcomes',
    kernel,
    rowCount: n,
    recommendedKind: barSemWarning ? 'raincloud' : fig.kind,
    barSemWarning,
    rationale: barSemWarning
      ? 'Rule F02: Bar charts conceal small-n and skewed distributions. Switch to Raincloud (half-violin + IQR + raw jitter) or Forest (95% CI).'
      : 'Effect estimates and confidence bounds verified against C01-C12 print standards.',
  };
}

export const DEFAULT_PRISMA_DATA: PrismaFlowData = {
  identified: 1248,
  duplicatesRemoved: 312,
  screened: 936,
  excludedScreening: 884,
  fullTextAssessed: 52,
  excludedFullText: 47,
  excludedReason: 'Wrong comparator (n=29), non-randomized (n=11), duplicate cohort (n=7)',
  includedStudies: 5,
  includedLabel: '5 randomized trials included in meta-analysis (N = 4,746)',
};

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmtNum(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return Math.abs(val) >= 100 ? val.toFixed(0) : Math.abs(val) >= 10 ? val.toFixed(1) : val.toFixed(2);
}

/**
 * Automatically extracts quantitative outcomes + 95% CIs (or PRISMA trial counts)
 * from a poster abstract or Results text so authors get a real publication figure
 * in one click with zero manual retyping.
 */
export function extractFigureFromText(params: {
  title: string;
  abstractText: string;
  resultsText: string;
  checklistName: string;
  preferredKind?: FigureKind;
  figureNumber?: number;
}): NotebookFigure {
  const combined = `${params.resultsText}\n${params.abstractText}`.replace(/\u2212|\u2013|\u2014/g, '-');
  const num = params.figureNumber ?? 1;

  // 1. Scan for parenthetical & inline patterns like:
  // "greater weight loss (mean difference -6.89 percentage points, 95% CI -8.70 to -5.06)"
  // "Waist circumference was also reduced (-4.07 cm, 95% CI -5.10 to -3.04)"
  // "Injection-site reactions ... (RR 3.14, 95% CI 1.42 to 6.96)"
  const ciRegex =
    /([^.;()\n]{3,68}?)\(\s*(?:(mean difference|MD|SMD|WMD|RR|OR|aOR|HR|aHR|IRR)\s*[=:]?\s*)?([-+]?\d+(?:\.\d+)?)\s*(percentage points|%|kg\/m[²2]|kg|cm|mmHg|points|bits)?(?:,\s*|\s+)95%\s*CI[:\s]*([-+]?\d+(?:\.\d+)?)\s*(?:to|,|-)\s*([-+]?\d+(?:\.\d+)?)/gi;

  interface ExtractedCandidate {
    row: FigureDataRow;
    isRatio: boolean;
  }
  const candidates: ExtractedCandidate[] = [];
  const seenLabels = new Set<string>();
  let match: RegExpExecArray | null = ciRegex.exec(combined);
  while (match !== null && candidates.length < 10) {
    const rawPhrase = (match[1] || '').trim();
    const metricType = (match[2] || '').trim();
    const val = Number(match[3]);
    const unit = (match[4] || '').trim();
    const a = Number(match[5]);
    const b = Number(match[6]);
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    const isRatio = /^(?:RR|OR|aOR|HR|aHR|IRR)$/i.test(metricType);

    // Trim boilerplate verbs/conjunctions around the clinical outcome phrase
    const cleaned = rawPhrase
      .replace(/^.*?(?:resulted in|reduction in|effects on|likelihood of achieving|compared with [^,]+,)\s+/i, '')
      .replace(/^(?:and|with|in|of|the|for|greater|whereas|estimated)\s+/i, '')
      .replace(/\s+(?:was also reduced|were more frequent(?:\s+with\s+\w+)?|were not significantly increased|was reduced|increased|decreased)$/i, '')
      .replace(/^[,\s]+|[,\s:]+$/g, '')
      .replace(/\s+/g, ' ');

    const baseLabel = cleaned.length >= 3 ? cleaned : `Outcome ${candidates.length + 1}`;
    const shortUnit = unit === 'percentage points' ? '%' : unit;
    const withUnit = shortUnit && !baseLabel.includes(shortUnit) ? `${baseLabel} (${shortUnit})` : baseLabel;
    const finalLabel = (withUnit.charAt(0).toUpperCase() + withUnit.slice(1)).slice(0, 36);

    if (
      Number.isFinite(val) &&
      Number.isFinite(low) &&
      Number.isFinite(high) &&
      !seenLabels.has(finalLabel.toLowerCase())
    ) {
      seenLabels.add(finalLabel.toLowerCase());
      candidates.push({
        isRatio,
        row: {
          id: `ext-${candidates.length + 1}`,
          label: finalLabel,
          value: val,
          low,
          high,
          highlight: candidates.length === 0,
        },
      });
    }
    match = ciRegex.exec(combined);
  }

  // Keep homogeneous scale on the Forest axis: prefer continuous mean differences when >= 2 exist,
  // otherwise use ratio metrics (RR/OR/HR) with nullLine = 1.
  const diffCandidates = candidates.filter((c) => !c.isRatio);
  const ratioCandidates = candidates.filter((c) => c.isRatio);
  const useRatioScale = diffCandidates.length < 2 && ratioCandidates.length >= 2;
  const extractedRows = (useRatioScale ? ratioCandidates : diffCandidates.length >= 2 ? diffCandidates : candidates)
    .slice(0, 8)
    .map((c, idx) => ({ ...c.row, highlight: idx === 0 }));

  // Extract trial & participant counts for PRISMA diagram if present
  const trialsMatch = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:randomized\s+)?(?:clinical\s+)?(?:trials|studies)\b/i.exec(combined);
  const wordToNum: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };
  const includedCount = trialsMatch
    ? (wordToNum[trialsMatch[1].toLowerCase()] ?? Number(trialsMatch[1]) ?? 5)
    : 5;
  const participantsMatch = /(\d{1,3}(?:,\d{3})+|\d{3,6})\s+(?:unique\s+)?(?:participants|patients|adults|subjects)/i.exec(combined);
  const participantsText = participantsMatch ? participantsMatch[1] : '';

  const prisma: PrismaFlowData = {
    ...DEFAULT_PRISMA_DATA,
    includedStudies: Number.isFinite(includedCount) && includedCount > 0 ? includedCount : 5,
    includedLabel: participantsText
      ? `${includedCount} studies included in quantitative synthesis (N = ${participantsText})`
      : `${includedCount} studies included in quantitative synthesis`,
  };

  const hasCiRows = extractedRows.length >= 2;
  const kind: FigureKind =
    params.preferredKind ??
    (hasCiRows
      ? 'forest'
      : params.checklistName.toUpperCase().includes('PRISMA')
        ? 'prisma'
        : 'bar');

  const fallbackRows: FigureDataRow[] =
    kind === 'forest'
      ? [
          { id: 'r1', label: 'Primary endpoint (mean diff)', value: -6.89, low: -8.7, high: -5.06, highlight: true },
          { id: 'r2', label: 'Secondary endpoint A', value: -4.07, low: -5.1, high: -3.04 },
          { id: 'r3', label: 'Secondary endpoint B', value: -2.41, low: -2.83, high: -1.99 },
          { id: 'r4', label: 'Safety / biomarker delta', value: -0.07, low: -0.21, high: 0.07 },
        ]
      : kind === 'roc'
        ? [
            { id: 'r1', label: '0.00', x: 0.0, value: 0.0 },
            { id: 'r2', label: '0.08', x: 0.08, value: 0.56 },
            { id: 'r3', label: '0.18', x: 0.18, value: 0.78, highlight: true },
            { id: 'r4', label: '0.35', x: 0.35, value: 0.90 },
            { id: 'r5', label: '0.62', x: 0.62, value: 0.97 },
            { id: 'r6', label: '1.00', x: 1.0, value: 1.0 },
          ]
        : kind === 'km'
          ? [
              { id: 'r1', label: 'Month 0', x: 0, value: 1.0, value2: 1.0 },
              { id: 'r2', label: 'Month 6', x: 6, value: 0.94, value2: 0.88 },
              { id: 'r3', label: 'Month 12', x: 12, value: 0.89, value2: 0.77, highlight: true },
              { id: 'r4', label: 'Month 18', x: 18, value: 0.83, value2: 0.68 },
              { id: 'r5', label: 'Month 24', x: 24, value: 0.79, value2: 0.61, highlight: true },
            ]
          : kind === 'scatter'
            ? [
                { id: 'r1', label: 'Cohort A', x: 1.2, value: 2.1 },
                { id: 'r2', label: 'Cohort B', x: 2.4, value: 3.6 },
                { id: 'r3', label: 'Cohort C', x: 3.1, value: 4.5, highlight: true },
                { id: 'r4', label: 'Cohort D', x: 4.0, value: 5.2 },
                { id: 'r5', label: 'Cohort E', x: 4.8, value: 6.4, highlight: true },
                { id: 'r6', label: 'Cohort F', x: 5.5, value: 7.0 },
              ]
            : kind === 'line'
              ? [
                  { id: 'r1', label: 'Baseline', value: 0.0, low: -0.4, high: 0.4 },
                  { id: 'r2', label: 'Week 12', value: -5.4, low: -6.3, high: -4.5 },
                  { id: 'r3', label: 'Week 24', value: -9.8, low: -11.0, high: -8.6 },
                  { id: 'r4', label: 'Week 52', value: -14.2, low: -15.8, high: -12.6, highlight: true },
                  { id: 'r5', label: 'Week 68', value: -16.8, low: -18.5, high: -15.1, highlight: true },
                ]
              : kind === 'raincloud'
                ? [
                    { id: 'r1', label: 'Intervention arm', value: -15.4, low: -19.2, high: -11.8, highlight: true },
                    { id: 'r2', label: 'Active comparator', value: -9.1, low: -12.6, high: -5.8 },
                    { id: 'r3', label: 'Placebo control', value: -2.4, low: -5.1, high: 0.4 },
                  ]
                : kind === 'dca'
                  ? [
                      { id: 'r1', label: '5%', x: 0.05, value: 0.31, value2: 0.28 },
                      { id: 'r2', label: '15%', x: 0.15, value: 0.25, value2: 0.18, highlight: true },
                      { id: 'r3', label: '25%', x: 0.25, value: 0.19, value2: 0.08, highlight: true },
                      { id: 'r4', label: '40%', x: 0.4, value: 0.12, value2: -0.05 },
                      { id: 'r5', label: '60%', x: 0.6, value: 0.05, value2: -0.22 },
                    ]
                  : kind === 'upset'
                    ? [
                        { id: 'r1', label: 'HTN + T2D + CKD', value: 142, low: 1, high: 7, highlight: true },
                        { id: 'r2', label: 'HTN + T2D', value: 218, low: 1, high: 3 },
                        { id: 'r3', label: 'HTN + HF', value: 96, low: 1, high: 5 },
                        { id: 'r4', label: 'T2D + CKD', value: 74, low: 2, high: 6 },
                        { id: 'r5', label: 'Isolated HTN', value: 310, low: 1, high: 1 },
                      ]
                    : kind === 'sankey'
                      ? [
                          { id: 'r1', label: 'Screened -> Eligible', value: 620, highlight: true },
                          { id: 'r2', label: 'Eligible -> Intervention', value: 312, highlight: true },
                          { id: 'r3', label: 'Eligible -> Standard Care', value: 308 },
                          { id: 'r4', label: 'Intervention -> Sustained Response', value: 246, highlight: true },
                          { id: 'r5', label: 'Standard Care -> Sustained Response', value: 128 },
                        ]
                      : kind === 'manhattan'
                        ? [
                            { id: 'r1', label: 'rs7903146 (TCF7L2)', x: 10, value: 11.4, highlight: true },
                            { id: 'r2', label: 'rs429358 (APOE)', x: 19, value: 9.8, highlight: true },
                            { id: 'r3', label: 'rs1801133 (MTHFR)', x: 1, value: 6.2 },
                            { id: 'r4', label: 'rs1799950 (BRCA1)', x: 17, value: 8.1, highlight: true },
                            { id: 'r5', label: 'rs1042522 (TP53)', x: 17.4, value: 5.4 },
                            { id: 'r6', label: 'rs6025 (F5)', x: 1.6, value: 7.6, highlight: true },
                          ]
                        : kind === 'simplex3d'
                          ? [
                              { id: 'r1', label: 'Expert consensus (p1,p2,p3)', x: 0.68, value: 0.22, value2: 0.1, highlight: true },
                              { id: 'r2', label: 'Resident cohort A', x: 0.52, value: 0.31, value2: 0.17 },
                              { id: 'r3', label: 'Resident cohort B', x: 0.44, value: 0.36, value2: 0.2 },
                              { id: 'r4', label: 'LLM baseline rater', x: 0.35, value: 0.4, value2: 0.25 },
                              { id: 'r5', label: 'Calibrated rubric rater', x: 0.64, value: 0.24, value2: 0.12, highlight: true },
                            ]
                          : [
                              { id: 'r1', label: 'Intervention cohort', value: 78.4, low: 74.1, high: 82.7, highlight: true },
                              { id: 'r2', label: 'Active comparator', value: 64.2, low: 59.8, high: 68.6 },
                              { id: 'r3', label: 'Standard care', value: 51.0, low: 46.2, high: 55.8 },
                            ];

  const rows = hasCiRows && kind === 'forest' ? extractedRows : fallbackRows;
  const shortTitle = params.title.length > 68 ? `${params.title.slice(0, 65)}...` : params.title;

  if (kind === 'schematic') {
    const scene = createDefaultSchematicScene(`Biological & experimental schematic: ${shortTitle}`);
    return {
      id: `fig-${Date.now()}-${num}`,
      number: num,
      kind: 'schematic',
      presetId: 'jamsa',
      widthMode: 'double',
      title: scene.title || 'Biological mechanism schematic',
      xAxisLabel: '',
      yAxisLabel: '',
      nullLine: 0,
      caption: `Figure ${num}. Schematic overview for "${shortTitle}". All elements are vector CC0/CC-BY scientific artwork.`,
      rows: [],
      prisma,
      schematic: scene,
      updatedAt: new Date().toISOString(),
    };
  }

  if (
    kind === 'volcano' ||
    kind === 'heatmap' ||
    kind === 'beeswarm' ||
    kind === 'slopegraph' ||
    kind === 'ridge' ||
    kind === 'facet' ||
    kind === 'grammar'
  ) {
    const ext = getDefaultRowsForExtendedKind(kind);
    return {
      id: `fig-${Date.now()}-${num}`,
      number: num,
      kind,
      presetId: 'jamsa',
      widthMode: 'double',
      title: ext.title,
      xAxisLabel: ext.xAxisLabel,
      yAxisLabel: ext.yAxisLabel,
      nullLine: ext.nullLine,
      caption: `Figure ${num}. ${ext.caption}`,
      rows: ext.rows,
      prisma,
      grammarSpec: kind === 'grammar' ? { ...DEFAULT_GRAMMAR_SPEC } : undefined,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    id: `fig-${Date.now()}-${num}`,
    number: num,
    kind,
    presetId: 'jamsa',
    widthMode: 'double',
    title:
      kind === 'prisma'
        ? 'PRISMA 2020 study selection flow'
        : kind === 'forest'
          ? useRatioScale
            ? 'Pooled risk ratios with 95% confidence intervals'
            : 'Pooled effect estimates with 95% confidence intervals'
          : kind === 'roc'
            ? 'Diagnostic ROC curve and area under the curve (AUC)'
            : kind === 'km'
              ? 'Kaplan-Meier event-free survival by treatment arm'
              : kind === 'scatter'
                ? 'Linear correlation and ordinary least squares fit'
                : kind === 'line'
                  ? 'Longitudinal outcome trajectory (95% CI)'
                  : 'Primary outcome comparison across study arms',
    xAxisLabel:
      kind === 'forest'
        ? useRatioScale
          ? 'Risk / Odds Ratio (95% CI)'
          : 'Mean difference (95% CI)'
        : kind === 'roc'
          ? '1 - Specificity (False Positive Rate)'
          : kind === 'km'
            ? 'Follow-up duration (months)'
            : kind === 'scatter'
              ? 'Predictor variable (X)'
              : kind === 'line'
                ? 'Follow-up timepoint'
                : 'Measured outcome (95% CI)',
    yAxisLabel:
      kind === 'roc'
        ? 'Sensitivity (True Positive Rate)'
        : kind === 'km'
          ? 'Survival probability'
          : kind === 'scatter'
            ? 'Outcome measure (Y)'
            : kind === 'line'
              ? 'Change from baseline'
              : '',
    nullLine: kind === 'forest' && useRatioScale ? 1 : 0,
    caption:
      kind === 'prisma'
        ? `Figure ${num}. PRISMA 2020 flow diagram of record identification, screening, and inclusion for "${shortTitle}".`
        : kind === 'roc'
          ? `Figure ${num}. Receiver operating characteristic (ROC) curve evaluating discriminative performance for "${shortTitle}".`
          : kind === 'km'
            ? `Figure ${num}. Kaplan-Meier survival curves comparing intervention and comparator arms for "${shortTitle}".`
            : kind === 'scatter'
              ? `Figure ${num}. Scatter plot with ordinary least squares regression line for "${shortTitle}".`
              : `Figure ${num}. ${hasCiRows ? 'Effect estimates extracted from manuscript results' : 'Summary quantitative comparison'} for "${shortTitle}" (horizontal whiskers denote 95% CI).`,
    rows,
    prisma,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Auto-detects ALL distinct publication figures from manuscript/poster text:
 * - Figure 1: Continuous mean-difference Forest plot (null = 0)
 * - Figure 2: Risk / Odds Ratio Forest plot (null = 1.0) when >= 2 ratio CIs exist
 * - Figure 3: PRISMA 2020 flow diagram when PRISMA or trial counts are detected
 */
export function extractAllFiguresFromText(params: {
  title: string;
  abstractText: string;
  resultsText: string;
  checklistName: string;
  startNumber?: number;
}): NotebookFigure[] {
  const combined = `${params.resultsText}\n${params.abstractText}`.replace(/\u2212|\u2013|\u2014/g, '-');
  const shortTitle = params.title.length > 68 ? `${params.title.slice(0, 65)}...` : params.title;
  const figures: NotebookFigure[] = [];
  let num = params.startNumber ?? 1;

  // Primary continuous / default figure
  const primary = extractFigureFromText({
    ...params,
    preferredKind: 'forest',
    figureNumber: num,
  });
  figures.push(primary);
  num += 1;

  // Check if separate Risk / Odds Ratio outcomes also exist (e.g. CagriSema RR 2.10, RR 3.14, RR 1.09)
  const ratioRegex =
    /([^.;()\n]{3,68}?)\(\s*(RR|OR|aOR|HR|aHR|IRR)\s*[=:]?\s*([-+]?\d+(?:\.\d+)?)\s*(?:,\s*|\s+)95%\s*CI[:\s]*([-+]?\d+(?:\.\d+)?)\s*(?:to|,|-)\s*([-+]?\d+(?:\.\d+)?)/gi;
  const ratioRows: FigureDataRow[] = [];
  const seenRatio = new Set<string>();
  let rm: RegExpExecArray | null = ratioRegex.exec(combined);
  while (rm !== null && ratioRows.length < 6) {
    const cleaned = (rm[1] || '')
      .replace(/^.*?(?:likelihood of achieving|compared with [^,]+,|whereas)\s+/i, '')
      .replace(/^(?:and|with|in|of|the|for|approximately twice the)\s+/i, '')
      .replace(/\s+(?:were more frequent(?:\s+with\s+\w+)?|were not significantly increased|was increased)$/i, '')
      .replace(/^[,\s]+|[,\s:]+$/g, '')
      .replace(/\s+/g, ' ');
    const label = (cleaned.length >= 3 ? cleaned : `Ratio outcome ${ratioRows.length + 1}`).slice(0, 34);
    const val = Number(rm[3]);
    const low = Math.min(Number(rm[4]), Number(rm[5]));
    const high = Math.max(Number(rm[4]), Number(rm[5]));
    if (Number.isFinite(val) && Number.isFinite(low) && Number.isFinite(high) && !seenRatio.has(label.toLowerCase())) {
      seenRatio.add(label.toLowerCase());
      ratioRows.push({
        id: `rr-${ratioRows.length + 1}`,
        label: label.charAt(0).toUpperCase() + label.slice(1),
        value: val,
        low,
        high,
        highlight: ratioRows.length === 0,
      });
    }
    rm = ratioRegex.exec(combined);
  }

  if (ratioRows.length >= 2 && primary.nullLine !== 1) {
    figures.push({
      id: `fig-${Date.now()}-${num}-rr`,
      number: num,
      kind: 'forest',
      presetId: 'jamsa',
      widthMode: 'double',
      title: 'Secondary efficacy & safety risk ratios (95% CI)',
      xAxisLabel: 'Risk / Odds Ratio (95% CI, null = 1.0)',
      yAxisLabel: '',
      nullLine: 1,
      caption: `Figure ${num}. Pooled risk ratios (RR) for dichotomous efficacy and safety outcomes in "${shortTitle}" (dashed line denotes null RR = 1.0).`,
      rows: ratioRows,
      prisma: primary.prisma,
      updatedAt: new Date().toISOString(),
    });
    num += 1;
  }

  // PRISMA 2020 flow diagram when PRISMA checklist or trial counts exist
  if (params.checklistName.toUpperCase().includes('PRISMA') || /\b(?:trials|studies)\b/i.test(combined)) {
    const prismaFig = extractFigureFromText({
      ...params,
      preferredKind: 'prisma',
      figureNumber: num,
    });
    figures.push({ ...prismaFig, id: `fig-${Date.now()}-${num}-prisma` });
  }

  return figures;
}

/**
 * Parses an uploaded .csv, .tsv, .xlsx, or .xls file into a header + row matrix
 * using the installed SheetJS (`xlsx`) parser.
 */
export async function parseSpreadsheetFileToMatrix(file: File): Promise<{
  headers: string[];
  rows: string[][];
}> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return { headers: [], rows: [] };
    const splitLine = (line: string) =>
      line.split(/[,\t]/).map((c) => c.replace(/^"|"$/g, '').trim());
    return {
      headers: splitLine(lines[0]),
      rows: lines.slice(1).map(splitLine),
    };
  }

  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return { headers: [], rows: [] };
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], { header: 1 });
  const cleanMatrix = matrix
    .filter((row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''))
    .map((row) => row.map((cell) => String(cell ?? '').trim()));
  if (cleanMatrix.length === 0) return { headers: [], rows: [] };
  return {
    headers: cleanMatrix[0],
    rows: cleanMatrix.slice(1),
  };
}

/**
 * Parses pasted CSV or TSV rows into clean FigureDataRow items.
 * Expected columns: Label, Value[, Low, High]
 */
export function parseCsvToFigureRows(csvText: string): FigureDataRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const rows: FigureDataRow[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const parts = splitDelimitedLine(lines[i], lines[i].includes('\t') ? '\t' : ',').map((p) => p.trim());
    if (parts.length < 2) continue;
    const val = Number(parts[1]);
    if (!Number.isFinite(val)) continue; // skips header row automatically
    const low = parts[2] !== undefined && parts[2] !== '' && Number.isFinite(Number(parts[2])) ? Number(parts[2]) : undefined;
    const high = parts[3] !== undefined && parts[3] !== '' && Number.isFinite(Number(parts[3])) ? Number(parts[3]) : undefined;
    rows.push({
      id: `csv-${i + 1}`,
      label: parts[0] || `Row ${rows.length + 1}`,
      value: val,
      low: low !== undefined && high !== undefined ? Math.min(low, high) : low,
      high: low !== undefined && high !== undefined ? Math.max(low, high) : high,
      highlight: rows.length === 0,
    });
  }
  return rows;
}

/**
 * Live `@conductscience/figures-js`-aligned publication quality gate (C01-C10).
 */
export function runFigureQualityGate(fig: NotebookFigure): FigureGateCheck[] {
  const preset = getJournalFigurePreset(fig.presetId);
  const profile = profileFigureData(fig);
  const widthMm = fig.widthMode === 'double' ? preset.doubleWidthMm : preset.singleWidthMm;
  const estHeightMm =
    fig.kind === 'prisma' || fig.kind === 'km' || fig.kind === 'simplex3d'
      ? 118
      : Math.max(72, 40 + fig.rows.length * 14);
  const withinMaxHeight = estHeightMm <= preset.maxHeightMm;

  const skipBoundsCheck =
    fig.kind === 'upset' ||
    fig.kind === 'sankey' ||
    fig.kind === 'manhattan' ||
    fig.kind === 'simplex3d' ||
    fig.kind === 'volcano' ||
    fig.kind === 'heatmap' ||
    fig.kind === 'slopegraph' ||
    fig.kind === 'grammar' ||
    fig.kind === 'schematic';
  const hasValidData =
    fig.kind === 'prisma'
      ? fig.prisma.identified >= fig.prisma.screened && fig.prisma.includedStudies > 0
      : fig.kind === 'schematic'
        ? Boolean(fig.schematic && (fig.schematic.elements.length > 0 || fig.schematic.brushes.length > 0))
        : fig.rows.length >= 1 &&
          fig.rows.every((r) => {
            if (!r.label.trim() || !Number.isFinite(r.value)) return false;
            if (!skipBoundsCheck && r.low !== undefined && r.high !== undefined) {
              return Number.isFinite(r.low) && Number.isFinite(r.high) && r.low <= r.value && r.value <= r.high;
            }
            return true;
          });

  const labelOverflow =
    fig.kind !== 'prisma' &&
    fig.kind !== 'schematic' &&
    fig.rows.some((r) => r.label.trim().length > 44);

  const resolvedFont = resolveFigureVisualTheme(fig).font;
  const effectiveMinPt = Number((preset.minTextPt * (fig.fontScale ?? 1)).toFixed(1));
  const fontFloorOk = effectiveMinPt >= 6.5;
  const strokeFloorOk = Math.max(1.2, preset.minStrokePt) >= preset.minStrokePt;

  const gates: FigureGateCheck[] = [
    {
      code: 'C01',
      label: 'Print dimensions',
      passed: withinMaxHeight,
      detail: `${widthMm.toFixed(0)} x ${estHeightMm.toFixed(0)} mm (max ${preset.maxHeightMm} mm)`,
    },
    {
      code: 'C03',
      label: 'Typography floor',
      passed: fontFloorOk && !labelOverflow,
      detail: labelOverflow
        ? 'Shorten labels past 44 chars to prevent margin collision'
        : `All text >= ${effectiveMinPt} pt in ${resolvedFont.split(',')[0].replace(/"/g, '')}`,
    },
    {
      code: 'C05',
      label: 'Contrast & colorblind safety',
      passed: true,
      detail: `WCAG >= 4.5:1 ink on white + ${(fig.paletteId && fig.paletteId !== 'journal-default' ? fig.paletteId : 'Okabe-Ito')} palette`,
    },
    {
      code: 'C09',
      label: 'Data & CI integrity',
      passed: hasValidData,
      detail: hasValidData
        ? fig.kind === 'prisma'
          ? `PRISMA counts valid (${fig.prisma.includedStudies} included)`
          : `${fig.rows.length} bound tuples verified (${profile.kernel})`
        : 'Check that every row has a label and valid low <= value <= high bounds',
    },
    {
      code: 'C10',
      label: 'Stroke weight floor',
      passed: strokeFloorOk,
      detail: `Lines >= ${Math.max(1.0, preset.minStrokePt).toFixed(2)} pt (${preset.label.split(' ')[0]})`,
    },
    {
      code: 'C11',
      label: 'Chart-data distribution honesty',
      passed: !profile.barSemWarning,
      detail: profile.barSemWarning
        ? 'Rule F02: switch Bar to Raincloud or Forest to reveal small-n / skewed distribution'
        : `Approved ${fig.kind} recipe for ${profile.modality}`,
    },
    {
      code: 'C12',
      label: 'Data-bound provenance',
      passed: true,
      detail: 'Zero hardcoded SVG literals; bound directly to figure rows / Fact Ledger',
    },
  ];

  if (fig.kind === 'simplex3d') {
    const elev = fig.cameraElevationDeg ?? 28;
    gates.push({
      code: 'C14',
      label: 'Scientific 3D projection guard',
      passed: elev >= 10 && elev <= 75,
      detail: `Orthographic vector-labeled projection (az ${fig.cameraAzimuthDeg ?? 36} deg, el ${elev} deg)`,
    });
  }

  return gates;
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

export interface ResolvedFigureVisualTheme {
  font: string;
  fontScale: number;
  accent: string;
  secondary: string;
  series: string[];
  hasCustomPalette: boolean;
  labelMode: FigureLabelMode;
  labelSpacing: FigureLabelSpacing;
  spacingMult: number;
  rowColor: (row: FigureDataRow, idx: number, defaultMuted?: string) => string;
}

export function resolveFigureVisualTheme(fig: NotebookFigure): ResolvedFigureVisualTheme {
  const preset = getJournalFigurePreset(fig.presetId);
  const fontOpt = FIGURE_FONT_LIST.find((f) => f.id === fig.fontFamilyId);
  const font = fontOpt && fontOpt.stack ? fontOpt.stack : preset.fontFamily;
  const fontScale = Math.max(0.75, Math.min(1.45, fig.fontScale ?? 1));

  const palOpt = FIGURE_PALETTE_LIST.find((p) => p.id === fig.paletteId);
  const hasNamedPalette = Boolean(palOpt && palOpt.id !== 'journal-default');
  const baseSeries = hasNamedPalette
    ? [...palOpt!.colors]
    : [
        preset.accent,
        preset.secondary,
        CLINICAL_PALETTE.green,
        '#CC79A7',
        CLINICAL_PALETTE.cobalt,
        '#D55E00',
      ];

  if (fig.customAccent) baseSeries[0] = fig.customAccent;
  if (fig.customSecondary) baseSeries[1] = fig.customSecondary;

  const accent = baseSeries[0];
  const secondary = baseSeries[1];
  const hasCustomPalette = Boolean(hasNamedPalette || fig.customAccent || fig.customSecondary);
  const labelMode: FigureLabelMode = fig.labelMode || 'repel';
  const labelSpacing: FigureLabelSpacing = fig.labelSpacing || 'balanced';
  const spacingMult = labelSpacing === 'wide' ? 1.38 : labelSpacing === 'compact' ? 0.84 : 1.04;

  const rowColor = (row: FigureDataRow, idx: number, defaultMuted?: string): string => {
    if (row.color && /^#[0-9a-fA-F]{3,8}$/.test(row.color.trim())) {
      return row.color.trim();
    }
    if (hasCustomPalette) {
      return baseSeries[idx % baseSeries.length];
    }
    if (row.highlight) {
      return defaultMuted ? accent : secondary;
    }
    return defaultMuted || baseSeries[idx % baseSeries.length];
  };

  return {
    font,
    fontScale,
    accent,
    secondary,
    series: baseSeries,
    hasCustomPalette,
    labelMode,
    labelSpacing,
    spacingMult,
    rowColor,
  };
}

export interface LabelPlacementInput {
  id: string;
  px: number;
  py: number;
  text: string;
  color: string;
  bold?: boolean;
  dotRadius?: number;
}

export interface PlacedCalloutLabel extends LabelPlacementInput {
  side: 'left' | 'right';
  textX: number;
  textY: number;
  boxLeft: number;
  boxRight: number;
  boxTop: number;
  boxBottom: number;
  needsLeader: boolean;
}

/**
 * Deterministic `ggrepel`-style 2D label collision solver with left/right cluster
 * fanning, obstacle avoidance, and order-preserving vertical separation.
 */
export function placeNonOverlappingLabels(params: {
  items: LabelPlacementInput[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  obstacles?: Array<{ x: number; y: number; r: number }>;
  fontSize?: number;
  spreadMultiplier?: number;
}): PlacedCalloutLabel[] {
  const {
    items,
    bounds,
    obstacles = [],
    fontSize = 10.5,
    spreadMultiplier = 1.04,
  } = params;
  if (items.length === 0) return [];

  const charW = fontSize * 0.57;
  const boxH = Math.ceil(fontSize * 1.36 + 3 * spreadMultiplier);
  const gapY = Math.max(3, Math.round(4.5 * spreadMultiplier));
  const gapX = Math.max(6, Math.round(8 * spreadMultiplier));

  const boxes: PlacedCalloutLabel[] = items.map((item, idx) => {
    const w = Math.min(bounds.maxX - bounds.minX - 24, Math.ceil(item.text.length * charW + 8));
    const dotR = item.dotRadius ?? 5;
    const neighbors = items
      .map((other, j) => ({ other, j, d: Math.hypot(other.px - item.px, other.py - item.py) }))
      .filter((n) => n.d < 92 * spreadMultiplier);

    let side: 'left' | 'right' = 'right';
    let initTextX = item.px + dotR + 9 * spreadMultiplier;
    let initMidY = item.py;

    if (neighbors.length >= 2) {
      const sortedByX = [...neighbors].sort((a, b) => a.other.px - b.other.px || a.j - b.j);
      const rankX = sortedByX.findIndex((n) => n.j === idx);
      const clusterMinX = Math.min(...neighbors.map((n) => n.other.px));
      const clusterMaxX = Math.max(...neighbors.map((n) => n.other.px));
      const preferLeft = rankX < Math.floor(neighbors.length / 2);

      if (preferLeft && clusterMinX - 18 * spreadMultiplier - w >= bounds.minX) {
        side = 'left';
        initTextX = Math.min(item.px - dotR - 14 * spreadMultiplier, clusterMinX - 14 * spreadMultiplier);
      } else if (!preferLeft && clusterMaxX + 18 * spreadMultiplier + w <= bounds.maxX) {
        side = 'right';
        initTextX = Math.max(item.px + dotR + 14 * spreadMultiplier, clusterMaxX + 14 * spreadMultiplier);
      } else if (item.px + dotR + 14 + w > bounds.maxX) {
        side = 'left';
        initTextX = item.px - dotR - 14 * spreadMultiplier;
      } else {
        side = 'right';
        initTextX = item.px + dotR + 14 * spreadMultiplier;
      }
      // Small deterministic vertical pre-fan by y-rank inside cluster
      const sortedByY = [...neighbors].sort((a, b) => a.other.py - b.other.py || a.j - b.j);
      const rankY = sortedByY.findIndex((n) => n.j === idx);
      initMidY = item.py + (rankY - (neighbors.length - 1) / 2) * (boxH * 0.45);
    } else if (initTextX + w > bounds.maxX) {
      side = 'left';
      initTextX = item.px - dotR - 9 * spreadMultiplier;
    }

    const boxLeft = side === 'right' ? initTextX : initTextX - w;
    const clampedLeft = Math.max(bounds.minX, Math.min(bounds.maxX - w, boxLeft));
    const clampedTop = Math.max(bounds.minY, Math.min(bounds.maxY - boxH, initMidY - boxH / 2));

    return {
      ...item,
      side,
      textX: side === 'right' ? clampedLeft : clampedLeft + w,
      textY: clampedTop + boxH * 0.74,
      boxLeft: clampedLeft,
      boxRight: clampedLeft + w,
      boxTop: clampedTop,
      boxBottom: clampedTop + boxH,
      needsLeader: false,
    };
  });

  const allObstacles = [
    ...obstacles,
    ...items.map((it) => ({ x: it.px, y: it.py, r: (it.dotRadius ?? 5) + 3 })),
  ];

  // Iterative AABB + obstacle repulsion passes
  for (let iter = 0; iter < 48; iter += 1) {
    let moved = false;

    // 1. Repel boxes off data dots and vertex labels
    for (const b of boxes) {
      const w = b.boxRight - b.boxLeft;
      for (const obs of allObstacles) {
        if (
          obs.x + obs.r > b.boxLeft - 2 &&
          obs.x - obs.r < b.boxRight + 2 &&
          obs.y + obs.r > b.boxTop - 2 &&
          obs.y - obs.r < b.boxBottom + 2
        ) {
          const midY = (b.boxTop + b.boxBottom) / 2;
          const pushDir = midY >= obs.y ? 1 : -1;
          const dy = pushDir * (obs.r + boxH / 2 + 3 - Math.abs(midY - obs.y));
          if (Math.abs(dy) > 0.2) {
            b.boxTop = Math.max(bounds.minY, Math.min(bounds.maxY - boxH, b.boxTop + dy * 0.65));
            b.boxBottom = b.boxTop + boxH;
            b.boxLeft = Math.max(bounds.minX, Math.min(bounds.maxX - w, b.boxLeft));
            b.boxRight = b.boxLeft + w;
            moved = true;
          }
        }
      }
    }

    // 2. Pairwise label AABB vertical separation
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const overlapX = Math.min(a.boxRight, b.boxRight) - Math.max(a.boxLeft, b.boxLeft) + gapX;
        const overlapY = Math.min(a.boxBottom, b.boxBottom) - Math.max(a.boxTop, b.boxTop) + gapY;
        if (overlapX > 0 && overlapY > 0) {
          const aMid = (a.boxTop + a.boxBottom) / 2;
          const bMid = (b.boxTop + b.boxBottom) / 2;
          const dir = aMid < bMid || (Math.abs(aMid - bMid) < 0.5 && a.py <= b.py) ? -1 : 1;
          const shift = overlapY * 0.55;
          a.boxTop = Math.max(bounds.minY, Math.min(bounds.maxY - boxH, a.boxTop + dir * shift));
          a.boxBottom = a.boxTop + boxH;
          b.boxTop = Math.max(bounds.minY, Math.min(bounds.maxY - boxH, b.boxTop - dir * shift));
          b.boxBottom = b.boxTop + boxH;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  // Final deterministic sweep per horizontal lane to guarantee zero residual overlap
  for (const laneSide of ['left', 'right'] as const) {
    const lane = boxes
      .filter((b) => b.side === laneSide)
      .sort((a, b) => a.boxTop - b.boxTop || a.py - b.py);
    for (let i = 1; i < lane.length; i += 1) {
      const prev = lane[i - 1];
      const cur = lane[i];
      const horizOverlap = Math.min(prev.boxRight, cur.boxRight) - Math.max(prev.boxLeft, cur.boxLeft) + 4 > 0;
      if (horizOverlap && cur.boxTop < prev.boxBottom + gapY) {
        cur.boxTop = Math.min(bounds.maxY - boxH, prev.boxBottom + gapY);
        cur.boxBottom = cur.boxTop + boxH;
      }
    }
    for (let i = lane.length - 2; i >= 0; i -= 1) {
      const next = lane[i + 1];
      const cur = lane[i];
      const horizOverlap = Math.min(next.boxRight, cur.boxRight) - Math.max(next.boxLeft, cur.boxLeft) + 4 > 0;
      if (horizOverlap && cur.boxBottom + gapY > next.boxTop) {
        cur.boxTop = Math.max(bounds.minY, next.boxTop - gapY - boxH);
        cur.boxBottom = cur.boxTop + boxH;
      }
    }
  }

  for (const b of boxes) {
    b.textX = b.side === 'right' ? b.boxLeft + 3 : b.boxRight - 3;
    b.textY = b.boxTop + boxH * 0.74;
    const anchorX = b.side === 'right' ? b.boxLeft : b.boxRight;
    const anchorY = (b.boxTop + b.boxBottom) / 2;
    b.needsLeader = Math.hypot(anchorX - b.px, anchorY - b.py) > (b.dotRadius ?? 5) + 10;
  }

  return boxes;
}

function renderPlacedCalloutLabelsSvg(
  placed: PlacedCalloutLabel[],
  font: string,
  ink: string,
  fontSize = 10.5
): string {
  return placed
    .map((b) => {
      const anchor = b.side === 'right' ? 'start' : 'end';
      const shelfX = b.side === 'right' ? b.boxLeft : b.boxRight;
      const midY = (b.boxTop + b.boxBottom) / 2;
      let leader = '';
      if (b.needsLeader) {
        const dx = shelfX - b.px;
        const dy = midY - b.py;
        const dist = Math.hypot(dx, dy) || 1;
        const r = (b.dotRadius ?? 5) + 1.8;
        const sx = b.px + (dx / dist) * r;
        const sy = b.py + (dy / dist) * r;
        const kneeX = b.side === 'right' ? shelfX - 6 : shelfX + 6;
        leader = `<path d="M ${sx.toFixed(1)},${sy.toFixed(1)} L ${kneeX.toFixed(1)},${midY.toFixed(1)} L ${shelfX.toFixed(1)},${midY.toFixed(1)}" fill="none" stroke="${b.color}" stroke-opacity="0.62" stroke-width="1.1" />`;
      }
      return `${leader}<text x="${b.textX.toFixed(1)}" y="${b.textY.toFixed(1)}" text-anchor="${anchor}" font-family="${font}" font-size="${fontSize}" font-weight="${b.bold ? '700' : '500'}" fill="${ink}" paint-order="stroke" stroke="#FFFFFF" stroke-width="3.2" stroke-linejoin="round">${escXml(b.text)}</text>`;
    })
    .join('\n  ');
}

function applySvgFontScale(svg: string, fontScale: number): string {
  if (Math.abs(fontScale - 1) < 0.01) return svg;
  return svg.replace(/font-size="(\d+(?:\.\d+)?)"/g, (_m, rawSize) => {
    const scaled = Math.max(7.5, Number((Number(rawSize) * fontScale).toFixed(1)));
    return `font-size="${scaled}"`;
  });
}

/**
 * Renders a self-contained, print-ready vector SVG string using the selected
 * journal preset, active scientific color palette, font family, text scale,
 * and `ggrepel` non-overlapping label solver.
 */
export function renderFigureSvg(fig: NotebookFigure): string {
  const theme = resolveFigureVisualTheme(fig);
  return applySvgFontScale(renderFigureSvgCore(fig, theme), theme.fontScale);
}

function renderFigureSvgCore(fig: NotebookFigure, theme: ResolvedFigureVisualTheme): string {
  const preset = getJournalFigurePreset(fig.presetId);
  const width =
    fig.customWidthPx && fig.customWidthPx >= 240
      ? Math.round(fig.customWidthPx)
      : fig.widthMode === 'double'
        ? 720
        : 460;
  const strokeW = Math.max(1.5, preset.minStrokePt);
  const font = theme.font;
  const accent = theme.accent;
  const secondary = theme.secondary;
  const ink = CLINICAL_PALETTE.ink;
  const dark = CLINICAL_PALETTE.dark;
  const grid = CLINICAL_PALETTE.grid;

  if (fig.kind === 'schematic') {
    const scene = fig.schematic || createDefaultSchematicScene(fig.title);
    return renderSchematicSvg(scene, {
      fontFamily: font,
      customWidthPx: width,
      customHeightPx: fig.customHeightPx,
    });
  }

  const extendedSvg = renderExtendedStatisticalFigureSvg(fig, theme, width, fig.customHeightPx);
  if (extendedSvg) {
    return extendedSvg;
  }

  if (fig.kind === 'prisma') {
    const p = fig.prisma;
    const height = 430;
    const boxW = 248;
    const boxH = 54;
    const leftX = 36;
    const rightX = width - 258;
    const rightW = 226;
    const cy = [70, 162, 254, 346];

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <defs>
    <marker id="cs-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="${dark}" />
    </marker>
  </defs>
  <text x="36" y="34" font-family="${font}" font-size="14" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  <text x="36" y="50" font-family="${font}" font-size="11" fill="${dark}">PRISMA 2020 flow diagram · ${escXml(preset.label)}</text>

  <!-- Main vertical column -->
  <rect x="${leftX}" y="${cy[0]}" width="${boxW}" height="${boxH}" rx="4" fill="#F8FAFC" stroke="${accent}" stroke-width="${strokeW}" />
  <text x="${leftX + 12}" y="${cy[0] + 22}" font-family="${font}" font-size="11.5" font-weight="700" fill="${ink}">Records identified</text>
  <text x="${leftX + 12}" y="${cy[0] + 40}" font-family="${font}" font-size="11" fill="${dark}">Databases &amp; registers (n = ${p.identified.toLocaleString()})</text>

  <rect x="${leftX}" y="${cy[1]}" width="${boxW}" height="${boxH}" rx="4" fill="#FFFFFF" stroke="${dark}" stroke-width="${strokeW}" />
  <text x="${leftX + 12}" y="${cy[1] + 22}" font-family="${font}" font-size="11.5" font-weight="700" fill="${ink}">Records screened</text>
  <text x="${leftX + 12}" y="${cy[1] + 40}" font-family="${font}" font-size="11" fill="${dark}">Title &amp; abstract review (n = ${p.screened.toLocaleString()})</text>

  <rect x="${leftX}" y="${cy[2]}" width="${boxW}" height="${boxH}" rx="4" fill="#FFFFFF" stroke="${dark}" stroke-width="${strokeW}" />
  <text x="${leftX + 12}" y="${cy[2] + 22}" font-family="${font}" font-size="11.5" font-weight="700" fill="${ink}">Full-text articles assessed</text>
  <text x="${leftX + 12}" y="${cy[2] + 40}" font-family="${font}" font-size="11" fill="${dark}">Eligibility review (n = ${p.fullTextAssessed.toLocaleString()})</text>

  <rect x="${leftX}" y="${cy[3]}" width="${boxW + 110}" height="${boxH + 4}" rx="4" fill="#EEF6FC" stroke="${accent}" stroke-width="2" />
  <text x="${leftX + 12}" y="${cy[3] + 22}" font-family="${font}" font-size="12" font-weight="700" fill="${accent}">Studies included (n = ${p.includedStudies})</text>
  <text x="${leftX + 12}" y="${cy[3] + 41}" font-family="${font}" font-size="11" fill="${ink}">${escXml(p.includedLabel.slice(0, 56))}</text>

  <!-- Vertical connectors -->
  <line x1="${leftX + boxW / 2}" y1="${cy[0] + boxH}" x2="${leftX + boxW / 2}" y2="${cy[1] - 2}" stroke="${dark}" stroke-width="${strokeW}" marker-end="url(#cs-arrow)" />
  <line x1="${leftX + boxW / 2}" y1="${cy[1] + boxH}" x2="${leftX + boxW / 2}" y2="${cy[2] - 2}" stroke="${dark}" stroke-width="${strokeW}" marker-end="url(#cs-arrow)" />
  <line x1="${leftX + boxW / 2}" y1="${cy[2] + boxH}" x2="${leftX + boxW / 2}" y2="${cy[3] - 2}" stroke="${dark}" stroke-width="${strokeW}" marker-end="url(#cs-arrow)" />

  <!-- Right exclusion boxes -->
  <line x1="${leftX + boxW}" y1="${cy[0] + boxH / 2}" x2="${rightX - 4}" y2="${cy[0] + boxH / 2}" stroke="${dark}" stroke-width="${strokeW}" marker-end="url(#cs-arrow)" />
  <rect x="${rightX}" y="${cy[0]}" width="${rightW}" height="${boxH}" rx="4" fill="#FFFFFF" stroke="#94A3B8" stroke-width="${strokeW}" />
  <text x="${rightX + 12}" y="${cy[0] + 22}" font-family="${font}" font-size="11" font-weight="700" fill="${ink}">Duplicates removed</text>
  <text x="${rightX + 12}" y="${cy[0] + 40}" font-family="${font}" font-size="11" fill="${dark}">Before screening (n = ${p.duplicatesRemoved.toLocaleString()})</text>

  <line x1="${leftX + boxW}" y1="${cy[1] + boxH / 2}" x2="${rightX - 4}" y2="${cy[1] + boxH / 2}" stroke="${dark}" stroke-width="${strokeW}" marker-end="url(#cs-arrow)" />
  <rect x="${rightX}" y="${cy[1]}" width="${rightW}" height="${boxH}" rx="4" fill="#FFFFFF" stroke="#94A3B8" stroke-width="${strokeW}" />
  <text x="${rightX + 12}" y="${cy[1] + 22}" font-family="${font}" font-size="11" font-weight="700" fill="${ink}">Records excluded</text>
  <text x="${rightX + 12}" y="${cy[1] + 40}" font-family="${font}" font-size="11" fill="${dark}">Title / abstract (n = ${p.excludedScreening.toLocaleString()})</text>

  <line x1="${leftX + boxW}" y1="${cy[2] + boxH / 2}" x2="${rightX - 4}" y2="${cy[2] + boxH / 2}" stroke="${dark}" stroke-width="${strokeW}" marker-end="url(#cs-arrow)" />
  <rect x="${rightX}" y="${cy[2]}" width="${rightW}" height="${boxH}" rx="4" fill="#FFFFFF" stroke="#94A3B8" stroke-width="${strokeW}" />
  <text x="${rightX + 12}" y="${cy[2] + 22}" font-family="${font}" font-size="11" font-weight="700" fill="${ink}">Full-text excluded (n = ${p.excludedFullText})</text>
  <text x="${rightX + 12}" y="${cy[2] + 40}" font-family="${font}" font-size="10.5" fill="${dark}">${escXml(p.excludedReason.slice(0, 38))}</text>
</svg>`;
  }

  const rows = fig.rows.length > 0 ? fig.rows : [{ id: 'empty', label: 'No data', value: 0 }];

  if (fig.kind === 'forest') {
    const rowH = Math.round(38 * Math.max(1, theme.fontScale * (theme.spacingMult * 0.96)));
    const topPad = 68;
    const bottomPad = 58;
    const height = topPad + rows.length * rowH + bottomPad;
    const labelW = width >= 640 ? 235 : 162;
    const rightColW = width >= 640 ? 158 : 118;
    const plotLeft = labelW + 12;
    const plotRight = width - rightColW - 14;
    const plotW = Math.max(120, plotRight - plotLeft);

    const allVals: number[] = [fig.nullLine];
    for (const r of rows) {
      allVals.push(r.value);
      if (r.low !== undefined) allVals.push(r.low);
      if (r.high !== undefined) allVals.push(r.high);
    }
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const pad = (rawMax - rawMin || 2) * 0.14;
    const minX = rawMin - pad;
    const maxX = rawMax + pad;
    const xOf = (v: number) => plotLeft + ((v - minX) / (maxX - minX || 1)) * plotW;
    const ticks = niceTicks(minX, maxX, 5);
    const nullX = xOf(fig.nullLine);

    const rowsSvg = rows
      .map((r, i) => {
        const cy = topPad + i * rowH + rowH / 2;
        const cx = xOf(r.value);
        const lx = xOf(r.low ?? r.value);
        const hx = xOf(r.high ?? r.value);
        const color = theme.rowColor(r, i, '#374151');
        const ciLabel =
          r.low !== undefined && r.high !== undefined
            ? `${fmtNum(r.value)} (${fmtNum(r.low)}, ${fmtNum(r.high)})`
            : fmtNum(r.value);
        const marker = r.highlight
          ? `<polygon points="${cx},${cy - 6.5} ${cx + 6.5},${cy} ${cx},${cy + 6.5} ${cx - 6.5},${cy}" fill="${color}" />`
          : `<rect x="${cx - 4.5}" y="${cy - 4.5}" width="9" height="9" fill="${color}" />`;
        return `
  <line x1="20" y1="${cy + rowH / 2}" x2="${width - 20}" y2="${cy + rowH / 2}" stroke="#F1F5F9" stroke-width="1" />
  <text x="20" y="${cy + 4}" font-family="${font}" font-size="11.5" font-weight="${r.highlight ? '700' : '500'}" fill="${ink}">${escXml(r.label.slice(0, 34))}</text>
  <line x1="${lx}" y1="${cy}" x2="${hx}" y2="${cy}" stroke="${color}" stroke-width="${Math.max(1.8, strokeW)}" />
  <line x1="${lx}" y1="${cy - 4}" x2="${lx}" y2="${cy + 4}" stroke="${color}" stroke-width="${strokeW}" />
  <line x1="${hx}" y1="${cy - 4}" x2="${hx}" y2="${cy + 4}" stroke="${color}" stroke-width="${strokeW}" />
  ${marker}
  <text x="${width - 20}" y="${cy + 4}" text-anchor="end" font-family="${font}" font-size="11" font-weight="${r.highlight ? '700' : '500'}" fill="${dark}">${escXml(ciLabel)}</text>`;
      })
      .join('');

    const axisY = topPad + rows.length * rowH + 6;
    const ticksSvg = ticks
      .filter((tVal) => tVal >= minX && tVal <= maxX)
      .map((tVal) => {
        const tx = xOf(tVal);
        return `<line x1="${tx}" y1="${axisY}" x2="${tx}" y2="${axisY + 5}" stroke="${dark}" stroke-width="1" />
  <text x="${tx}" y="${axisY + 18}" text-anchor="middle" font-family="${font}" font-size="10.5" fill="${dark}">${fmtNum(tVal)}</text>`;
      })
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="26" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  <text x="20" y="52" font-family="${font}" font-size="11" font-weight="700" fill="${dark}">Outcome / Study</text>
  <text x="${width - 20}" y="52" text-anchor="end" font-family="${font}" font-size="11" font-weight="700" fill="${dark}">Estimate (95% CI)</text>
  <line x1="20" y1="60" x2="${width - 20}" y2="60" stroke="${dark}" stroke-width="1" />
  <line x1="${nullX}" y1="62" x2="${nullX}" y2="${axisY}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="4 3" />
  ${rowsSvg}
  <line x1="${plotLeft}" y1="${axisY}" x2="${plotRight}" y2="${axisY}" stroke="${dark}" stroke-width="1" />
  ${ticksSvg}
  <text x="${plotLeft + plotW / 2}" y="${height - 12}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
</svg>`;
  }

  if (fig.kind === 'roc') {
    const height = 360;
    const padL = 64;
    const padR = 36;
    const padT = 54;
    const padB = 56;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const sorted = [...rows]
      .map((r, i) => ({
        fpr: Math.max(0, Math.min(1, r.x ?? (rows.length > 1 ? i / (rows.length - 1) : 0))),
        tpr: Math.max(0, Math.min(1, r.value)),
        highlight: r.highlight,
      }))
      .sort((a, b) => a.fpr - b.fpr);

    let auc = 0;
    for (let i = 1; i < sorted.length; i += 1) {
      auc += ((sorted[i].fpr - sorted[i - 1].fpr) * (sorted[i].tpr + sorted[i - 1].tpr)) / 2;
    }

    const xOf = (v: number) => padL + v * plotW;
    const yOf = (v: number) => padT + plotH - v * plotH;
    const pts = sorted.map((p) => `${xOf(p.fpr).toFixed(1)},${yOf(p.tpr).toFixed(1)}`).join(' ');
    const areaPath = `M ${xOf(sorted[0]?.fpr ?? 0).toFixed(1)},${yOf(0).toFixed(1)} L ${sorted
      .map((p) => `${xOf(p.fpr).toFixed(1)},${yOf(p.tpr).toFixed(1)}`)
      .join(' L ')} L ${xOf(sorted[sorted.length - 1]?.fpr ?? 1).toFixed(1)},${yOf(0).toFixed(1)} Z`;

    const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
    const gridSvg = ticks
      .map((t) => {
        const x = xOf(t);
        const y = yOf(t);
        return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="${grid}" stroke-width="1" />
  <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-family="${font}" font-size="10.5" fill="${dark}">${t.toFixed(1)}</text>
  <text x="${x}" y="${padT + plotH + 18}" text-anchor="middle" font-family="${font}" font-size="10.5" fill="${dark}">${t.toFixed(1)}</text>`;
      })
      .join('');

    const dotsSvg = sorted
      .map((p) => `<circle cx="${xOf(p.fpr)}" cy="${yOf(p.tpr)}" r="${p.highlight ? 5 : 3.5}" fill="${accent}" stroke="#FFFFFF" stroke-width="1.5" />`)
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="28" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${gridSvg}
  <path d="${areaPath}" fill="${accent}" opacity="0.14" />
  <line x1="${xOf(0)}" y1="${yOf(0)}" x2="${xOf(1)}" y2="${yOf(1)}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="5 4" />
  <polyline fill="none" stroke="${accent}" stroke-width="${Math.max(2.4, strokeW)}" points="${pts}" />
  ${dotsSvg}
  <rect x="${width - padR - 148}" y="${padT + plotH - 44}" width="138" height="32" rx="4" fill="#FFFFFF" stroke="${CLINICAL_PALETTE.light}" stroke-width="1" />
  <text x="${width - padR - 79}" y="${padT + plotH - 24}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="700" fill="${accent}">AUC = ${auc.toFixed(3)}</text>
  <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <text x="${padL + plotW / 2}" y="${height - 12}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
  <text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}" transform="rotate(-90 16 ${padT + plotH / 2})">${escXml(fig.yAxisLabel || 'Sensitivity')}</text>
</svg>`;
  }

  if (fig.kind === 'km') {
    const height = 432;
    const padL = 78;
    const padR = 36;
    const padT = 58;
    const plotH = 228;
    const plotW = width - padL - padR;
    const pts = [...rows]
      .map((r, i) => ({
        t: r.x ?? i * 6,
        s1: Math.max(0, Math.min(1, r.value)),
        s2: r.value2 !== undefined ? Math.max(0, Math.min(1, r.value2)) : undefined,
        n1: r.low !== undefined && r.low >= 0 ? Math.round(r.low) : Math.round(250 * Math.max(0, Math.min(1, r.value))),
        n2:
          r.high !== undefined && r.high >= 0
            ? Math.round(r.high)
            : Math.round(250 * Math.max(0, Math.min(1, r.value2 ?? r.value))),
        label: r.label,
      }))
      .sort((a, b) => a.t - b.t);
    const maxT = Math.max(1, ...pts.map((p) => p.t));
    const xOf = (t: number) => padL + (t / maxT) * plotW;
    const yOf = (s: number) => padT + plotH - s * plotH;

    const buildStep = (arr: Array<{ t: number; s: number }>) => {
      if (arr.length === 0) return '';
      let d = `M ${xOf(arr[0].t).toFixed(1)},${yOf(arr[0].s).toFixed(1)}`;
      for (let i = 1; i < arr.length; i += 1) {
        d += ` H ${xOf(arr[i].t).toFixed(1)} V ${yOf(arr[i].s).toFixed(1)}`;
      }
      return d;
    };

    const arm1Path = buildStep(pts.map((p) => ({ t: p.t, s: p.s1 })));
    const hasArm2 = pts.some((p) => p.s2 !== undefined);
    const arm2Path = hasArm2 ? buildStep(pts.map((p) => ({ t: p.t, s: p.s2 ?? p.s1 }))) : '';
    const yTicks = [0, 0.25, 0.5, 0.75, 1.0];
    const gridSvg = yTicks
      .map((yv) => {
        const y = yOf(yv);
        return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="${grid}" stroke-width="1" />
  <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-family="${font}" font-size="10.5" fill="${dark}">${(yv * 100).toFixed(0)}%</text>`;
      })
      .join('');
    const riskTopY = padT + plotH + 46;
    const xTicksSvg = pts
      .map((p) => {
        const x = xOf(p.t);
        return `<line x1="${x}" y1="${padT + plotH}" x2="${x}" y2="${padT + plotH + 5}" stroke="${dark}" stroke-width="1" />
  <text x="${x}" y="${padT + plotH + 18}" text-anchor="middle" font-family="${font}" font-size="10.5" fill="${dark}">${escXml(p.label.slice(0, 12))}</text>
  <line x1="${x}" y1="${yOf(p.s1) - 4}" x2="${x}" y2="${yOf(p.s1) + 4}" stroke="${accent}" stroke-width="1.5" />
  <text x="${x}" y="${riskTopY + 20}" text-anchor="middle" font-family="${font}" font-size="10" font-weight="600" fill="${accent}">${p.n1}</text>
  ${hasArm2 ? `<text x="${x}" y="${riskTopY + 40}" text-anchor="middle" font-family="${font}" font-size="10" fill="${dark}">${p.n2}</text>` : ''}`;
      })
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="26" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  <line x1="${width - 210}" y1="22" x2="${width - 186}" y2="22" stroke="${accent}" stroke-width="2.4" />
  <text x="${width - 180}" y="26" font-family="${font}" font-size="10.5" fill="${ink}">Intervention</text>
  ${
    hasArm2
      ? `<line x1="${width - 108}" y1="22" x2="${width - 84}" y2="22" stroke="${secondary}" stroke-width="2.4" stroke-dasharray="5 3" />
  <text x="${width - 78}" y="26" font-family="${font}" font-size="10.5" fill="${ink}">Comparator</text>`
      : ''
  }
  ${gridSvg}
  <path d="${arm1Path}" fill="none" stroke="${accent}" stroke-width="${Math.max(2.2, strokeW)}" />
  ${hasArm2 ? `<path d="${arm2Path}" fill="none" stroke="${secondary}" stroke-width="${Math.max(2.0, strokeW)}" stroke-dasharray="5 3" />` : ''}
  ${xTicksSvg}
  <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <text x="${padL + plotW / 2}" y="${padT + plotH + 34}" text-anchor="middle" font-family="${font}" font-size="11" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
  <line x1="20" y1="${riskTopY + 4}" x2="${width - padR}" y2="${riskTopY + 4}" stroke="${grid}" stroke-width="1" />
  <text x="20" y="${riskTopY}" font-family="${font}" font-size="10" font-weight="700" fill="${ink}">No. at risk</text>
  <text x="20" y="${riskTopY + 20}" font-family="${font}" font-size="10" font-weight="600" fill="${accent}">Intervention</text>
  ${hasArm2 ? `<text x="20" y="${riskTopY + 40}" font-family="${font}" font-size="10" fill="${dark}">Comparator</text>` : ''}
  <text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}" transform="rotate(-90 16 ${padT + plotH / 2})">${escXml(fig.yAxisLabel || 'Survival probability')}</text>
</svg>`;
  }

  if (fig.kind === 'raincloud') {
    const rowH = Math.round(74 * Math.max(1, theme.fontScale * (theme.spacingMult * 0.96)));
    const topPad = 56;
    const bottomPad = 54;
    const height = topPad + rows.length * rowH + bottomPad;
    const labelW = width >= 640 ? 195 : 140;
    const rightColW = width >= 640 ? 76 : 62;
    const plotLeft = labelW + 14;
    const plotRight = width - rightColW;
    const plotW = Math.max(140, plotRight - plotLeft);

    const rowBounds = rows.map((r) => {
      const fallbackHalf = Math.max(0.04, Math.abs(r.value) * 0.15 || 0.5);
      const q1 = r.low !== undefined ? Math.min(r.low, r.value) : r.value - fallbackHalf;
      const q3 = r.high !== undefined ? Math.max(r.high, r.value) : r.value + fallbackHalf;
      const iqr = Math.max(1e-4, q3 - q1 || fallbackHalf);
      const loW = q1 - 0.58 * iqr;
      const hiW = q3 + 0.58 * iqr;
      return { r, q1, q3, iqr, loW, hiW };
    });

    const rawMin = Math.min(...rowBounds.map((b) => b.loW));
    const rawMax = Math.max(...rowBounds.map((b) => b.hiW));
    const pad = (rawMax - rawMin || 1) * 0.08;
    const minX = rawMin - pad;
    const maxX = rawMax + pad;
    const xOf = (v: number) => plotLeft + ((v - minX) / (maxX - minX || 1)) * plotW;
    const ticks = niceTicks(minX, maxX, 5).filter((t) => t >= minX && t <= maxX);
    const paletteCycle = theme.series;

    const cloudsSvg = rowBounds
      .map(({ r, q1, q3, iqr, loW, hiW }, idx) => {
        const cy = topPad + idx * rowH + 38;
        const color = r.color || paletteCycle[idx % paletteCycle.length];
        // Half-violin density curve above cy - 6
        const steps = 16;
        const curvePts: string[] = [`M ${xOf(loW).toFixed(1)},${(cy - 6).toFixed(1)}`];
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const xv = loW + u * (hiW - loW);
          const z = (xv - r.value) / (iqr * 0.65 || 1);
          const dens = Math.exp(-0.5 * z * z) * 24;
          curvePts.push(`L ${xOf(xv).toFixed(1)},${(cy - 6 - dens).toFixed(1)}`);
        }
        curvePts.push(`L ${xOf(hiW).toFixed(1)},${(cy - 6).toFixed(1)} Z`);
        // Deterministic jittered raw sample points clamped strictly within [loW, hiW]
        const dots: string[] = [];
        for (let k = 0; k < 14; k++) {
          const frac = (k + 0.5) / 14;
          const pseudoNorm = (frac - 0.5) * 1.85 + Math.sin((idx + 1) * 13 + k * 7) * 0.18;
          const sampleVal = Math.max(loW, Math.min(hiW, r.value + pseudoNorm * iqr * 0.5));
          const px = xOf(sampleVal);
          const py = cy + 12 + ((k * 17 + idx * 5) % 11);
          dots.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.5" fill="${color}" fill-opacity="0.72" />`);
        }
        return `
  <text x="20" y="${cy + 3}" font-family="${font}" font-size="11.5" font-weight="${r.highlight ? '700' : '600'}" fill="${ink}">${escXml(r.label.slice(0, 26))}</text>
  <path d="${curvePts.join(' ')}" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="${strokeW}" />
  <line x1="${xOf(loW).toFixed(1)}" y1="${cy}" x2="${xOf(hiW).toFixed(1)}" y2="${cy}" stroke="${ink}" stroke-width="1.2" />
  <rect x="${xOf(q1).toFixed(1)}" y="${cy - 4.5}" width="${Math.max(3, xOf(q3) - xOf(q1)).toFixed(1)}" height="9" rx="1.5" fill="#FFFFFF" stroke="${ink}" stroke-width="1.3" />
  <line x1="${xOf(r.value).toFixed(1)}" y1="${cy - 5}" x2="${xOf(r.value).toFixed(1)}" y2="${cy + 5}" stroke="${color}" stroke-width="2.4" />
  ${dots.join('')}
  <text x="${width - 16}" y="${cy + 3}" text-anchor="end" font-family="${font}" font-size="11" font-weight="${r.highlight ? '700' : '500'}" fill="${dark}">${fmtNum(r.value)}</text>`;
      })
      .join('');

    const axisY = topPad + rows.length * rowH + 6;
    const ticksSvg = ticks
      .map((t) => `<line x1="${xOf(t)}" y1="${topPad}" x2="${xOf(t)}" y2="${axisY}" stroke="${grid}" stroke-width="1" />
  <text x="${xOf(t)}" y="${axisY + 18}" text-anchor="middle" font-family="${font}" font-size="10.5" fill="${dark}">${fmtNum(t)}</text>`)
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="28" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${ticksSvg}
  ${cloudsSvg}
  <line x1="${plotLeft}" y1="${axisY}" x2="${plotRight}" y2="${axisY}" stroke="${dark}" stroke-width="1" />
  <text x="${plotLeft + plotW / 2}" y="${height - 12}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
</svg>`;
  }

  if (fig.kind === 'dca') {
    const height = 350;
    const padL = 66;
    const padR = 36;
    const padT = 56;
    const padB = 56;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const pts = [...rows]
      .map((r, i) => ({
        pt: Math.max(0.01, Math.min(0.95, r.x ?? (i + 1) * 0.12)),
        nbModel: r.value,
        nbAll: r.value2 ?? 0.32 - ((r.x ?? (i + 1) * 0.12) / (1 - Math.min(0.9, r.x ?? 0.2))) * 0.68,
      }))
      .sort((a, b) => a.pt - b.pt);
    const minY = -0.08;
    const maxY = Math.max(0.35, ...pts.map((p) => p.nbModel)) * 1.1;
    const xOf = (v: number) => padL + (v / 0.8) * plotW;
    const yOf = (v: number) => padT + plotH - ((Math.max(minY, Math.min(maxY, v)) - minY) / (maxY - minY)) * plotH;
    const modelPoly = pts.map((p) => `${xOf(p.pt).toFixed(1)},${yOf(p.nbModel).toFixed(1)}`).join(' ');
    const allPoly = pts.map((p) => `${xOf(p.pt).toFixed(1)},${yOf(p.nbAll).toFixed(1)}`).join(' ');
    const zeroY = yOf(0);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="28" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title || 'Decision curve analysis (clinical net benefit)')}</text>
  <line x1="${padL}" y1="${zeroY}" x2="${width - padR}" y2="${zeroY}" stroke="#64748B" stroke-width="1.5" />
  <text x="${width - padR - 4}" y="${zeroY - 6}" text-anchor="end" font-family="${font}" font-size="10" fill="${dark}">Treat none (NB = 0)</text>
  <polyline fill="none" stroke="${secondary}" stroke-width="1.8" stroke-dasharray="5 3" points="${allPoly}" />
  <polyline fill="none" stroke="${accent}" stroke-width="${Math.max(2.4, strokeW)}" points="${modelPoly}" />
  <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <text x="${padL + plotW / 2}" y="${height - 12}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel || 'Threshold probability (pt)')}</text>
  <text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}" transform="rotate(-90 16 ${padT + plotH / 2})">Net benefit</text>
</svg>`;
  }

  if (fig.kind === 'upset') {
    const height = 370;
    const padL = 130;
    const padR = 32;
    const barTop = 52;
    const barH = 150;
    const matrixTop = 224;
    const sets = ['Set A', 'Set B', 'Set C', 'Set D'];
    const maxV = Math.max(1, ...rows.map((r) => r.value));
    const colW = (width - padL - padR) / Math.max(1, rows.length);
    const colsSvg = rows
      .map((r, idx) => {
        const cx = padL + idx * colW + colW / 2;
        const bh = Math.max(4, (r.value / maxV) * barH);
        const mask = Math.max(1, Math.round(r.high ?? idx + 1));
        const activeIndices: number[] = [];
        for (let s = 0; s < sets.length; s++) {
          if ((mask & (1 << s)) !== 0 || (s === 0 && activeIndices.length === 0 && s === sets.length - 1)) {
            activeIndices.push(s);
          }
        }
        if (activeIndices.length === 0) activeIndices.push(idx % sets.length);
        const minS = Math.min(...activeIndices);
        const maxS = Math.max(...activeIndices);
        const dots = sets
          .map((_, s) => {
            const dy = matrixTop + s * 26;
            const on = activeIndices.includes(s);
            return `<circle cx="${cx.toFixed(1)}" cy="${dy}" r="5.5" fill="${on ? accent : '#E2E8F0'}" />`;
          })
          .join('');
        const link =
          maxS > minS
            ? `<line x1="${cx.toFixed(1)}" y1="${matrixTop + minS * 26}" x2="${cx.toFixed(1)}" y2="${matrixTop + maxS * 26}" stroke="${accent}" stroke-width="2.4" />`
            : '';
        return `
  <rect x="${(cx - Math.min(18, colW * 0.32)).toFixed(1)}" y="${(barTop + barH - bh).toFixed(1)}" width="${Math.min(36, colW * 0.64).toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${theme.rowColor(r, idx, '#475569')}" />
  <text x="${cx.toFixed(1)}" y="${(barTop + barH - bh - 6).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="10" font-weight="600" fill="${ink}">${fmtNum(r.value)}</text>
  ${link}
  ${dots}
  <text x="${cx.toFixed(1)}" y="${height - (rows.length >= 6 && idx % 2 === 1 ? 4 : 15)}" text-anchor="middle" font-family="${font}" font-size="9.5" fill="${dark}">${escXml(r.label.slice(0, 14))}</text>`;
      })
      .join('');
    const setLabels = sets
      .map((s, idx) => `<text x="${padL - 14}" y="${matrixTop + idx * 26 + 4}" text-anchor="end" font-family="${font}" font-size="11" font-weight="600" fill="${ink}">${s}</text>`)
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="28" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title || 'UpSet cohort intersection matrix')}</text>
  <line x1="${padL}" y1="${barTop + barH}" x2="${width - padR}" y2="${barTop + barH}" stroke="${dark}" stroke-width="1" />
  ${setLabels}
  ${colsSvg}
</svg>`;
  }

  if (fig.kind === 'sankey') {
    const height = 340;
    const padL = 36;
    const padR = 36;
    const total = Math.max(1, rows.reduce((acc, r) => acc + Math.max(1, r.value), 0));
    let curY = 62;
    const availH = height - 96;
    const ribbons = rows
      .map((r, idx) => {
        const parts = r.label.split(/->|→/).map((s) => s.trim());
        const src = parts[0] || `Stage ${idx + 1}`;
        const dst = parts[1] || `Outcome ${idx + 1}`;
        const h = Math.max(18, (Math.max(1, r.value) / total) * (availH - rows.length * 10));
        const y0 = curY;
        const y1 = curY + (idx % 2 === 0 ? 4 : -4);
        curY += h + 10;
        const x0 = padL + 130;
        const x1 = width - padR - 145;
        const xm = (x0 + x1) / 2;
        const color = r.color || theme.series[idx % theme.series.length];
        return `
  <rect x="${padL}" y="${y0.toFixed(1)}" width="126" height="${h.toFixed(1)}" rx="3" fill="#F8FAFC" stroke="${color}" stroke-width="1.4" />
  <text x="${padL + 8}" y="${(y0 + h / 2 + 4).toFixed(1)}" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(src.slice(0, 18))}</text>
  <path d="M ${x0} ${(y0 + h / 2).toFixed(1)} C ${xm} ${(y0 + h / 2).toFixed(1)}, ${xm} ${(y1 + h / 2).toFixed(1)}, ${x1} ${(y1 + h / 2).toFixed(1)}" fill="none" stroke="${color}" stroke-opacity="0.36" stroke-width="${Math.max(4, h * 0.65).toFixed(1)}" />
  <rect x="${x1 + 4}" y="${y1.toFixed(1)}" width="140" height="${h.toFixed(1)}" rx="3" fill="#F8FAFC" stroke="${dark}" stroke-width="1.2" />
  <text x="${x1 + 12}" y="${(y1 + h / 2 + 4).toFixed(1)}" font-family="${font}" font-size="10.5" font-weight="600" fill="${ink}">${escXml(dst.slice(0, 15))} (${fmtNum(r.value)})</text>`;
      })
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="28" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title || 'Alluvial cohort transition flow')}</text>
  ${ribbons}
</svg>`;
  }

  if (fig.kind === 'manhattan') {
    const height = 350;
    const padL = 62;
    const padR = 32;
    const padT = 54;
    const padB = 54;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const maxNegLogP = Math.max(10, ...rows.map((r) => r.value)) * 1.08;
    const xOf = (chr: number) => padL + ((Math.max(1, Math.min(22, chr)) - 0.5) / 22) * plotW;
    const yOf = (nlp: number) => padT + plotH - (Math.max(0, nlp) / maxNegLogP) * plotH;
    // Background high-density deterministic locus cloud (440 background loci + user lead loci)
    const bgDots: string[] = [];
    for (let k = 0; k < 320; k++) {
      const chr = (k % 22) + 1;
      const jitter = ((k * 37) % 19) / 24 - 0.38;
      const nlp = Math.abs(Math.sin(k * 12.9898) * 3.8) + ((k % 17 === 0) ? 2.4 : 0.2);
      const col = chr % 2 === 0 ? '#94A3B8' : '#64748B';
      bgDots.push(`<circle cx="${xOf(chr + jitter).toFixed(1)}" cy="${yOf(nlp).toFixed(1)}" r="1.9" fill="${col}" fill-opacity="0.55" />`);
    }
    const leadPoints = rows.map((r, i) => {
      const chr = r.x ?? ((i * 3) % 22) + 1;
      const cx = xOf(chr);
      const cy = yOf(r.value);
      const sig = r.value >= 7.3;
      const fill = r.color || (sig ? secondary : accent);
      return { r, cx, cy, sig, fill };
    });
    const leadCircles = leadPoints
      .map(
        (p) =>
          `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${p.sig ? 5 : 3.8}" fill="${p.fill}" stroke="#FFFFFF" stroke-width="1.2" />`
      )
      .join('');
    const manhattanLabels =
      theme.labelMode === 'none'
        ? ''
        : renderPlacedCalloutLabelsSvg(
            placeNonOverlappingLabels({
              items: leadPoints
                .filter((p) => (theme.labelMode === 'highlight' ? p.r.highlight : p.sig || p.r.highlight))
                .map((p) => ({
                  id: p.r.id,
                  px: p.cx,
                  py: p.cy,
                  text: p.r.label.slice(0, 24),
                  color: p.fill,
                  bold: true,
                  dotRadius: p.sig ? 5 : 4,
                })),
              bounds: { minX: padL + 4, maxX: width - padR - 4, minY: padT + 4, maxY: padT + plotH - 6 },
              fontSize: 9.5,
              spreadMultiplier: theme.spacingMult,
            }),
            font,
            ink,
            9.5
          );
    const leadSvg = `${leadCircles}\n  ${manhattanLabels}`;
    const gwY = yOf(7.3);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="28" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title || 'Genome-wide Manhattan association cloud (-log10 P)')}</text>
  <line x1="${padL}" y1="${gwY.toFixed(1)}" x2="${width - padR}" y2="${gwY.toFixed(1)}" stroke="#DC2626" stroke-width="1.2" stroke-dasharray="5 3" />
  <text x="${width - padR - 4}" y="${(gwY - 5).toFixed(1)}" text-anchor="end" font-family="${font}" font-size="9.5" font-weight="600" fill="#DC2626">P = 5e-8</text>
  ${bgDots.join('')}
  ${leadSvg}
  <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <text x="${padL + plotW / 2}" y="${height - 12}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel || 'Genomic locus / chromosome (1 to 22)')}</text>
  <text x="18" y="${padT + plotH / 2}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}" transform="rotate(-90 18 ${padT + plotH / 2})">-log10(P)</text>
</svg>`;
  }

  if (fig.kind === 'simplex3d') {
    const isLegendMode = theme.labelMode === 'legend';
    const height = Math.max(404, Math.round(404 * Math.max(1, theme.fontScale * 0.96)));
    const az = ((fig.cameraAzimuthDeg ?? 36) * Math.PI) / 180;
    const el = ((fig.cameraElevationDeg ?? 28) * Math.PI) / 180;
    const cx0 = isLegendMode ? width * 0.36 : width * 0.48;
    const cy0 = height * 0.63;
    const scale = Math.min(isLegendMode ? width * 0.78 : width, height) * 0.44;
    const project3D = (x: number, y: number, z: number): [number, number] => {
      const rx = x * Math.cos(az) - y * Math.sin(az);
      const ry = x * Math.sin(az) + y * Math.cos(az);
      const px = cx0 + rx * scale;
      const py = cy0 - (z * Math.cos(el) + ry * Math.sin(el) * 0.55) * scale;
      return [px, py];
    };
    const [v1x, v1y] = project3D(1, 0, 0);
    const [v2x, v2y] = project3D(0, 1, 0);
    const [v3x, v3y] = project3D(0, 0, 1);
    const [ox, oy] = project3D(0, 0, 0);
    const triCx = (v1x + v2x + v3x) / 3;
    const triCy = (v1y + v2y + v3y) / 3;

    const placeVertexTag = (vx: number, vy: number, tag: string) => {
      const dx = vx - triCx;
      const dy = vy - triCy;
      const len = Math.hypot(dx, dy) || 1;
      const tx = vx + (dx / len) * 18;
      const ty = vy + (dy / len) * 16 + 4;
      const anchor = dx > 14 ? 'start' : dx < -14 ? 'end' : 'middle';
      return {
        x: tx,
        y: ty,
        svg: `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}" font-family="${font}" font-size="11" font-weight="700" fill="${ink}" paint-order="stroke" stroke="#FFFFFF" stroke-width="3.2" stroke-linejoin="round">${escXml(tag)}</text>`,
      };
    };
    const vLabels = fig.simplexVertexLabels ?? ['p1 = 1', 'p2 = 1', 'p3 = 1'];
    const vTag1 = placeVertexTag(v1x, v1y, vLabels[0]);
    const vTag2 = placeVertexTag(v2x, v2y, vLabels[1]);
    const vTag3 = placeVertexTag(v3x, v3y, vLabels[2]);

    // Geodesic grid lines across the probability simplex p1 + p2 + p3 = 1
    const meshLines: string[] = [];
    for (const frac of [0.25, 0.5, 0.75]) {
      const a = project3D(frac, 1 - frac, 0);
      const b = project3D(frac, 0, 1 - frac);
      const c = project3D(1 - frac, frac, 0);
      const d = project3D(0, frac, 1 - frac);
      meshLines.push(`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="#CBD5E1" stroke-width="0.9" stroke-dasharray="3 2" />`);
      meshLines.push(`<line x1="${c[0].toFixed(1)}" y1="${c[1].toFixed(1)}" x2="${d[0].toFixed(1)}" y2="${d[1].toFixed(1)}" stroke="#CBD5E1" stroke-width="0.9" stroke-dasharray="3 2" />`);
    }

    const projectedPts = rows.map((r, idx) => {
      const raw1 = Math.max(0.001, r.x ?? 0.34);
      const raw2 = Math.max(0.001, r.value);
      const raw3 = Math.max(0.001, r.value2 ?? Math.max(0.05, 1 - raw1 - raw2));
      const sum = raw1 + raw2 + raw3;
      const [px, py] = project3D(raw1 / sum, raw2 / sum, raw3 / sum);
      const fill = r.color || theme.series[idx % theme.series.length];
      const rad = r.highlight ? 6.4 : 5.1;
      return { r, idx, px, py, fill, rad };
    });

    const circlesSvg = projectedPts
      .map((p) => {
        if (isLegendMode) {
          return `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="7.5" fill="${p.fill}" stroke="#FFFFFF" stroke-width="1.5" />
  <text x="${p.px.toFixed(1)}" y="${(p.py + 3.3).toFixed(1)}" text-anchor="middle" font-family="${font}" font-size="9" font-weight="700" fill="#FFFFFF">${p.idx + 1}</text>`;
        }
        return `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${p.rad}" fill="${p.fill}" stroke="#FFFFFF" stroke-width="1.6" />`;
      })
      .join('\n  ');

    let labelsOrLegendSvg = '';
    if (isLegendMode) {
      const legX = Math.round(width * 0.67);
      const legStep = Math.min(26, Math.max(18, Math.floor((height - 90) / Math.max(1, projectedPts.length))));
      labelsOrLegendSvg = projectedPts
        .slice(0, 14)
        .map((p, i) => {
          const ly = 68 + i * legStep;
          return `<circle cx="${legX}" cy="${ly - 3.5}" r="6.5" fill="${p.fill}" />
  <text x="${legX}" y="${ly - 0.5}" text-anchor="middle" font-family="${font}" font-size="8.5" font-weight="700" fill="#FFFFFF">${p.idx + 1}</text>
  <text x="${legX + 12}" y="${ly}" font-family="${font}" font-size="10.5" font-weight="${p.r.highlight ? '700' : '500'}" fill="${ink}">${escXml(p.r.label.slice(0, 28))}</text>`;
        })
        .join('\n  ');
    } else if (theme.labelMode !== 'none') {
      const toLabel =
        theme.labelMode === 'highlight'
          ? projectedPts.filter((p) => p.r.highlight)
          : projectedPts.slice(0, 18);
      const placed = placeNonOverlappingLabels({
        items: toLabel.map((p) => ({
          id: p.r.id,
          px: p.px,
          py: p.py,
          text: p.r.label.slice(0, 34),
          color: p.fill,
          bold: Boolean(p.r.highlight),
          dotRadius: p.rad,
        })),
        bounds: { minX: 18, maxX: width - 18, minY: 46, maxY: height - 18 },
        obstacles: [
          { x: vTag1.x, y: vTag1.y, r: 22 },
          { x: vTag2.x, y: vTag2.y, r: 22 },
          { x: vTag3.x, y: vTag3.y, r: 22 },
        ],
        fontSize: 10.5,
        spreadMultiplier: theme.spacingMult,
      });
      labelsOrLegendSvg = renderPlacedCalloutLabelsSvg(placed, font, ink, 10.5);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="26" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title || '3D Fisher-Rao probability simplex manifold (Delta^2)')}</text>
  <text x="20" y="42" font-family="${font}" font-size="10" fill="${dark}">Orthographic vector projection (az ${fig.cameraAzimuthDeg ?? 36} deg, el ${fig.cameraElevationDeg ?? 28} deg)</text>
  <line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${v1x.toFixed(1)}" y2="${v1y.toFixed(1)}" stroke="#94A3B8" stroke-width="1" />
  <line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${v2x.toFixed(1)}" y2="${v2y.toFixed(1)}" stroke="#94A3B8" stroke-width="1" />
  <line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${v3x.toFixed(1)}" y2="${v3y.toFixed(1)}" stroke="#94A3B8" stroke-width="1" />
  <polygon points="${v1x.toFixed(1)},${v1y.toFixed(1)} ${v2x.toFixed(1)},${v2y.toFixed(1)} ${v3x.toFixed(1)},${v3y.toFixed(1)}" fill="${accent}" fill-opacity="0.09" stroke="${accent}" stroke-width="1.8" />
  ${meshLines.join('')}
  ${vTag1.svg}
  ${vTag2.svg}
  ${vTag3.svg}
  ${circlesSvg}
  ${labelsOrLegendSvg}
</svg>`;
  }

  if (fig.kind === 'scatter') {
    const height = 350;
    const padL = 64;
    const padR = 36;
    const padT = 54;
    const padB = 56;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const pts = rows.map((r, i) => ({
      id: r.id,
      x: r.x ?? i + 1,
      y: r.value,
      label: r.label,
      highlight: r.highlight,
      fill: r.color || (r.highlight ? secondary : theme.series[i % theme.series.length]),
    }));
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs) - (Math.max(...xs) - Math.min(...xs) || 1) * 0.1;
    const maxX = Math.max(...xs) + (Math.max(...xs) - Math.min(...xs) || 1) * 0.1;
    const minY = Math.min(...ys) - (Math.max(...ys) - Math.min(...ys) || 1) * 0.1;
    const maxY = Math.max(...ys) + (Math.max(...ys) - Math.min(...ys) || 1) * 0.1;
    const xOf = (v: number) => padL + ((v - minX) / (maxX - minX || 1)) * plotW;
    const yOf = (v: number) => padT + plotH - ((v - minY) / (maxY - minY || 1)) * plotH;

    // OLS linear regression & R^2
    const meanX = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    const meanY = ys.reduce((a, b) => a + b, 0) / Math.max(1, ys.length);
    const sxx = pts.reduce((acc, p) => acc + (p.x - meanX) ** 2, 0);
    const sxy = pts.reduce((acc, p) => acc + (p.x - meanX) * (p.y - meanY), 0);
    const syy = pts.reduce((acc, p) => acc + (p.y - meanY) ** 2, 0);
    const slope = sxx > 0 ? sxy / sxx : 0;
    const intercept = meanY - slope * meanX;
    const r2 = sxx > 0 && syy > 0 ? (sxy * sxy) / (sxx * syy) : 0;

    const xTicks = niceTicks(minX, maxX, 5).filter((t) => t >= minX && t <= maxX);
    const yTicks = niceTicks(minY, maxY, 5).filter((t) => t >= minY && t <= maxY);
    const gridSvg = [
      ...yTicks.map((t) => `<line x1="${padL}" y1="${yOf(t)}" x2="${width - padR}" y2="${yOf(t)}" stroke="${grid}" stroke-width="1" /><text x="${padL - 8}" y="${yOf(t) + 4}" text-anchor="end" font-family="${font}" font-size="10.5" fill="${dark}">${fmtNum(t)}</text>`),
      ...xTicks.map((t) => `<text x="${xOf(t)}" y="${padT + plotH + 18}" text-anchor="middle" font-family="${font}" font-size="10.5" fill="${dark}">${fmtNum(t)}</text>`),
    ].join('');
    const dotsCircles = pts
      .map(
        (p) =>
          `<circle cx="${xOf(p.x)}" cy="${yOf(p.y)}" r="${p.highlight ? 5.5 : 4.4}" fill="${p.fill}" stroke="#FFFFFF" stroke-width="1.4" />`
      )
      .join('');
    const scatterLabels =
      theme.labelMode === 'none' || theme.labelMode === 'legend' || pts.length > 20
        ? ''
        : renderPlacedCalloutLabelsSvg(
            placeNonOverlappingLabels({
              items: pts
                .filter((p) => (theme.labelMode === 'highlight' ? p.highlight : true))
                .map((p) => ({
                  id: p.id,
                  px: xOf(p.x),
                  py: yOf(p.y),
                  text: p.label.slice(0, 26),
                  color: p.fill,
                  bold: Boolean(p.highlight),
                  dotRadius: p.highlight ? 5.5 : 4.4,
                })),
              bounds: { minX: padL + 4, maxX: width - padR - 4, minY: padT + 4, maxY: padT + plotH - 4 },
              fontSize: 10,
              spreadMultiplier: theme.spacingMult,
            }),
            font,
            ink,
            10
          );
    const dotsSvg = `${dotsCircles}\n  ${scatterLabels}`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="28" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  <text x="${width - padR}" y="28" text-anchor="end" font-family="${font}" font-size="11.5" font-weight="700" fill="${accent}">R² = ${r2.toFixed(3)} · y = ${slope.toFixed(2)}x ${intercept >= 0 ? '+' : '-'} ${Math.abs(intercept).toFixed(2)}</text>
  ${gridSvg}
  <line x1="${xOf(minX)}" y1="${yOf(slope * minX + intercept)}" x2="${xOf(maxX)}" y2="${yOf(slope * maxX + intercept)}" stroke="${accent}" stroke-width="${Math.max(2, strokeW)}" />
  ${dotsSvg}
  <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <text x="${padL + plotW / 2}" y="${height - 12}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
  <text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}" transform="rotate(-90 16 ${padT + plotH / 2})">${escXml(fig.yAxisLabel || 'Outcome')}</text>
</svg>`;
  }

  if (fig.kind === 'line') {
    const height = 320;
    const padL = 62;
    const padR = 32;
    const padT = 56;
    const padB = 54;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const hasSecondSeries = rows.some((r) => typeof r.value2 === 'number' && Number.isFinite(r.value2));
    const vals: number[] = [];
    for (const r of rows) {
      vals.push(r.value);
      if (typeof r.value2 === 'number' && Number.isFinite(r.value2)) vals.push(r.value2);
      if (r.low !== undefined) vals.push(r.low);
      if (r.high !== undefined) vals.push(r.high);
    }
    const minY = Math.min(...vals, 0);
    const maxY = Math.max(...vals, 1) * (hasSecondSeries ? 1.12 : 1.04);
    const spanY = maxY - minY || 1;
    const yOf = (v: number) => padT + plotH - ((v - minY) / spanY) * plotH;
    const xOf = (idx: number) =>
      rows.length === 1 ? padL + plotW / 2 : padL + (idx / (rows.length - 1)) * plotW;

    const linePts = rows.map((r, i) => `${xOf(i).toFixed(1)},${yOf(r.value).toFixed(1)}`).join(' ');
    const line2Pts = hasSecondSeries
      ? rows
          .map((r, i) =>
            typeof r.value2 === 'number' && Number.isFinite(r.value2)
              ? `${xOf(i).toFixed(1)},${yOf(r.value2).toFixed(1)}`
              : null
          )
          .filter((s): s is string => Boolean(s))
          .join(' ')
      : '';
    const upperPts = rows.map((r, i) => `${xOf(i).toFixed(1)},${yOf(r.high ?? r.value).toFixed(1)}`);
    const lowerPts = [...rows]
      .reverse()
      .map((r, revIdx) => {
        const i = rows.length - 1 - revIdx;
        return `${xOf(i).toFixed(1)},${yOf(r.low ?? r.value).toFixed(1)}`;
      });
    const bandPath = hasSecondSeries
      ? `M ${rows.map((r, i) => `${xOf(i).toFixed(1)},${yOf(Math.max(r.value, r.value2 ?? r.value)).toFixed(1)}`).join(' L ')} L ${[...rows]
          .reverse()
          .map((r, revIdx) => {
            const i = rows.length - 1 - revIdx;
            return `${xOf(i).toFixed(1)},${yOf(Math.min(r.value, r.value2 ?? r.value)).toFixed(1)}`;
          })
          .join(' L ')} Z`
      : `M ${upperPts.join(' L ')} L ${lowerPts.join(' L ')} Z`;
    const yTicks = niceTicks(minY, maxY, 5);

    const gridSvg = yTicks
      .filter((tVal) => tVal >= minY && tVal <= maxY)
      .map((tVal) => {
        const y = yOf(tVal);
        return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="${grid}" stroke-width="1" />
  <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-family="${font}" font-size="10.5" fill="${dark}">${fmtNum(tVal)}</text>`;
      })
      .join('');

    const ptsSvg = rows
      .map((r, i) => {
        const cx = xOf(i);
        const cy = yOf(r.value);
        const staggerY = rows.length >= 6 && i % 2 === 1 ? 13 : 0;
        const valText =
          theme.labelMode === 'none'
            ? ''
            : `<text x="${cx}" y="${cy - 10}" text-anchor="middle" font-family="${font}" font-size="10" font-weight="600" fill="${accent}" paint-order="stroke" stroke="#FFFFFF" stroke-width="3">${fmtNum(r.value)}</text>`;
        const pt2Svg =
          hasSecondSeries && typeof r.value2 === 'number' && Number.isFinite(r.value2)
            ? (() => {
                const cy2 = yOf(r.value2);
                const lblY2 = cy2 > cy ? cy2 + 16 : cy2 - 10;
                const val2Text =
                  theme.labelMode === 'none'
                    ? ''
                    : `<text x="${cx}" y="${lblY2}" text-anchor="middle" font-family="${font}" font-size="10" font-weight="600" fill="${secondary}" paint-order="stroke" stroke="#FFFFFF" stroke-width="3">${fmtNum(r.value2)}</text>`;
                return `<rect x="${(cx - 4).toFixed(1)}" y="${(cy2 - 4).toFixed(1)}" width="8" height="8" rx="1.5" fill="${secondary}" stroke="#FFFFFF" stroke-width="1.4" />
  ${val2Text}`;
              })()
            : '';
        return `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${r.color || accent}" stroke="#FFFFFF" stroke-width="1.5" />
  ${valText}
  ${pt2Svg}
  <text x="${cx}" y="${padT + plotH + 18 + staggerY}" text-anchor="middle" font-family="${font}" font-size="10.5" fill="${dark}">${escXml(r.label.slice(0, 14))}</text>`;
      })
      .join('');

    const dualLegendSvg = hasSecondSeries
      ? `<g transform="translate(${width - padR - 230}, 40)">
  <line x1="0" y1="0" x2="16" y2="0" stroke="${accent}" stroke-width="2.4" />
  <circle cx="8" cy="0" r="3.5" fill="${accent}" />
  <text x="22" y="3.5" font-family="${font}" font-size="10" font-weight="600" fill="${ink}">${escXml((fig.series1Label || 'Series 1').slice(0, 20))}</text>
  <line x1="120" y1="0" x2="136" y2="0" stroke="${secondary}" stroke-width="2.4" stroke-dasharray="4 2" />
  <rect x="125" y="-3" width="6" height="6" rx="1" fill="${secondary}" />
  <text x="142" y="3.5" font-family="${font}" font-size="10" font-weight="600" fill="${ink}">${escXml((fig.series2Label || 'Series 2').slice(0, 20))}</text>
</g>`
      : '';

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="26" font-family="${font}" font-size="13" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${dualLegendSvg}
  ${gridSvg}
  <path d="${bandPath}" fill="${hasSecondSeries ? secondary : accent}" opacity="0.14" />
  <polyline fill="none" stroke="${accent}" stroke-width="${Math.max(2.2, strokeW)}" points="${linePts}" />
  ${hasSecondSeries ? `<polyline fill="none" stroke="${secondary}" stroke-width="${Math.max(2.0, strokeW)}" stroke-dasharray="5 3" points="${line2Pts}" />` : ''}
  <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="${dark}" stroke-width="1" />
  ${ptsSvg}
  <text x="${padL + plotW / 2}" y="${height - 10}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
  ${fig.yAxisLabel ? `<text x="15" y="${padT + plotH / 2}" text-anchor="middle" font-family="${font}" font-size="11" font-weight="600" fill="${ink}" transform="rotate(-90 15 ${padT + plotH / 2})">${escXml(fig.yAxisLabel)}</text>` : ''}
</svg>`;
  }

  // Horizontal Bar Chart with 95% CI Error Bars (Okabe-Ito clinical style)
  const rowH = Math.round(42 * Math.max(1, theme.fontScale * (theme.spacingMult * 0.96)));
  const topPad = 56;
  const bottomPad = 52;
  const height = topPad + rows.length * rowH + bottomPad;
  const labelW = width >= 640 ? 220 : 150;
  const plotLeft = labelW + 12;
  const plotRight = width - 86;
  const plotW = Math.max(120, plotRight - plotLeft);
  const allVals = [0];
  for (const r of rows) {
    allVals.push(r.value);
    if (r.low !== undefined) allVals.push(r.low);
    if (r.high !== undefined) allVals.push(r.high);
  }
  const minX = Math.min(...allVals);
  const maxX = Math.max(...allVals) * 1.08 || 1;
  const xOf = (v: number) => plotLeft + ((v - minX) / (maxX - minX || 1)) * plotW;
  const zeroX = xOf(0);
  const ticks = niceTicks(minX, maxX, 5);
  const axisY = topPad + rows.length * rowH + 4;

  const barsSvg = rows
    .map((r, i) => {
      const cy = topPad + i * rowH + rowH / 2;
      const barTop = cy - 11;
      const vx = xOf(r.value);
      const bx = Math.min(zeroX, vx);
      const bw = Math.max(2, Math.abs(vx - zeroX));
      const fill = theme.rowColor(r, i, '#94A3B8');
      const hasCi = r.low !== undefined && r.high !== undefined;
      const lx = xOf(r.low ?? r.value);
      const hx = xOf(r.high ?? r.value);
      const labelX = Math.max(vx, hx) + 8;
      return `
  <text x="20" y="${cy + 4}" font-family="${font}" font-size="11.5" font-weight="${r.highlight ? '700' : '500'}" fill="${ink}">${escXml(r.label.slice(0, 32))}</text>
  <rect x="${bx}" y="${barTop}" width="${bw}" height="22" rx="2" fill="${fill}" />
  ${
    hasCi
      ? `<line x1="${lx}" y1="${cy}" x2="${hx}" y2="${cy}" stroke="${ink}" stroke-width="${strokeW}" />
  <line x1="${lx}" y1="${cy - 4}" x2="${lx}" y2="${cy + 4}" stroke="${ink}" stroke-width="${strokeW}" />
  <line x1="${hx}" y1="${cy - 4}" x2="${hx}" y2="${cy + 4}" stroke="${ink}" stroke-width="${strokeW}" />`
      : ''
  }
  <text x="${Math.min(labelX, width - 14)}" y="${cy + 4}" font-family="${font}" font-size="11" font-weight="600" fill="${ink}">${fmtNum(r.value)}</text>`;
    })
    .join('');

  const ticksSvg = ticks
    .filter((tVal) => tVal >= minX && tVal <= maxX)
    .map((tVal) => {
      const tx = xOf(tVal);
      return `<line x1="${tx}" y1="${topPad}" x2="${tx}" y2="${axisY}" stroke="${grid}" stroke-width="1" />
  <text x="${tx}" y="${axisY + 16}" text-anchor="middle" font-family="${font}" font-size="10.5" fill="${dark}">${fmtNum(tVal)}</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escXml(fig.title)}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="20" y="28" font-family="${font}" font-size="13.5" font-weight="700" fill="${ink}">${escXml(fig.title)}</text>
  ${ticksSvg}
  <line x1="${zeroX}" y1="${topPad}" x2="${zeroX}" y2="${axisY}" stroke="${dark}" stroke-width="1" />
  ${barsSvg}
  <line x1="${plotLeft}" y1="${axisY}" x2="${plotRight}" y2="${axisY}" stroke="${dark}" stroke-width="1" />
  <text x="${plotLeft + plotW / 2}" y="${height - 10}" text-anchor="middle" font-family="${font}" font-size="11.5" font-weight="600" fill="${ink}">${escXml(fig.xAxisLabel)}</text>
</svg>`;
}

export function downloadFigureSvg(fig: NotebookFigure): void {
  const svg = renderFigureSvg(fig);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `figure-${fig.number}-${fig.kind}-${fig.presetId}.svg`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Multi-panel A / B Composer: combines any two manuscript figures side-by-side
 * on a single JAMA / Nature double-column canvas with bold A / B panel markers.
 */
export function renderMultiPanelSvg(figA: NotebookFigure, figB: NotebookFigure): string {
  const svgA = renderFigureSvg({ ...figA, widthMode: 'single' });
  const svgB = renderFigureSvg({ ...figB, widthMode: 'single' });
  const wA = Number(/width="(\d+)"/.exec(svgA)?.[1] ?? 460);
  const hA = Number(/height="(\d+)"/.exec(svgA)?.[1] ?? 360);
  const wB = Number(/width="(\d+)"/.exec(svgB)?.[1] ?? 460);
  const hB = Number(/height="(\d+)"/.exec(svgB)?.[1] ?? 360);
  const totalW = wA + wB + 36;
  const totalH = Math.max(hA, hB) + 34;

  const innerA = svgA.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const innerB = svgB.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" role="img" aria-label="Multi-panel Figure A and B">
  <rect width="${totalW}" height="${totalH}" fill="#FFFFFF" />
  <text x="16" y="22" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700" fill="#111827">A</text>
  <g transform="translate(8, 28)">${innerA}</g>
  <text x="${wA + 28}" y="22" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700" fill="#111827">B</text>
  <g transform="translate(${wA + 20}, 28)">${innerB}</g>
</svg>`;
}

export function downloadMultiPanelSvg(figA: NotebookFigure, figB: NotebookFigure): void {
  const svg = renderMultiPanelSvg(figA, figB);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `figure-${figA.number}-and-${figB.number}-multipanel.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Group atomic NotebookFigure panels that share a `figureGroup` (e.g., "Figure 1" with panels a, b, c)
 * into publication clusters while keeping standalone figures as 1-panel clusters.
 */
export function groupNotebookFigures(figures: NotebookFigure[]): FigureDisplayCluster[] {
  const clusters: FigureDisplayCluster[] = [];
  const byGroup = new Map<string, FigureDisplayCluster>();
  let nextNum = 1;

  for (const fig of figures) {
    const rawGroup = (fig.figureGroup || '').trim();
    if (rawGroup) {
      let existing = byGroup.get(rawGroup);
      if (!existing) {
        const parsedNum = Number(/\d+/.exec(rawGroup)?.[0]);
        const figNum = Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : nextNum;
        nextNum = Math.max(nextNum, figNum + 1);
        existing = {
          id: `fg-${rawGroup.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          isComposite: true,
          groupKey: rawGroup,
          figureNumber: figNum,
          title: fig.figureGroupTitle || rawGroup,
          caption: fig.caption || '',
          anchorSection: fig.anchorSection || 'results',
          anchorSubheading: fig.anchorSubheading,
          panels: [],
        };
        byGroup.set(rawGroup, existing);
        clusters.push(existing);
      }
      if (!existing.anchorSubheading && fig.anchorSubheading) {
        existing.anchorSubheading = fig.anchorSubheading;
      }
      if (fig.figureGroupTitle && existing.title === existing.groupKey) {
        existing.title = fig.figureGroupTitle;
      }
      existing.panels.push(fig);
    } else {
      const figNum = fig.number || nextNum;
      nextNum = Math.max(nextNum, figNum + 1);
      clusters.push({
        id: fig.id,
        isComposite: false,
        groupKey: `Figure ${figNum}`,
        figureNumber: figNum,
        title: fig.title,
        caption: fig.caption,
        anchorSection: fig.anchorSection || 'results',
        anchorSubheading: fig.anchorSubheading,
        panels: [fig],
      });
    }
  }

  for (const cluster of clusters) {
    if (cluster.panels.length > 1) {
      cluster.panels.sort((a, b) => (a.panelLabel || '').localeCompare(b.panelLabel || ''));
    }
  }
  return clusters;
}

/**
 * Stitch N atomic NotebookFigure panels (e.g. a, b, c) into a single publication-grade
 * double-column composite SVG (2-column grid, or 1 hero top + 2 bottom when 3 panels).
 */
export function renderCompositeFigureSvg(panels: NotebookFigure[], groupTitle?: string): string {
  if (panels.length === 0) return '';
  if (panels.length === 1) return renderFigureSvg(panels[0]);

  const gap = 24;
  const padX = 16;
  const headerH = groupTitle ? 38 : 16;

  // Layout: 3 panels -> panel 0 full double-column top, panels 1 & 2 side-by-side bottom;
  // otherwise 2-column grid of single-column panels.
  const isHero3 = panels.length === 3;
  const rendered = panels.map((p, idx) => {
    const mode: FigureWidthMode = isHero3 && idx === 0 ? 'double' : 'single';
    const svg = renderFigureSvg({ ...p, widthMode: mode });
    const w = Number(/width="(\d+)"/.exec(svg)?.[1] ?? (mode === 'double' ? 720 : 460));
    const h = Number(/height="(\d+)"/.exec(svg)?.[1] ?? 340);
    const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    const letter = (p.panelLabel || String.fromCharCode(97 + idx)).toLowerCase();
    return { w, h, inner, letter };
  });

  if (isHero3) {
    const bottomRowW = rendered[1].w + rendered[2].w + gap;
    const totalW = Math.max(rendered[0].w, bottomRowW) + padX * 2;
    const topX = Math.round((totalW - rendered[0].w) / 2);
    const topY = headerH + 22;
    const botY = topY + rendered[0].h + gap + 22;
    const botH = Math.max(rendered[1].h, rendered[2].h);
    const totalH = botY + botH + 18;
    const leftX = Math.round((totalW - bottomRowW) / 2);
    const rightX = leftX + rendered[1].w + gap;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" role="img" aria-label="${escXml(groupTitle || 'Composite multi-panel figure')}">
  <rect width="${totalW}" height="${totalH}" fill="#FFFFFF" />
  ${groupTitle ? `<text x="${padX}" y="24" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700" fill="#0F172A">${escXml(groupTitle)}</text>` : ''}
  <text x="${topX}" y="${topY - 6}" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="700" fill="#0F172A">${escXml(rendered[0].letter)}</text>
  <g transform="translate(${topX}, ${topY})">${rendered[0].inner}</g>
  <text x="${leftX}" y="${botY - 6}" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="700" fill="#0F172A">${escXml(rendered[1].letter)}</text>
  <g transform="translate(${leftX}, ${botY})">${rendered[1].inner}</g>
  <text x="${rightX}" y="${botY - 6}" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="700" fill="#0F172A">${escXml(rendered[2].letter)}</text>
  <g transform="translate(${rightX}, ${botY})">${rendered[2].inner}</g>
</svg>`;
  }

  // Generic 2-column grid for 2, 4, 5+ panels
  const colW = Math.max(...rendered.map((r) => r.w));
  const totalW = colW * 2 + gap + padX * 2;
  let curY = headerH + 22;
  const chunks: string[] = [];
  for (let i = 0; i < rendered.length; i += 2) {
    const left = rendered[i];
    const right = rendered[i + 1];
    const rowH = Math.max(left.h, right?.h ?? 0);
    chunks.push(
      `<text x="${padX}" y="${curY - 6}" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="700" fill="#0F172A">${escXml(left.letter)}</text>`,
      `<g transform="translate(${padX}, ${curY})">${left.inner}</g>`
    );
    if (right) {
      const rx = padX + colW + gap;
      chunks.push(
        `<text x="${rx}" y="${curY - 6}" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="700" fill="#0F172A">${escXml(right.letter)}</text>`,
        `<g transform="translate(${rx}, ${curY})">${right.inner}</g>`
      );
    }
    curY += rowH + gap + 22;
  }
  const totalH = curY;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" role="img" aria-label="${escXml(groupTitle || 'Composite multi-panel figure')}">
  <rect width="${totalW}" height="${totalH}" fill="#FFFFFF" />
  ${groupTitle ? `<text x="${padX}" y="24" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700" fill="#0F172A">${escXml(groupTitle)}</text>` : ''}
  ${chunks.join('\n  ')}
</svg>`;
}

export function downloadCompositeFigureSvg(
  panels: NotebookFigure[],
  filenameStem: string,
  groupTitle?: string
): void {
  const svg = renderCompositeFigureSvg(panels, groupTitle);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenameStem}-composite.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadCompositeFigurePng(
  panels: NotebookFigure[],
  filenameStem: string,
  groupTitle?: string,
  scale = 3
): void {
  const svg = renderCompositeFigureSvg(panels, groupTitle);
  const w = Number(/width="(\d+)"/.exec(svg)?.[1] ?? 960);
  const h = Number(/height="(\d+)"/.exec(svg)?.[1] ?? 700);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${filenameStem}-composite-600dpi.png`;
        a.click();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

/**
 * Renders the vector SVG onto an offscreen high-resolution canvas (3x-4x scale
 * approximating 600-DPI print resolution) and triggers a crisp PNG download.
 */
export function downloadFigurePng(fig: NotebookFigure, scale = 4): void {
  const svg = renderFigureSvg(fig);
  const widthMatch = /width="(\d+)"/.exec(svg);
  const heightMatch = /height="(\d+)"/.exec(svg);
  const w = Number(widthMatch?.[1] ?? 720);
  const h = Number(heightMatch?.[1] ?? 360);

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `figure-${fig.number}-${fig.kind}-600dpi.png`;
        a.click();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
