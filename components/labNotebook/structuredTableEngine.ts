/**
 * ConductScience Lab Notebook ELN Core Engine.
 *
 * Provides Benchling-grade inline structured tables (Results, Materials/Equipment,
 * Entity Registration, Lookup), formula evaluation, cell validation, the 3-step
 * Data Entry Agent parser/cross-checker, Data Library items, Lab Equipment SKUs,
 * and unified @-mention linking.
 */

import type { SectionKey } from './labNotebookData';
import type { NotebookTable } from './tableEngine';
import type { FigureDataRow } from './figureEngine';

export type StructuredTableKind = 'results' | 'materials' | 'registration' | 'lookup';

export type StructuredColumnType =
  | 'text'
  | 'number'
  | 'unit'
  | 'entity_ref'
  | 'date'
  | 'select'
  | 'formula';

export interface StructuredColumn {
  id: string;
  key: string;
  label: string;
  type: StructuredColumnType;
  unit?: string;
  required?: boolean;
  options?: string[];
  formula?: string;
}

export interface StructuredRow {
  id: string;
  cells: Record<string, string>;
}

export interface StructuredTableBlock {
  id: string;
  code: string;
  title: string;
  kind: StructuredTableKind;
  section: SectionKey;
  schemaName: string;
  columns: StructuredColumn[];
  rows: StructuredRow[];
  status: 'draft' | 'submitted';
  collapsed?: boolean;
  submittedAt?: string;
  sourceLabel?: string;
  updatedAt: string;
}

export type DataLibraryShelf = 'my-data' | 'cs-data' | 'cs-libraries';

export interface DataLibraryItem {
  id: string;
  code: string;
  shelf: DataLibraryShelf;
  title: string;
  subtitle: string;
  sourceDatabase: string;
  doi?: string;
  url?: string;
  rowCount?: number;
  columnCount?: number;
  headers?: string[];
  sampleRows?: string[][];
  addedAt: string;
  pinned: boolean;
}

export interface LabEquipmentItem {
  id: string;
  code: string;
  sku: string;
  name: string;
  category: string;
  specs: string;
  storeUrl: string;
  geometryFeedSlug?: string;
  rrid?: string;
  addedAt: string;
}

export interface RegisteredEntityItem {
  id: string;
  code: string;
  name: string;
  entityType: 'Animal' | 'Cell Line' | 'Plasmid' | 'Reagent' | 'Sample' | 'Cohort';
  details: string;
  createdAt: string;
}

export interface LinkedMentionItem {
  id: string;
  code: string;
  label: string;
  kind: 'data' | 'equipment' | 'entity' | 'table' | 'paper';
  section: SectionKey;
  url?: string;
}

export interface CellValidationIssue {
  rowId: string;
  colKey: string;
  message: string;
}

export interface DataEntryColumnMapping {
  targetColKey: string;
  targetLabel: string;
  sourceHeader: string | null;
  sourceIndex: number;
}

export interface DataEntryExtractedRow {
  id: string;
  cells: Record<string, string>;
  flags: string[];
}

export interface DataEntryCrossCheckResult {
  rows: DataEntryExtractedRow[];
  verifiedCount: number;
  flaggedCount: number;
  summary: string;
}

export interface StoreHardwareCatalogItem {
  sku: string;
  name: string;
  category:
    | 'Behavioral Mazes'
    | 'Operant & Conductor OS'
    | 'Stereotaxic & Surgery'
    | 'Microscopy & Histology'
    | 'Molecular Biology';
  specs: string;
  dimensionsMm: string;
  storeUrl: string;
  geometryFeedSlug?: string;
  compatibleSoftware: string;
}

export interface StoreSoftwareModuleItem {
  id: string;
  name: string;
  category: 'Capture & Control' | 'Analysis & Pipelines' | 'Lab Operations' | 'Literature & AI';
  summary: string;
  launchUrl: string;
  ingestChannel: string;
  connectedByDefault?: boolean;
}

export interface StoreDatasetPackItem {
  id: string;
  name: string;
  domain: string;
  summary: string;
  recordCount: string;
  accessLabel: string;
  targetUrl: string;
  sampleHeaders: string[];
  sampleRows: string[][];
}

export const STRUCTURED_TABLE_LABELS: Record<StructuredTableKind, string> = {
  results: 'Results table',
  materials: 'Materials & equipment',
  registration: 'Entity registration',
  lookup: 'Data lookup table',
};

