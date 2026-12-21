import { describe, expect, it } from 'vitest';
import {
  CONDUCTSCIENCE_LIBRARIES,
  STORE_DATASET_PACKS,
  STORE_HARDWARE_CATALOG,
  STORE_SOFTWARE_MODULES,
  buildStructuredTableFromMatrix,
  createStructuredTable,
  evaluateColumnFormula,
  evaluateRowFormula,
  extractAndCrossCheckRows,
  parseRawTabularText,
  structuredTableToCsv,
  structuredTableToDataLibraryItem,
  structuredTableToFigureRows,
  structuredTableToNotebookTable,
  suggestDataEntryMappings,
  validateStructuredTable,
} from '../structuredTableEngine';

describe('ELN Core Structured Tables & Data Entry Agent', () => {
  it('creates all 4 Benchling-style structured table templates with valid schemas', () => {
    const kinds = ['results', 'materials', 'registration', 'lookup'] as const;
    for (const kind of kinds) {
      const tbl = createStructuredTable(kind, 'results', 1);
      expect(tbl.kind).toBe(kind);
      expect(tbl.status).toBe('draft');
      expect(tbl.columns.length).toBeGreaterThanOrEqual(4);
      expect(tbl.rows.length).toBeGreaterThanOrEqual(1);
      expect(validateStructuredTable(tbl)).toEqual([]);
    }
  });

  it('evaluates column summary formulas and row-level diff formulas accurately', () => {
    const tbl = createStructuredTable('results', 'results', 1);
    expect(evaluateColumnFormula('=COUNT(primary)', tbl.rows)).toBe('3');
    expect(evaluateColumnFormula('=AVG(primary)', tbl.rows)).toBe('79.80');
    expect(evaluateColumnFormula('=MIN(primary)', tbl.rows)).toBe('68.40');
    expect(evaluateColumnFormula('=MAX(primary)', tbl.rows)).toBe('86.80');
    expect(evaluateColumnFormula('=SUM(primary)', tbl.rows)).toBe('239.40');
    expect(Number(evaluateColumnFormula('=STDEV(primary)', tbl.rows))).toBeGreaterThan(9);

    const rowDiff = evaluateRowFormula('=DIFF_MEAN(primary)', tbl.rows[0], tbl.rows);
    expect(rowDiff).toBe('-11.40');
    const pctMax = evaluateRowFormula('=PCT_MAX(primary)', tbl.rows[2], tbl.rows);
    expect(pctMax).toBe('100.0%');
  });

  it('flags missing required cells and non-numeric values in numeric columns', () => {
    const tbl = createStructuredTable('results', 'results', 1);
    tbl.rows[0].cells.sample = '';
    tbl.rows[1].cells.primary = 'not-a-number';
    const issues = validateStructuredTable(tbl);
    expect(issues.length).toBe(2);
    expect(issues.some((i) => i.colKey === 'sample')).toBe(true);
    expect(issues.some((i) => i.colKey === 'primary')).toBe(true);
  });

  it('runs the 3-step Data Entry Agent: parse -> suggest mappings -> cross-check & flag', () => {
    const tbl = createStructuredTable('results', 'results', 1);
    const raw = [
      'Sample ID,Condition,Viability %,Duration',
      'CL-101,Control,72.5%,42.0',
      'CL-102,Treated,88.1%,65.3',
      'CL-102,Treated,bad_num,61.0',
      ',Control,60.0,39.0',
    ].join('\n');

    const { headers, rows } = parseRawTabularText(raw);
    expect(headers).toEqual(['Sample ID', 'Condition', 'Viability %', 'Duration']);
    expect(rows).toHaveLength(4);

    const mappings = suggestDataEntryMappings(headers, tbl.columns);
    expect(mappings[0].sourceIndex).toBe(0);
    expect(mappings[1].sourceIndex).toBe(1);
    expect(mappings[2].sourceIndex).toBe(2);

    const result = extractAndCrossCheckRows(rows, tbl.columns, mappings, false);
    expect(result.rows).toHaveLength(4);
    expect(result.verifiedCount).toBe(2);
    expect(result.flaggedCount).toBe(2);
    // Percentage sign stripped cleanly on verified row
    expect(result.rows[0].cells.primary).toBe('72.5');
    // Duplicate + non-numeric flagged on row 3
    expect(result.rows[2].flags.some((f) => f.includes('Duplicate'))).toBe(true);
    expect(result.rows[2].flags.some((f) => f.includes('Non-numeric'))).toBe(true);
    // Missing required flagged on row 4
    expect(result.rows[3].flags.some((f) => f.includes('Missing required'))).toBe(true);

    // Skipping incomplete rows drops row 4 cleanly
    const skipped = extractAndCrossCheckRows(rows, tbl.columns, mappings, true);
    expect(skipped.rows).toHaveLength(3);
  });

  it('converts structured tables to CSV, Data Library items, Figure rows, and Notebook tables', () => {
    const tbl = createStructuredTable('results', 'results', 2);
    const csv = structuredTableToCsv(tbl);
    expect(csv).toContain('Primary Readout (%)');
    expect(csv).toContain('CL-080');

    const dlItem = structuredTableToDataLibraryItem(tbl);
    expect(dlItem.shelf).toBe('my-data');
    expect(dlItem.rowCount).toBe(3);
    expect(dlItem.code).toBe('DATA-TBL-02');

    const figRows = structuredTableToFigureRows(tbl);
    expect(figRows).toHaveLength(3);
    expect(figRows[0]).toEqual({ label: 'CL-080', value: 68.4 });

    const nbTable = structuredTableToNotebookTable(tbl, 1);
    expect(nbTable.title).toContain('Table 1.');
    expect(nbTable.rows).toHaveLength(3);
  });

  it('builds typed structured tables automatically from uploaded matrices and exposes full ecosystem catalogs', () => {
    const mounted = buildStructuredTableFromMatrix(
      'Open Field Metrics',
      ['Animal ID', 'Group', 'Velocity (cm/s)', 'Center Time (s)'],
      [
        ['ANI-10', 'Control', '6.2', '34.5'],
        ['ANI-11', 'Treated', '6.8', '58.2'],
      ],
      'results',
      3,
      'results',
      'DATA-01'
    );
    expect(mounted.columns[2].type).toBe('number');
    expect(mounted.columns[2].unit).toBe('cm/s');
    expect(mounted.columns[2].label).toBe('Velocity');
    expect(mounted.rows).toHaveLength(2);

    expect(CONDUCTSCIENCE_LIBRARIES.length).toBe(18);
    expect(STORE_HARDWARE_CATALOG.length).toBeGreaterThanOrEqual(8);
    expect(STORE_SOFTWARE_MODULES.length).toBeGreaterThanOrEqual(8);
    expect(STORE_DATASET_PACKS.length).toBeGreaterThanOrEqual(3);
  });
});
