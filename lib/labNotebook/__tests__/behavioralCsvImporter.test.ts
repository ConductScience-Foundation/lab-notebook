import { describe, expect, it } from 'vitest';
import {
  SAMPLE_BEHAVIORAL_FIXTURES,
  buildNotebookDocumentFromBehavioralImport,
  detectBehavioralCsvFormat,
  parseBehavioralCsv,
} from '@/lib/labNotebook/behavioralCsvImporter';
import { importUniversalManuscriptFile } from '@/lib/labNotebook/importManuscriptFile';

describe('behavioralCsvImporter (EthoVision XT, ANY-maze, DeepLabCut)', () => {
  it('sniffs and parses EthoVision XT multi-line metadata semicolon exports with decimal commas', () => {
    const sample = SAMPLE_BEHAVIORAL_FIXTURES.ethovision;
    expect(detectBehavioralCsvFormat(sample.csv)).toBe('ethovision');

    const parsed = parseBehavioralCsv(sample.csv, sample.fileName);
    expect(parsed.format).toBe('ethovision');
    expect(parsed.formatLabel).toBe('EthoVision XT');
    expect(parsed.metadata['Experiment']).toBe('Elevated Plus Maze Cohort B');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.headers).toContain('Duration (s)');
    expect(parsed.headers).toContain('Open arm time (%)');
    expect(parsed.headers).toContain('Closed arm entries');
    // Open arm active in 5 of 8 rows (62.5%), 2 distinct entries
    const openPctIdx = parsed.headers.indexOf('Open arm time (%)');
    const openEntriesIdx = parsed.headers.indexOf('Open arm entries');
    expect(parsed.rows[0][openPctIdx]).toBe('62.5');
    expect(parsed.rows[0][openEntriesIdx]).toBe('2');
    expect(parsed.figureRows.length).toBeGreaterThanOrEqual(2);
    expect(parsed.summaryCsv).toContain('Trial / Subject');
    expect(JSON.parse(parsed.summaryJson).format).toBe('ethovision');
  });

  it('sniffs and parses ANY-maze wide-format trial CSVs with treatment group aggregation', () => {
    const sample = SAMPLE_BEHAVIORAL_FIXTURES.anymaze;
    expect(detectBehavioralCsvFormat(sample.csv)).toBe('anymaze');

    const parsed = parseBehavioralCsv(sample.csv, sample.fileName);
    expect(parsed.format).toBe('anymaze');
    expect(parsed.rows).toHaveLength(6);
    expect(parsed.figureRows.map((r) => r.label)).toEqual(['Vehicle', 'Diazepam 1mg/kg']);
    expect(parsed.figureRows[1].value).toBeGreaterThan(parsed.figureRows[0].value);
    expect(parsed.table.title).toContain('ANY-maze');
    expect(JSON.parse(parsed.summaryJson).groups).toEqual(['Vehicle', 'Diazepam 1mg/kg']);
  });

  it('sniffs and parses DeepLabCut 3-row multi-index CSVs with >= 0.6 likelihood filtering', () => {
    const sample = SAMPLE_BEHAVIORAL_FIXTURES.deeplabcut;
    expect(detectBehavioralCsvFormat(sample.csv)).toBe('deeplabcut');

    const parsed = parseBehavioralCsv(sample.csv, sample.fileName);
    expect(parsed.format).toBe('deeplabcut');
    expect(parsed.rows).toHaveLength(2);
    // nose has 5 of 6 frames >= 0.6 likelihood (83.3%), tailbase has 6 of 6 (100.0%)
    const noseRow = parsed.rows.find((r) => r[0] === 'nose');
    const tailRow = parsed.rows.find((r) => r[0] === 'tailbase');
    expect(noseRow).toBeDefined();
    expect(tailRow).toBeDefined();
    expect(noseRow?.[1]).toBe('6');
    expect(noseRow?.[2]).toBe('5');
    expect(noseRow?.[3]).toBe('83.3');
    expect(tailRow?.[2]).toBe('6');
    expect(tailRow?.[3]).toBe('100.0');
    expect(Number(noseRow?.[5])).toBeGreaterThan(0);
    expect(Number(tailRow?.[6])).toBeGreaterThan(0);
  });

  it('returns unknown for generic non-behavioral CSVs and builds an ARRIVE 2.0 NotebookDocument', () => {
    const genericCsv = 'Subject,Age,BMI\nP1,45,24.1\nP2,52,27.3\n';
    expect(detectBehavioralCsvFormat(genericCsv)).toBe('unknown');

    const parsed = parseBehavioralCsv(
      SAMPLE_BEHAVIORAL_FIXTURES.anymaze.csv,
      SAMPLE_BEHAVIORAL_FIXTURES.anymaze.fileName
    );
    const doc = buildNotebookDocumentFromBehavioralImport(parsed, { defaultAuthor: 'Dr. Researcher' });
    expect(doc.checklistName).toBe('ARRIVE 2.0');
    expect(doc.tables).toHaveLength(1);
    expect(doc.figures).toHaveLength(1);
    expect(doc.sections.methods).toContain('ANY-maze');
    expect(doc.sections.results).toContain('ANY-maze');
  });

  it('auto-detects behavioral CSV exports inside importUniversalManuscriptFile', async () => {
    const sample = SAMPLE_BEHAVIORAL_FIXTURES.deeplabcut;
    const file = {
      name: sample.fileName,
      text: async () => sample.csv,
    } as unknown as File;

    const outcome = await importUniversalManuscriptFile(file);
    expect(outcome.kind).toBe('dataset');
    if (outcome.kind !== 'dataset') return;
    expect(outcome.summary).toContain('Auto-detected DeepLabCut');
    expect(outcome.table.title).toContain('DeepLabCut');
    expect(outcome.figure).not.toBeNull();
  });
});