export const CONDUCTSCIENCE_LIBRARIES: ReadonlyArray<{
  id: string;
  name: string;
  summary: string;
  href: string;
}> = [
  { id: 'papers', name: 'Papers', summary: 'PubMed articles with authors, grants, trials, and citations', href: '/library/papers' },
  { id: 'trials', name: 'Clinical Trials', summary: 'ClinicalTrials.gov studies, outcomes, and posted results', href: '/library/trials' },
  { id: 'genes', name: 'Genes', summary: 'Human genes with proteins, patents, drugs, and trials', href: '/library/genes' },
  { id: 'drugs', name: 'Drugs & Targets', summary: 'Approved and investigational drugs, targets, and indications', href: '/library/drugs' },
  { id: 'diseases', name: 'Diseases', summary: 'Disease ontology linked to therapies and active trials', href: '/library/diseases' },
  { id: 'cell-lines', name: 'Cell Lines', summary: 'Cellosaurus records, contamination flags, and RRIDs', href: '/library/cell-lines' },
  { id: 'instruments', name: 'Instruments', summary: 'Apparatus mapped to behavioral assays and published papers', href: '/library/instruments' },
  { id: 'code-data', name: 'Code & Data', summary: 'Papers with supplements, code checks, and reproducibility cards', href: '/library/code-data' },
  { id: 'comparisons', name: 'Trial Comparisons', summary: 'Two-arm risk ratios and effect sizes from posted trial counts', href: '/library/comparisons' },
  { id: 'pathways', name: 'Pathways', summary: 'Reactome, WikiPathways, and Gene Ontology gene sets', href: '/library/pathways' },
  { id: 'expression-atlas', name: 'Gene Expression', summary: 'Normal tissue, tumor, and cell line RNA-seq expression', href: '/library/expression-atlas' },
  { id: 'population-frequency', name: 'Population Frequency', summary: 'gnomAD v4.1.1 human exome allele frequencies', href: '/library/population-frequency' },
  { id: 'variant-actionability', name: 'Variant Actionability', summary: 'CIViC and FDA pharmacogenomic biomarker evidence', href: '/library/variant-actionability' },
  { id: 'speech-norms', name: 'Speech Norms', summary: 'Published pediatric speech and language reference norms', href: '/library/speech-norms' },
  { id: 'companies', name: 'Companies', summary: 'Sponsors linked to drugs and clinical trial portfolios', href: '/library/companies' },
  { id: 'journal-index', name: 'Journal Index', summary: '36,651 journals with publishing history and guidelines', href: '/library/journal-index' },
  { id: 'patent-sequences', name: 'Patent Sequences', summary: 'Patent publications and indexed biological sequences', href: '/library/patent-sequences' },
  { id: 'sequences', name: 'Sequences', summary: 'BLAST+, FASTA36, CDR, and WIPO ST.26 sequence search', href: 'https://sequences.conductscience.com' },
];

