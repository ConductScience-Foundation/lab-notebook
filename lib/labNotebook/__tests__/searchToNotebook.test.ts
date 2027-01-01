import { describe, expect, it } from 'vitest';
import {
  HOMEPAGE_SEARCH_SCOPES,
  buildNotebookHrefFromSearchResult,
  evaluateSubmissionReadiness,
  notebookActionLabelForKind,
} from '../searchToNotebook';
import type { NotebookDocument } from '@/components/labNotebook/labNotebookData';

describe('Search -> Notebook conversion and Notebook-as-Submission readiness', () => {
  it('exposes the 4 canonical homepage search scopes', () => {
    expect(HOMEPAGE_SEARCH_SCOPES.map((s) => s.id)).toEqual([
      'papers',
      'libraries',
      'journals',
      'data',
    ]);
    expect(HOMEPAGE_SEARCH_SCOPES.find((s) => s.id === 'journals')?.href).toBe(
      '/notebook?view=submit'
    );
  });

  it('builds tailored /notebook conversion URLs and verbs per result kind', () => {
    expect(notebookActionLabelForKind('papers')).toBe('Open in Lab Notebook');
    expect(notebookActionLabelForKind('journal-index')).toBe('Submit from Lab Notebook');
    expect(notebookActionLabelForKind('trials')).toBe('Save to Lab Notebook');

    const paperHref = buildNotebookHrefFromSearchResult('papers', 'Papers', {
      title: 'GLP-1 Receptor Agonists in HFpEF',
      href: '/library/papers/38710951',
    });
    expect(paperHref).toContain('/notebook?');
    expect(paperHref).toContain('kind=paper');
    expect(paperHref).toContain('pinTitle=GLP-1');

    const journalHref = buildNotebookHrefFromSearchResult('journal-index', 'Journal Index', {
      title: 'ConductScience Journal',
      href: '/library/journal-index/csj',
    });
    expect(journalHref).toBe('/notebook?view=submit&journalQuery=ConductScience+Journal');

    const trialHref = buildNotebookHrefFromSearchResult('trials', 'Clinical Trials', {
      title: 'NCT05123456',
      href: '/library/trials/NCT05123456',
    });
    expect(trialHref).toContain('/notebook?view=data-library');
    expect(trialHref).toContain('pinDb=Clinical+Trials');
  });

  it('evaluates all 6 Notebook-as-Submission readiness gates accurately', () => {
    const bareDoc: NotebookDocument = {
      id: 'doc-1',
      source: 'blank',
      posterCode: '',
      title: 'Untitled Research Manuscript',
      track: 'ConductScience Lab Notebook',
      authors: '',
      school: '',
      checklistName: 'ARRIVE 2.0',
      journalSlug: 'conductscience-journal',
      doi: '',
      claimToken: '',
      format: 'original-research',
      sections: {
        abstract: '',
        introduction: '',
        methods: '',
        results: '',
        discussion: '',
        references: '',
      },
      sectionLocks: {
        abstract: false,
        introduction: false,
        methods: false,
        results: false,
        discussion: false,
        references: false,
      },
      citations: [],
      citationStyle: 'ama',
      figures: [],
      tables: [],
      pdfSources: [],
      checklistItems: [{ id: 'c1', text: 'Specify strain', checked: false }],
      updatedAt: new Date().toISOString(),
    };

    const bareReport = evaluateSubmissionReadiness(bareDoc);
    expect(bareReport.totalCount).toBe(6);
    expect(bareReport.readyCount).toBe(0);

    const readyDoc: NotebookDocument = {
      ...bareDoc,
      title: 'Spatial Alternation in Mouse T-Maze Under Novel Anxiolytic',
      authors: 'Shuhan He, MD',
      doi: '10.55157/csd.tmaze.2026.001',
      sections: {
        abstract:
          'Background and methods for rodent spatial alternation across 48 C57BL/6J mice evaluated in the ConductScience opaque gray acrylic T-maze with automated ConductVision overhead tracking. Treated animals demonstrated higher spontaneous alternation and lower latency to arm choice across replicated trials compared with vehicle controls.',
        introduction:
          'Preclinical anxiety and working memory assays require reproducible apparatus geometry, standardized lighting, calibrated camera frame rates, and open source behavioral scoring pipelines across independent laboratories. Prior literature often omits physical maze arm measurements, making replication difficult across facilities.',
        methods:
          'Forty-eight adult C57BL/6J mice were randomized equally into treatment and vehicle arms and tested in a ConductScience Mouse T-Maze with 300 x 100 mm arms and 200 mm walls. Sessions were recorded at 30 frames per second, tracked in ConductVision, and exported directly into a cryptographically signed ConductScience Notebook structured table with ARRIVE 2.0 reporting fields.',
        results:
          'Treated mice achieved 86.2% spontaneous alternation compared with 74.0% in vehicle controls (mean difference +12.2 percentage points, P = 0.004, 95% CI 4.1 to 20.3). Mean velocity did not differ significantly between groups (6.3 vs 6.0 cm/s, P = 0.31), confirming that alternation differences were not driven by locomotor impairment.',
        discussion:
          'Standardized apparatus geometry paired with structured lab notebook records and permanent dataset DOIs enables direct cross-study verification and reduces manual formatting errors during manuscript submission.',
        references: '1. He S et al. ConductScience Journal 2026.',
      },
      citations: [
        {
          id: 'cit-1',
          number: 1,
          title: 'Reproducible behavioral scoring',
          authors: 'He S',
          venue: 'ConductScience Journal',
          year: '2026',
          ama: 'He S. ConductScience Journal. 2026.',
        },
      ],
      tables: [
        {
          id: 't1',
          number: 1,
          title: 'Table 1',
          caption: 'Baseline',
          columns: ['Group', 'N'],
          rows: [['Control', '24']],
          footnote: '',
          updatedAt: new Date().toISOString(),
        },
      ],
      checklistItems: [{ id: 'c1', text: 'Specify strain', checked: true }],
    };

    const readyReport = evaluateSubmissionReadiness(readyDoc);
    expect(readyReport.readyCount).toBe(6);
    expect(readyReport.gates.every((g) => g.ok)).toBe(true);
  });
});