export const STORE_HARDWARE_CATALOG: ReadonlyArray<StoreHardwareCatalogItem> = [
  {
    sku: 'CS-TMAZE-M',
    name: 'Mouse T-Maze (Opaque Gray Acrylic)',
    category: 'Behavioral Mazes',
    specs: 'Manual or automated guillotine doors, matte low-glare finish for overhead tracking',
    dimensionsMm: 'Start arm 300 x 100 mm; goal arms 300 x 100 mm; walls 200 mm',
    storeUrl: 'https://conductscience.com/lab/t-maze',
    geometryFeedSlug: 't-maze',
    compatibleSoftware: 'ConductVision Cloud & Desktop, Conductor OS',
  },
  {
    sku: 'CS-EPM-M',
    name: 'Elevated Plus Maze (Mouse)',
    category: 'Behavioral Mazes',
    specs: 'Two open and two enclosed arms with removable opaque wall panels and leveling feet',
    dimensionsMm: 'Arm length 300 mm; arm width 50 mm; elevation 500 mm',
    storeUrl: 'https://conductscience.com/lab/elevated-plus-maze',
    geometryFeedSlug: 'elevated-plus-maze',
    compatibleSoftware: 'ConductVision Cloud & Desktop',
  },
  {
    sku: 'CS-MWM-120',
    name: 'Morris Water Maze Tank (120 cm)',
    category: 'Behavioral Mazes',
    specs: 'Seamless non-reflective pool with adjustable submerged escape platform and quick drain',
    dimensionsMm: 'Diameter 1200 mm; wall height 500 mm; platform 100 mm',
    storeUrl: 'https://conductscience.com/lab/morris-water-maze',
    geometryFeedSlug: 'morris-water-maze',
    compatibleSoftware: 'ConductVision Cloud & Desktop',
  },
  {
    sku: 'CS-OP-MOD2',
    name: 'Modular Operant Conditioning Chamber',
    category: 'Operant & Conductor OS',
    specs: 'Dual retractable levers, nose-poke ports, cue lights, pellet dispenser, TTL sync',
    dimensionsMm: 'Internal 305 x 241 x 210 mm; sound-attenuating cubicle',
    storeUrl: 'https://conductscience.com/lab/operant-chamber',
    geometryFeedSlug: 'operant-chamber',
    compatibleSoftware: 'Conductor OS (os.conductscience.com)',
  },
  {
    sku: 'CS-ACT2-SH',
    name: 'Active2 Two-Way Shuttle Box',
    category: 'Operant & Conductor OS',
    specs: 'Dual-compartment avoidance chamber with IR beam crossings and programmable cues',
    dimensionsMm: 'Chamber 480 x 210 x 210 mm; stainless grid floor',
    storeUrl: 'https://conductscience.com/lab/shuttle-box',
    geometryFeedSlug: 'shuttle-box',
    compatibleSoftware: 'Conductor OS, ConductVision',
  },
  {
    sku: 'CS-STX-DUAL',
    name: 'Digital Dual-Arm Stereotaxic Instrument',
    category: 'Stereotaxic & Surgery',
    specs: '10-micron digital AP/ML/DV readout with mouse and rat ear bar adapters',
    dimensionsMm: '80 mm travel per axis; 180-degree vertical rotation',
    storeUrl: 'https://conductscience.com/lab/stereotaxic-instruments',
    compatibleSoftware: 'ConductSurgery, ConductColony',
  },
  {
    sku: 'CS-MIC-CMOS',
    name: 'MicroscopeX Scientific C-Mount Camera (20 MP)',
    category: 'Microscopy & Histology',
    specs: 'USB 3.0 cooled CMOS sensor for brightfield, histology, and fluorescence capture',
    dimensionsMm: '1-inch sensor; 2.4 um pixel pitch; 16-bit TIFF export',
    storeUrl: 'https://conductscience.com/lab/microscopy',
    compatibleSoftware: 'ConductVision Microscopy & Organoid',
  },
  {
    sku: 'CS-PCR-96G',
    name: '96-Well Gradient Thermal Cycler',
    category: 'Molecular Biology',
    specs: '12-column temperature gradient, heated lid, USB/LAN run log export',
    dimensionsMm: '96 x 0.2 mL block; ramp rate up to 5.0 C/sec',
    storeUrl: 'https://conductscience.com/lab/pcr-thermal-cyclers',
    compatibleSoftware: 'ConductScience Sequences, Lab Notebook Folder Watcher',
  },
];

export const STORE_SOFTWARE_MODULES: ReadonlyArray<StoreSoftwareModuleItem> = [
  {
    id: 'conductvision',
    name: 'ConductVision (Cloud & Desktop)',
    category: 'Capture & Control',
    summary: 'Automated behavioral tracking, zone heatmaps, stereology, and microscopy scoring.',
    launchUrl: 'https://www.conductvision.ai',
    ingestChannel: 'add/1 handoff & .labitem.zip',
    connectedByDefault: true,
  },
  {
    id: 'conductor-os',
    name: 'Conductor OS',
    category: 'Capture & Control',
    summary: 'Browser control room and paradigm simulators for operant chambers and behavioral rigs.',
    launchUrl: 'https://os.conductscience.com',
    ingestChannel: 'Server Inbox & USB .labitem.zip',
  },
  {
    id: 'sequences',
    name: 'ConductScience Sequences',
    category: 'Analysis & Pipelines',
    summary: 'Patent sequence search, BLAST+, FASTA36, antibody CDR numbering, and WIPO ST.26.',
    launchUrl: 'https://sequences.conductscience.com',
    ingestChannel: 'add/1 handoff & .labitem.zip',
    connectedByDefault: true,
  },
  {
    id: 'pipelines',
    name: 'Hosted Pipelines (nf-core)',
    category: 'Analysis & Pipelines',
    summary: 'Container-pinned rnaseq, sarek, and differentialabundance runs with provenance manifests.',
    launchUrl: '/library/pipelines',
    ingestChannel: 'Server Inbox',
  },
  {
    id: 'conductcolony',
    name: 'ConductColony',
    category: 'Lab Operations',
    summary: 'Rodent colony, cage, breeding, genotype, and IACUC census tracking synced to entries.',
    launchUrl: 'https://conductscience.com/software',
    ingestChannel: 'Bi-directional Registry API',
  },
  {
    id: 'conductcommons',
    name: 'ConductCommons & Compliance',
    category: 'Lab Operations',
    summary: 'Core facility equipment booking, calibration logs, and IRB/IACUC/GMP evidence packs.',
    launchUrl: 'https://conductscience.com/software',
    ingestChannel: 'Equipment & Protocol Registry API',
  },
  {
    id: 'systematic-reviews',
    name: 'ConductScience Systematic Reviews',
    category: 'Literature & AI',
    summary: 'Dual-reviewer screening, PRISMA 2020 flow generation, and extraction tables.',
    launchUrl: '/systematic-reviews',
    ingestChannel: 'Direct Notebook Import',
    connectedByDefault: true,
  },
  {
    id: 'conductviz',
    name: 'ConductViz Figure Engine',
    category: 'Analysis & Pipelines',
    summary: 'Publication-grade charts, schematics, and 600-DPI journal presets embedded in Notebook.',
    launchUrl: '/tools/conductviz',
    ingestChannel: 'Embedded Workspace Engine',
    connectedByDefault: true,
  },
];

export const STORE_DATASET_PACKS: ReadonlyArray<StoreDatasetPackItem> = [
  {
    id: 'pack-neuro-behavior',
    name: 'Rodent Behavioral Baseline Pack (T-Maze & EPM)',
    domain: 'Behavioral Neuroscience',
    summary: 'Reference cohort metrics (alternation %, open-arm time, velocity) formatted for ARRIVE 2.0.',
    recordCount: '48 subjects, 6 cohorts',
    accessLabel: 'Included in Notebook',
    targetUrl: '/reproduce',
    sampleHeaders: ['Subject ID', 'Group', 'Open Arm Time (s)', 'Alternation (%)', 'Velocity (cm/s)'],
    sampleRows: [
      ['ANI-001', 'Control', '42.6', '78.4', '6.1'],
      ['ANI-002', 'Control', '39.1', '74.0', '5.9'],
      ['ANI-003', 'Treated', '68.4', '86.2', '6.4'],
      ['ANI-004', 'Treated', '71.2', '89.5', '6.2'],
    ],
  },
  {
    id: 'pack-clinical-rct',
    name: 'Cardiometabolic Clinical Trial Benchmark Pack',
    domain: 'Clinical Medicine',
    summary: 'Structured two-arm trial dataset with baseline demographics, HbA1c, and primary outcomes.',
    recordCount: '240 participants, 12 variables',
    accessLabel: 'Open CC BY 4.0',
    targetUrl: '/data',
    sampleHeaders: ['Participant ID', 'Arm', 'Age (y)', 'Baseline HbA1c (%)', 'Week 24 Delta (%)'],
    sampleRows: [
      ['PT-101', 'Intervention', '54', '7.8', '-1.4'],
      ['PT-102', 'Intervention', '49', '7.4', '-1.2'],
      ['PT-103', 'Control', '52', '7.6', '-0.3'],
      ['PT-104', 'Control', '57', '7.9', '-0.2'],
    ],
  },
  {
    id: 'pack-cell-viability',
    name: 'Cell Viability & Dose-Response Assay Pack',
    domain: 'Cell & Molecular Biology',
    summary: '96-well luminescence viability series with cell line RRIDs and IC50 reference curves.',
    recordCount: '96 wells, 8 concentrations',
    accessLabel: 'Included in Notebook',
    targetUrl: '/library/cell-lines',
    sampleHeaders: ['Cell Line', 'Compound', 'Dose (uM)', 'Viability (%)', 'Cells/mL (x10^6)'],
    sampleRows: [
      ['@CL-080', 'Vehicle', '0', '98.4', '8.2'],
      ['@CL-080', 'Drug-A', '0.1', '89.1', '7.5'],
      ['@CL-080', 'Drug-A', '1.0', '64.3', '5.4'],
      ['@CL-080', 'Drug-A', '10.0', '28.7', '2.3'],
    ],
  },
];

export function createStructuredTable(
  kind: StructuredTableKind,
  section: SectionKey,
  index = 1
): StructuredTableBlock {
  const now = new Date().toISOString();
  const id = `stbl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const code = `TBL-${String(index).padStart(2, '0')}`;

  if (kind === 'materials') {
    return {
      id,
      code,
      title: `Materials & Equipment ${index}`,
      kind,
      section,
      schemaName: 'Lab Materials Schema v1',
      status: 'draft',
      updatedAt: now,
      columns: [
        { id: 'c1', key: 'item', label: 'Item / Apparatus', type: 'entity_ref', required: true },
        { id: 'c2', key: 'sku', label: 'Vendor / SKU', type: 'text' },
        { id: 'c3', key: 'lot', label: 'Lot / RRID', type: 'text' },
        { id: 'c4', key: 'quantity', label: 'Quantity', type: 'number', unit: 'units', required: true },
        { id: 'c5', key: 'notes', label: 'Calibration / Storage', type: 'text' },
      ],
      rows: [
        {
          id: `r-${Date.now()}-1`,
          cells: {
            item: '@EQ-TMAZE-01 Mouse T-Maze',
            sku: 'ConductScience / CS-TMAZE-M',
            lot: 'Calibrated 2026-12',
            quantity: '1',
            notes: '300 x 100 mm arms, matte gray',
          },
        },
        {
          id: `r-${Date.now()}-2`,
          cells: {
            item: '70% Ethanol Cleaning Solution',
            sku: 'Lab Stock',
            lot: 'LOT-2026-11B',
            quantity: '500',
            notes: 'Wipe apparatus between trials',
          },
        },
      ],
    };
  }

  if (kind === 'registration') {
    return {
      id,
      code,
      title: `Entity Registration ${index}`,
      kind,
      section,
      schemaName: 'Subject & Sample Registry v1',
      status: 'draft',
      updatedAt: now,
      columns: [
        { id: 'c1', key: 'entityId', label: 'Registry ID', type: 'entity_ref', required: true },
        {
          id: 'c2',
          key: 'entityType',
          label: 'Type',
          type: 'select',
          required: true,
          options: ['Animal', 'Cell Line', 'Plasmid', 'Reagent', 'Sample', 'Cohort'],
        },
        { id: 'c3', key: 'group', label: 'Group / Strain', type: 'text', required: true },
        { id: 'c4', key: 'weight', label: 'Baseline Weight', type: 'number', unit: 'g' },
        { id: 'c5', key: 'date', label: 'Registered Date', type: 'date' },
      ],
      rows: [
        {
          id: `r-${Date.now()}-1`,
          cells: {
            entityId: 'ANI-001',
            entityType: 'Animal',
            group: 'C57BL/6J Control',
            weight: '24.2',
            date: now.slice(0, 10),
          },
        },
        {
          id: `r-${Date.now()}-2`,
          cells: {
            entityId: 'ANI-002',
            entityType: 'Animal',
            group: 'C57BL/6J Treated',
            weight: '23.8',
            date: now.slice(0, 10),
          },
        },
      ],
    };
  }

  if (kind === 'lookup') {
    return {
      id,
      code,
      title: `Data Library Lookup ${index}`,
      kind,
      section,
      schemaName: 'Linked Reference Lookup v1',
      status: 'draft',
      updatedAt: now,
      columns: [
        { id: 'c1', key: 'recordRef', label: 'Source Record', type: 'entity_ref', required: true },
        { id: 'c2', key: 'database', label: 'Library / DOI', type: 'text', required: true },
        { id: 'c3', key: 'metric', label: 'Key Metric', type: 'text' },
        { id: 'c4', key: 'value', label: 'Reported Value', type: 'number' },
      ],
      rows: [
        {
          id: `r-${Date.now()}-1`,
          cells: {
            recordRef: '@DATA-01 Diagnostic Information',
            database: 'doi:10.55157/csd.di.2026.001',
            metric: 'Primary benchmark score',
            value: '0.89',
          },
        },
      ],
    };
  }

  // Default: 'results'
  return {
    id,
    code,
    title: `Assay Results ${index}`,
    kind: 'results',
    section,
    schemaName: 'Experimental Results Schema v1',
    status: 'draft',
    updatedAt: now,
    columns: [
      { id: 'c1', key: 'sample', label: 'Sample / Subject', type: 'entity_ref', required: true },
      { id: 'c2', key: 'condition', label: 'Condition', type: 'text', required: true },
      { id: 'c3', key: 'primary', label: 'Primary Readout', type: 'number', unit: '%', required: true },
      { id: 'c4', key: 'secondary', label: 'Secondary Measure', type: 'number', unit: 's' },
      { id: 'c5', key: 'summary', label: 'Z-Diff vs Mean', type: 'formula', formula: '=DIFF_MEAN(primary)' },
    ],
    rows: [
      {
        id: `r-${Date.now()}-1`,
        cells: { sample: 'CL-080', condition: 'Control', primary: '68.4', secondary: '41.2', summary: '' },
      },
      {
        id: `r-${Date.now()}-2`,
        cells: { sample: 'CL-081', condition: 'Treated', primary: '84.2', secondary: '63.5', summary: '' },
      },
      {
        id: `r-${Date.now()}-3`,
        cells: { sample: 'CL-082', condition: 'Treated', primary: '86.8', secondary: '66.0', summary: '' },
      },
    ],
  };
}

/**
 * Evaluates numeric summary formulas across a column:
 * =AVG(colKey), =SUM(colKey), =MIN(colKey), =MAX(colKey), =STDEV(colKey), =COUNT(colKey)
 */
export function evaluateColumnFormula(
  formula: string,
  rows: StructuredRow[]
): string {
  const match = formula.trim().match(/^=(AVG|SUM|MIN|MAX|STDEV|COUNT)\(([a-zA-Z0-9_-]+)\)$/i);
  if (!match) return '';
  const fn = match[1].toUpperCase();
  const colKey = match[2];
  const nums = rows
    .map((r) => Number(String(r.cells[colKey] ?? '').replace(/,/g, '').trim()))
    .filter((n) => Number.isFinite(n));

  if (fn === 'COUNT') return String(nums.length);
  if (nums.length === 0) return 'n/a';
  if (fn === 'SUM') return nums.reduce((a, b) => a + b, 0).toFixed(2);
  if (fn === 'AVG') return (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2);
  if (fn === 'MIN') return Math.min(...nums).toFixed(2);
  if (fn === 'MAX') return Math.max(...nums).toFixed(2);
  if (fn === 'STDEV') {
    if (nums.length < 2) return '0.00';
    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / (nums.length - 1);
    return Math.sqrt(variance).toFixed(2);
  }
  return '';
}

/**
 * Evaluates row-level formula expressions such as =DIFF_MEAN(colKey) or =PCT_MAX(colKey).
 */
export function evaluateRowFormula(
  formula: string,
  row: StructuredRow,
  allRows: StructuredRow[]
): string {
  const trimmed = formula.trim();
  const diffMatch = trimmed.match(/^=DIFF_MEAN\(([a-zA-Z0-9_-]+)\)$/i);
  if (diffMatch) {
    const key = diffMatch[1];
    const val = Number(String(row.cells[key] ?? '').replace(/,/g, '').trim());
    const nums = allRows
      .map((r) => Number(String(r.cells[key] ?? '').replace(/,/g, '').trim()))
      .filter((n) => Number.isFinite(n));
    if (!Number.isFinite(val) || nums.length === 0) return 'n/a';
    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const diff = val - mean;
    return `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}`;
  }

  const pctMatch = trimmed.match(/^=PCT_MAX\(([a-zA-Z0-9_-]+)\)$/i);
  if (pctMatch) {
    const key = pctMatch[1];
    const val = Number(String(row.cells[key] ?? '').replace(/,/g, '').trim());
    const nums = allRows
      .map((r) => Number(String(r.cells[key] ?? '').replace(/,/g, '').trim()))
      .filter((n) => Number.isFinite(n));
    const max = nums.length ? Math.max(...nums) : 0;
    if (!Number.isFinite(val) || max === 0) return 'n/a';
    return `${((val / max) * 100).toFixed(1)}%`;
  }

  return evaluateColumnFormula(trimmed, allRows);
}

/**
 * Validates every non-formula cell in a structured table against column schema rules.
 */
export function validateStructuredTable(table: StructuredTableBlock): CellValidationIssue[] {
  const issues: CellValidationIssue[] = [];
  for (const row of table.rows) {
    for (const col of table.columns) {
      if (col.type === 'formula') continue;
      const raw = String(row.cells[col.key] ?? '').trim();
      if (col.required && !raw) {
        issues.push({
          rowId: row.id,
          colKey: col.key,
          message: `${col.label} is required`,
        });
        continue;
      }
      if (raw && col.type === 'number') {
        const cleaned = raw.replace(/,/g, '').replace(/%$/, '');
        if (!Number.isFinite(Number(cleaned))) {
          issues.push({
            rowId: row.id,
            colKey: col.key,
            message: `${col.label} must be numeric`,
          });
        }
      }
      if (raw && col.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        issues.push({
          rowId: row.id,
          colKey: col.key,
          message: `${col.label} should use YYYY-MM-DD`,
        });
      }
    }
  }
  return issues;
}

/**
 * Parses raw CSV or TSV text pasted into the Data Entry Agent into headers + rows.
 */
export function parseRawTabularText(rawText: string): { headers: string[]; rows: string[][] } {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const tabCount = (lines[0].match(/\t/g) || []).length;
  const commaCount = (lines[0].match(/,/g) || []).length;
  const delim = tabCount >= commaCount && tabCount > 0 ? '\t' : ',';

  const splitLine = (line: string): string[] => {
    if (delim === '\t') return line.split('\t').map((c) => c.trim());
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitLine(lines[0]);
  const rows = lines.slice(1).map(splitLine);
  return { headers, rows };
}

function normalizeToken(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Step 2 of the Data Entry Agent: suggests column mappings from uploaded/pasted headers
 * to the target structured table schema.
 */
export function suggestDataEntryMappings(
  sourceHeaders: string[],
  targetColumns: StructuredColumn[]
): DataEntryColumnMapping[] {
  const editableCols = targetColumns.filter((c) => c.type !== 'formula');
  const used = new Set<number>();

  return editableCols.map((col, colIdx) => {
    const targetNorm = normalizeToken(`${col.label} ${col.key}`);
    const targetWords = targetNorm.split(' ').filter((w) => w.length > 1);
    let bestIdx = -1;
    let bestScore = 0;

    sourceHeaders.forEach((hdr, sIdx) => {
      if (used.has(sIdx)) return;
      const srcNorm = normalizeToken(hdr);
      if (!srcNorm) return;
      let score = 0;
      if (srcNorm === targetNorm || srcNorm.includes(targetNorm) || targetNorm.includes(srcNorm)) {
        score += 10;
      }
      for (const w of targetWords) {
        if (srcNorm.includes(w)) score += 3;
      }
      if (col.type === 'entity_ref' && /(id|animal|subject|sample|cell|line|item|name|code)/i.test(hdr)) {
        score += 4;
      }
      if (col.type === 'number' && /(value|score|time|weight|volume|viability|percent|%|delta|dose|count|rate|qty|quantity)/i.test(hdr)) {
        score += 3;
      }
      if (score > bestScore) {
        bestScore = score;
        bestIdx = sIdx;
      }
    });

    // Positional fallback if no semantic match found and column index is available
    if (bestIdx === -1 && colIdx < sourceHeaders.length && !used.has(colIdx)) {
      bestIdx = colIdx;
    }

    if (bestIdx !== -1) used.add(bestIdx);
    return {
      targetColKey: col.key,
      targetLabel: col.label,
      sourceHeader: bestIdx >= 0 ? sourceHeaders[bestIdx] : null,
      sourceIndex: bestIdx,
    };
  });
}

/**
 * Step 3 of the Data Entry Agent: extracts rows using confirmed mappings and
 * performs cross-checks for missing required fields, non-numeric coercion, and duplicates.
 */
export function extractAndCrossCheckRows(
  sourceRows: string[][],
  targetColumns: StructuredColumn[],
  mappings: DataEntryColumnMapping[],
  skipIncompleteRequired = false
): DataEntryCrossCheckResult {
  const editableCols = targetColumns.filter((c) => c.type !== 'formula');
  const seenPrimaryKeys = new Set<string>();
  const extracted: DataEntryExtractedRow[] = [];

  sourceRows.forEach((rawRow, idx) => {
    const cells: Record<string, string> = {};
    const flags: string[] = [];

    for (const col of editableCols) {
      const mapping = mappings.find((m) => m.targetColKey === col.key);
      const rawVal =
        mapping && mapping.sourceIndex >= 0 ? String(rawRow[mapping.sourceIndex] ?? '').trim() : '';

      if (col.type === 'number' && rawVal) {
        const cleaned = rawVal.replace(/,/g, '').replace(/%$/, '');
        if (Number.isFinite(Number(cleaned))) {
          cells[col.key] = cleaned;
        } else {
          cells[col.key] = rawVal;
          flags.push(`Non-numeric value "${rawVal}" in ${col.label}`);
        }
      } else {
        cells[col.key] = rawVal;
      }

      if (col.required && !cells[col.key]) {
        flags.push(`Missing required ${col.label}`);
      }
    }

    if (skipIncompleteRequired && flags.some((f) => f.startsWith('Missing required'))) {
      return;
    }

    const firstCol = editableCols[0];
    if (firstCol) {
      const pk = (cells[firstCol.key] || '').toLowerCase();
      if (pk) {
        if (seenPrimaryKeys.has(pk)) {
          flags.push(`Duplicate ${firstCol.label}: ${cells[firstCol.key]}`);
        } else {
          seenPrimaryKeys.add(pk);
        }
      }
    }

    extracted.push({
      id: `ext-${Date.now()}-${idx}`,
      cells,
      flags,
    });
  });

  const flaggedCount = extracted.filter((r) => r.flags.length > 0).length;
  const verifiedCount = extracted.length - flaggedCount;
  const summary =
    flaggedCount === 0
      ? `Cross-check passed: all ${verifiedCount} rows match schema types with zero missing required values.`
      : `Cross-check completed: ${verifiedCount} rows verified cleanly, ${flaggedCount} row${flaggedCount === 1 ? '' : 's'} flagged for review before insert.`;

  return { rows: extracted, verifiedCount, flaggedCount, summary };
}

export function structuredTableToCsv(table: StructuredTableBlock): string {
  const esc = (cell: string) =>
    /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  const header = table.columns.map((c) => esc(c.unit ? `${c.label} (${c.unit})` : c.label)).join(',');
  const lines = table.rows.map((row) =>
    table.columns
      .map((col) =>
        esc(
          col.type === 'formula' && col.formula
            ? evaluateRowFormula(col.formula, row, table.rows)
            : String(row.cells[col.key] ?? '')
        )
      )
      .join(',')
  );
  return [header, ...lines].join('\n');
}

export function structuredTableToNotebookTable(
  table: StructuredTableBlock,
  tableNumber: number
): NotebookTable {
  return {
    id: `tbl-from-${table.id}`,
    number: tableNumber,
    title: `Table ${tableNumber}. ${table.title}`,
    caption: `${STRUCTURED_TABLE_LABELS[table.kind]} (${table.schemaName}) submitted from ConductScience Lab Notebook.`,
    columns: table.columns.map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label)),
    rows: table.rows.map((row) =>
      table.columns.map((col) =>
        col.type === 'formula' && col.formula
          ? evaluateRowFormula(col.formula, row, table.rows)
          : String(row.cells[col.key] ?? '')
      )
    ),
    footnote: `Source table ${table.code} (${table.rows.length} rows).`,
    updatedAt: new Date().toISOString(),
  };
}

export function structuredTableToDataLibraryItem(table: StructuredTableBlock): DataLibraryItem {
  const headers = table.columns.map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label));
  const sampleRows = table.rows.slice(0, 6).map((row) =>
    table.columns.map((col) =>
      col.type === 'formula' && col.formula
        ? evaluateRowFormula(col.formula, row, table.rows)
        : String(row.cells[col.key] ?? '')
    )
  );
  return {
    id: `dl-${table.id}`,
    code: `DATA-${table.code}`,
    shelf: 'my-data',
    title: table.title,
    subtitle: `${STRUCTURED_TABLE_LABELS[table.kind]} · ${table.rows.length} rows x ${table.columns.length} columns`,
    sourceDatabase: 'Lab Notebook Table',
    rowCount: table.rows.length,
    columnCount: table.columns.length,
    headers,
    sampleRows,
    addedAt: new Date().toISOString(),
    pinned: true,
  };
}

export function structuredTableToFigureRows(table: StructuredTableBlock): FigureDataRow[] {
  const labelCol = table.columns.find((c) => c.type === 'entity_ref' || c.type === 'text') ?? table.columns[0];
  const numericCols = table.columns.filter((c) => c.type === 'number');
  const valCol = numericCols[0];
  if (!labelCol || !valCol) return [];

  return table.rows
    .map((row, idx) => {
      const val = Number(String(row.cells[valCol.key] ?? '').replace(/,/g, '').trim());
      if (!Number.isFinite(val)) return null;
      return {
        label: String(row.cells[labelCol.key] || `Row ${idx + 1}`),
        value: val,
      };
    })
    .filter((item): item is FigureDataRow => item !== null);
}

export function buildStructuredTableFromMatrix(
  title: string,
  headers: string[],
  rows: string[][],
  section: SectionKey,
  index = 1,
  kind: StructuredTableKind = 'results',
  sourceLabel?: string
): StructuredTableBlock {
  const now = new Date().toISOString();
  const cleanHeaders = headers.map((h, i) => (h || `Column ${i + 1}`).trim());
  const columns: StructuredColumn[] = cleanHeaders.slice(0, 12).map((hdr, idx) => {
    const sampleVals = rows
      .slice(0, 20)
      .map((r) => String(r[idx] ?? '').trim())
      .filter(Boolean);
    const numCount = sampleVals.filter((v) =>
      Number.isFinite(Number(v.replace(/,/g, '').replace(/%$/, '')))
    ).length;
    const isNum = sampleVals.length > 0 && numCount >= sampleVals.length * 0.7;
    const unitMatch = hdr.match(/\(([^)]+)\)$/);
    return {
      id: `col-${idx + 1}`,
      key: `col_${idx + 1}`,
      label: unitMatch ? hdr.replace(/\s*\([^)]+\)$/, '').trim() : hdr,
      type: idx === 0 ? 'entity_ref' : isNum ? 'number' : 'text',
      unit: unitMatch ? unitMatch[1] : undefined,
      required: idx === 0,
    };
  });

  const structuredRows: StructuredRow[] = rows.slice(0, 200).map((r, rIdx) => {
    const cells: Record<string, string> = {};
    columns.forEach((col, cIdx) => {
      cells[col.key] = String(r[cIdx] ?? '').trim();
    });
    return { id: `mr-${Date.now()}-${rIdx}`, cells };
  });

  return {
    id: `stbl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code: `TBL-${String(index).padStart(2, '0')}`,
    title,
    kind,
    section,
    schemaName: sourceLabel ? `Imported from ${sourceLabel}` : 'Mounted Data Schema v1',
    columns,
    rows: structuredRows,
    status: 'draft',
    sourceLabel,
    updatedAt: now,
  };
}
