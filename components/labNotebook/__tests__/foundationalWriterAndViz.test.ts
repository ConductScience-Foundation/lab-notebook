import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import {
  CANONICAL_STORE_PIECE_TYPES,
  computeImprintMonogram,
  inferJournalSpecialty,
  mapJournalToPublisherPreset,
  mapJournalToWriterFamily,
} from '../writerCatalog';
import {
  JOURNAL_PRESET_LIST,
  extractFigureFromText,
  getConductVizKernel,
  getJournalFigurePreset,
  placeNonOverlappingLabels,
  profileFigureData,
  renderFigureSvg,
  runFigureQualityGate,
  type FigureKind,
} from '../figureEngine';
import {
  buildBlindedDocxBytes,
  buildEquatorChecklistCsv,
  buildManuscriptLatex,
  buildRealDocxBytes,
  buildReferencesBibtex,
} from '../exportEngine';
import { buildDocumentFromSeed, buildPreprintSubmissionHref } from '../labNotebookData';
import { verifyClientDiffFallback } from '../ReviewableDiffCard';
import {
  computeWordDiff,
  countSectionsWords,
  makeShortCommitSha,
} from '../VersionHistoryModal';
import {
  parseDocxXmlToSections,
  parseLatexToSections,
  parseMarkdownOrTextToSections,
} from '@/lib/labNotebook/importManuscriptFile';
import {
  compileRawDatasetToFigure,
  extractRealDataFromDocument,
  inspectRawMatrix,
  projectRowsAcrossChartKind,
} from '@/lib/labNotebook/figureDataCompiler';
import {
  extractDataRowsFromSelectedText,
  rankVisualizationsForData,
} from '@/lib/labNotebook/visualRecommendationEngine';
import { GET as searchWritersGet } from '@/app/api/lab-notebook/writers/search/route';

const decoder = new TextDecoder();

describe('Foundational Science Writer Store, ConductViz Multi-Kernel & Exports', () => {
  it('exposes all 9 canonical piece types and maps journal specialties, families, and monograms', () => {
    expect(CANONICAL_STORE_PIECE_TYPES).toHaveLength(9);
    expect(computeImprintMonogram('npj Digital Medicine')).toBe('npj');
    expect(computeImprintMonogram('JAMA Network Open')).toBe('JNO');
    expect(computeImprintMonogram('ConductScience Journal')).toBe('CSJ');
    expect(inferJournalSpecialty('npj Digital Medicine', 'Springer Nature')).toBe('Digital Medicine & AI');
    expect(
      mapJournalToWriterFamily({
        title: 'npj Digital Medicine',
        policyId: 'nature-portfolio',
        publisher: 'Springer Nature',
      })
    ).toBe('npj-digital-medicine');
    expect(
      mapJournalToPublisherPreset({
        title: 'JAMA Network Open',
        policyId: 'jama-network',
        publisher: 'American Medical Association',
      })
    ).toBe('jama-network');
  });

  it('searches the 36,649+ NLM journal catalog via /api/lab-notebook/writers/search', async () => {
    const defaultReq = new NextRequest('https://conductscience.org/api/lab-notebook/writers/search');
    const defaultRes = await searchWritersGet(defaultReq);
    expect(defaultRes.status).toBe(200);
    const defaultJson = await defaultRes.json();
    expect(defaultJson.totalCatalogJournals).toBeGreaterThanOrEqual(36649);
    expect(defaultJson.journals[0].title).toBe('ConductScience Journal');

    const npjReq = new NextRequest('https://conductscience.org/api/lab-notebook/writers/search?q=npj%20digital%20medicine');
    const npjRes = await searchWritersGet(npjReq);
    const npjJson = await npjRes.json();
    expect(npjJson.journals.some((j: { title: string }) => j.title.toLowerCase() === 'npj digital medicine')).toBe(
      true
    );
  });

  it('renders all 4 ConductViz kernels, 36+ publisher presets, KM Numbers-at-Risk, 3D Simplex, and F02 profiler warnings', () => {
    expect(JOURNAL_PRESET_LIST.length).toBeGreaterThanOrEqual(36);
    expect(getJournalFigurePreset('nature-portfolio').singleWidthMm).toBe(88);
    expect(getJournalFigurePreset('science-journals').singleWidthMm).toBe(55);

    const kinds: FigureKind[] = [
      'forest',
      'raincloud',
      'prisma',
      'sankey',
      'km',
      'roc',
      'dca',
      'upset',
      'manhattan',
      'simplex3d',
      'bar',
      'line',
      'scatter',
    ];

    for (const kind of kinds) {
      const fig = extractFigureFromText({
        title: 'OSCE Fisher-Rao Rubric Agreement Study',
        abstractText: 'Primary difference (-6.89%, 95% CI -8.70 to -5.06).',
        resultsText: 'Secondary endpoint (-4.07 cm, 95% CI -5.10 to -3.04).',
        checklistName: 'STROBE',
        preferredKind: kind,
      });
      const svg = renderFigureSvg(fig);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.includes('</svg>')).toBe(true);
      if (kind === 'km') {
        expect(svg).toContain('No. at risk');
      }
      if (kind === 'simplex3d') {
        expect(getConductVizKernel(kind)).toBe('three-3d');
        expect(svg).toContain('p1 = 1');
        const gates = runFigureQualityGate(fig);
        expect(gates.some((g) => g.code === 'C14' && g.passed)).toBe(true);
      }
      if (kind === 'bar') {
        const prof = profileFigureData(fig);
        expect(prof.barSemWarning).toBe(true);
        expect(prof.recommendedKind).toBe('raincloud');
      }
    }
  });

  it('verifies client diffs and generates double-blind .docx, non-destructive sectionOrder, LaTeX, BibTeX, and Preprint links', () => {
    const okBadge = verifyClientDiffFallback(
      'Mortality was 4.2% [1] with $d_{FR} = 0.84$ in 500 patients.',
      'Across 500 patients, mortality reached 4.2% [1] ($d_{FR} = 0.84$).'
    );
    expect(okBadge.passed).toBe(true);
    expect(okBadge.equationsPreserved).toBe(1);
    expect(okBadge.citationsPreserved).toBe(1);

    const badBadge = verifyClientDiffFallback('Mortality was 4.2% [1].', 'Mortality was 9.9% [1].');
    expect(badBadge.passed).toBe(false);
    expect(badBadge.novelNumbers).toContain('9.9%');

    const doc = buildDocumentFromSeed({
      source: 'blank',
      posterCode: 'OSCE-2026',
      title: 'Fisher-Rao Geodesics on Clinical Rubric Simplices',
      track: 'Digital Medicine',
      authors: 'Shuhan He',
      school: 'ConductScience Research Lab',
      checklistName: 'STROBE',
      checklistFocus: [],
      journalSlug: 'conductscience-journal',
      doi: '10.1000/csj.2026.01',
      claimToken: '',
      background: 'Rubric scoring resides on a probability simplex.',
      methods: 'We computed $d_{FR}(p, q) = 2 \\arccos(\\sum \\sqrt{p_i q_i})$ across raters [1].',
      results: 'Agreement improved by 14.2% (95% CI, 9.8 to 18.6; P = .001).',
      conclusions: 'Riemannian geometry respects categorical boundaries.',
      structuredAbstract: 'Structured summary.',
      question: '',
      specialty: 'Digital Medicine',
      datasetName: 'OSCE-Simplex',
      isSignedIn: true,
    });
    doc.sectionOrder = ['abstract', 'introduction', 'results', 'discussion', 'methods', 'references'];
    doc.citations = [
      {
        id: 'c1',
        number: 1,
        title: 'Information Geometry in Medicine',
        authors: 'Amari S',
        venue: 'npj Digital Medicine',
        year: '2025',
        doi: '10.1038/s41746-025-00001-x',
        ama: '1. Amari S. Information Geometry in Medicine. npj Digital Medicine. 2025.',
      },
    ];

    const fullDocxStr = decoder.decode(buildRealDocxBytes(doc));
    const blindedDocxStr = decoder.decode(buildBlindedDocxBytes(doc));
    expect(fullDocxStr).toContain('Shuhan He');
    expect(blindedDocxStr).not.toContain('Shuhan He');
    expect(blindedDocxStr).toContain('Anonymized for Double-Blind Peer Review');
    // Non-destructive section ordering places Discussion before Methods
    expect(fullDocxStr.indexOf('Discussion')).toBeLessThan(fullDocxStr.indexOf('Methods'));

    const latex = buildManuscriptLatex(doc);
    expect(latex).toContain('$d_{FR}(p, q) = 2 \\arccos(\\sum \\sqrt{p_i q_i})$');
    expect(latex).toContain('\\cite{ref1}');
    expect(latex.indexOf('\\section{Discussion}')).toBeLessThan(latex.indexOf('\\section{Methods}'));

    const bib = buildReferencesBibtex(doc);
    expect(bib).toContain('@article{ref1,');
    expect(bib).toContain('10.1038/s41746-025-00001-x');

    const csv = buildEquatorChecklistCsv(doc);
    expect(csv).toContain('STROBE');

    expect(buildPreprintSubmissionHref(doc)).toContain('preprint=1');
  });

  it('computes GitHub-style word diffs, word counts, and deterministic short commit hashes', () => {
    const shaA = makeShortCommitSha('doc-1:Initial baseline:420');
    const shaB = makeShortCommitSha('doc-1:Initial baseline:420');
    expect(shaA).toHaveLength(7);
    expect(shaA).toBe(shaB);

    const diff = computeWordDiff(
      'CagriSema was shown to cause a 14.2% weight reduction [1].',
      'CagriSema was associated with a 14.2% weight reduction [1].'
    );
    expect(diff.addedWords).toBeGreaterThan(0);
    expect(diff.removedWords).toBeGreaterThan(0);
    expect(diff.tokens.some((t) => t.kind === 'del' && t.value.includes('shown'))).toBe(true);
    expect(diff.tokens.some((t) => t.kind === 'add' && t.value.includes('associated'))).toBe(true);

    const wc = countSectionsWords({
      abstract: 'Ten word sample abstract here for testing count.',
      introduction: 'Intro words.',
      methods: '',
      results: '',
      discussion: '',
      references: '',
    });
    expect(wc).toBe(10);
  });

  it('parses Word (.docx XML), LaTeX (.tex), and Markdown (.md) drafts into structured manuscript sections', () => {
    const sampleWordXml = `
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Fisher-Rao Diagnostic Trajectories</w:t></w:r></w:p>
          <w:p><w:r><w:t>Shuhan He, MD, Cory Rohlfsen, MD</w:t></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Abstract</w:t></w:r></w:p>
          <w:p><w:r><w:t>Diagnostic efficiency reached AUROC 0.91 across 140 learners.</w:t></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Methods</w:t></w:r></w:p>
          <w:p><w:r><w:t>Retrospective cohort across three academic medical centers.</w:t></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Results</w:t></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Primary geodesic separation</w:t></w:r></w:p>
          <w:p><w:r><w:t>Closure occurred in 42/120 (35.0%) encounters.</w:t></w:r></w:p>
        </w:body>
      </w:document>
    `;
    const docxParsed = parseDocxXmlToSections(sampleWordXml, 'Fallback');
    expect(docxParsed.title).toBe('Fisher-Rao Diagnostic Trajectories');
    expect(docxParsed.authors).toContain('Shuhan He');
    expect(docxParsed.sections.abstract).toContain('AUROC 0.91');
    expect(docxParsed.sections.methods).toContain('three academic medical centers');
    expect(docxParsed.sections.results).toContain('### Primary geodesic separation');

    const sampleTex = String.raw`
      \title{Simplex Geometry in Clinical Reasoning}
      \author{Shuhan He \and Henry He}
      \begin{document}
      \maketitle
      \begin{abstract}
      Information gain followed $d_{FR}(p, q) = 2 \arccos(\sum \sqrt{p_i q_i})$.
      \end{abstract}
      \section{Introduction}
      Static checklists miss sequential updates \cite{ref1}.
      \section{Results}
      \subsection{Calibration}
      Calibration slope was 0.98.
      \end{document}
    `;
    const texParsed = parseLatexToSections(sampleTex, 'Fallback');
    expect(texParsed.title).toBe('Simplex Geometry in Clinical Reasoning');
    expect(texParsed.authors).toContain('Shuhan He, Henry He');
    expect(texParsed.sections.abstract).toContain('$d_{FR}(p, q) = 2 \\arccos(\\sum \\sqrt{p_i q_i})$');
    expect(texParsed.sections.introduction).toContain('[ref1]');
    expect(texParsed.sections.results).toContain('### Calibration');

    const mdParsed = parseMarkdownOrTextToSections(
      '# Cohort Outcomes\n\n## Introduction\nOpening context.\n\n## Discussion\nKey takeaway.',
      'Fallback'
    );
    expect(mdParsed.title).toBe('Cohort Outcomes');
    expect(mdParsed.sections.introduction).toBe('Opening context.');
    expect(mdParsed.sections.discussion).toBe('Key takeaway.');
  });

  it('compiles raw patient CSV matrices across statistical chart kernels, preserves rows across tab switches, and reports honest data provenance', () => {
    const headers = ['PatientID', 'Arm', 'WeightLossPct', 'FollowUpMonths', 'Event', 'RiskScore', 'Stage2', 'p1', 'p2', 'p3'];
    const rawRows = [
      ['P01', 'CagriSema', '-16.2', '6', '1', '0.88', 'Remission', '70', '20', '10'],
      ['P02', 'CagriSema', '-14.8', '12', '1', '0.92', 'Remission', '65', '25', '10'],
      ['P03', 'CagriSema', '-15.5', '18', '1', '0.81', 'Remission', '60', '30', '10'],
      ['P04', 'CagriSema', '-17.1', '24', '0', '0.74', 'Sustained', '75', '15', '10'],
      ['P05', 'Placebo', '-2.1', '6', '0', '0.24', 'Relapse', '20', '30', '50'],
      ['P06', 'Placebo', '-3.4', '12', '0', '0.31', 'Relapse', '15', '35', '50'],
      ['P07', 'Placebo', '-1.8', '18', '0', '0.19', 'Relapse', '25', '25', '50'],
      ['P08', 'Placebo', '-2.9', '24', '1', '0.79', 'Sustained', '30', '30', '40'],
    ];

    const inspection = inspectRawMatrix(headers, rawRows);
    expect(inspection.rowCount).toBe(8);
    expect(inspection.columns[0].kind).toBe('id');
    expect(inspection.columns[1].kind).toBe('categorical');
    expect(inspection.columns[2].kind).toBe('numeric');
    expect(inspection.columns[4].kind).toBe('binary');

    // 1. Grouped Forest Student-t 95% CIs
    const forestCompiled = compileRawDatasetToFigure({
      datasetName: 'REDEFINE-Cohort',
      headers,
      rows: rawRows,
      kind: 'forest',
      presetId: 'jama-network',
      figureNumber: 1,
      groupCol: 1,
      yCol: 2,
      xCol: 3,
      eventCol: 4,
      zCol: 9,
    });
    expect(forestCompiled.figure.rows).toHaveLength(2);
    const cagriRow = forestCompiled.figure.rows.find((r) => r.label.includes('CagriSema'))!;
    expect(cagriRow.value).toBeCloseTo(-15.9, 1);
    expect(cagriRow.low!).toBeLessThan(cagriRow.value);
    expect(cagriRow.high!).toBeGreaterThan(cagriRow.value);

    // 2. Raincloud median + IQR
    const rainCompiled = compileRawDatasetToFigure({
      datasetName: 'REDEFINE-Cohort',
      headers,
      rows: rawRows,
      kind: 'raincloud',
      presetId: 'nature-portfolio',
      figureNumber: 1,
      groupCol: 1,
      yCol: 2,
      xCol: 3,
      eventCol: 4,
      zCol: 9,
    });
    expect(rainCompiled.figure.rows[0].note).toContain('IQR');

    // 3. Empirical ROC + AUROC & Product-Limit Kaplan-Meier & Sankey & 3D Simplex normalization
    const rocCompiled = compileRawDatasetToFigure({
      datasetName: 'REDEFINE-Cohort',
      headers,
      rows: rawRows,
      kind: 'roc',
      presetId: 'jama-network',
      figureNumber: 2,
      groupCol: 1,
      yCol: 5,
      xCol: 3,
      eventCol: 4,
      zCol: 9,
    });
    expect(rocCompiled.figure.rows.length).toBeGreaterThanOrEqual(3);
    expect(rocCompiled.summary).toContain('AUROC = 1');

    const kmCompiled = compileRawDatasetToFigure({
      datasetName: 'REDEFINE-Cohort',
      headers,
      rows: rawRows,
      kind: 'km',
      presetId: 'nejm',
      figureNumber: 3,
      groupCol: 1,
      yCol: 2,
      xCol: 3,
      eventCol: 4,
      zCol: 9,
    });
    expect(kmCompiled.figure.rows[0].value).toBe(1);
    expect(kmCompiled.figure.rows.every((r) => r.value >= 0 && r.value <= 1)).toBe(true);

    const sankeyCompiled = compileRawDatasetToFigure({
      datasetName: 'REDEFINE-Cohort',
      headers,
      rows: rawRows,
      kind: 'sankey',
      presetId: 'conductscience-journal',
      figureNumber: 4,
      groupCol: 1,
      yCol: 6,
      xCol: 3,
      eventCol: 4,
      zCol: 9,
    });
    expect(sankeyCompiled.figure.rows.some((r) => r.label.includes('CagriSema -> Remission'))).toBe(true);

    const simplexCompiled = compileRawDatasetToFigure({
      datasetName: 'REDEFINE-Cohort',
      headers,
      rows: rawRows,
      kind: 'simplex3d',
      presetId: 'nature-portfolio',
      figureNumber: 5,
      groupCol: 1,
      yCol: 8,
      xCol: 7,
      eventCol: 4,
      zCol: 9,
    });
    const sx0 = simplexCompiled.figure.rows[0];
    expect((sx0.x ?? 0) + sx0.value + (sx0.value2 ?? 0)).toBeCloseTo(1, 3);

    // 4. Non-destructive row projection across chart tabs
    const projectedSimplex = projectRowsAcrossChartKind(forestCompiled.figure.rows, 'forest', 'simplex3d');
    expect(projectedSimplex).toHaveLength(2);
    expect((projectedSimplex[0].x ?? 0) + projectedSimplex[0].value + (projectedSimplex[0].value2 ?? 0)).toBeCloseTo(1, 2);
    const projectedBack = projectRowsAcrossChartKind(forestCompiled.figure.rows, 'forest', 'bar');
    expect(projectedBack[0].value).toBe(forestCompiled.figure.rows[0].value);

    // 5. Multi-source manuscript extraction (Fact Ledger -> Table 1 -> Results proportions -> honest template)
    const blankDoc = buildDocumentFromSeed({
      source: 'blank',
      posterCode: '',
      title: 'Blank Draft',
      track: 'Clinical',
      authors: 'Shuhan He',
      school: '',
      checklistName: 'STROBE',
      checklistFocus: [],
      journalSlug: 'conductscience-journal',
      doi: '',
      claimToken: '',
      background: '',
      methods: '',
      results: '',
      conclusions: '',
      structuredAbstract: '',
      question: '',
      specialty: '',
      datasetName: '',
      isSignedIn: true,
    });
    const templateRes = extractRealDataFromDocument({ doc: blankDoc });
    expect(templateRes.dataOrigin).toBe('template');

    const proseDoc = {
      ...blankDoc,
      sections: {
        ...blankDoc.sections,
        results: 'Diagnostic closure occurred in 42/120 (35.0%) intervention encounters and 18/120 (15.0%) control encounters.',
      },
    };
    const proseRes = extractRealDataFromDocument({ doc: proseDoc });
    expect(proseRes.dataOrigin).toBe('manuscript');
    expect(proseRes.figure.rows.map((r) => r.value)).toEqual(expect.arrayContaining([35, 15]));

    const ledgerDoc = {
      ...proseDoc,
      factLedger: {
        generatedAt: '2026-12-17T00:00:00.000Z',
        sourceMode: 'raw_tabular' as const,
        studyDesign: 'rct',
        claimCeiling: 'causal_rct' as const,
        totalN: 240,
        armDenominators: { Attending: 120, Resident: 120 },
        tuples: [
          {
            id: 't1',
            endpoint: 'Diagnostic AUROC',
            comparisonOrArm: 'Attending',
            metricType: 'AUROC',
            estimate: '0.91',
            lower: '0.87',
            upper: '0.95',
            locked: true,
          },
          {
            id: 't2',
            endpoint: 'Diagnostic AUROC',
            comparisonOrArm: 'Resident',
            metricType: 'AUROC',
            estimate: '0.78',
            lower: '0.72',
            upper: '0.84',
            locked: true,
          },
        ],
        auditFlags: [],
      },
    };
    const ledgerRes = extractRealDataFromDocument({ doc: ledgerDoc });
    expect(ledgerRes.dataOrigin).toBe('ledger');
    expect(ledgerRes.figure.rows[0].value).toBe(0.91);
  });

  it('extracts selected manuscript numbers, autofits all 21 live micro-visuals, and ranks visuals by data effectiveness', () => {
    // 1. Effect estimates + 95% CIs -> Forest #1, live SVG micro-previews on all 21 cards
    const ciSel = extractDataRowsFromSelectedText(
      'Mean weight difference was Semaglutide -6.89% (95% CI -8.70 to -5.06) and Cagrilintide -7.16% (95% CI -9.15 to -5.17).'
    );
    expect(ciSel.hasRealNumbers).toBe(true);
    expect(ciSel.rows).toHaveLength(2);
    const ciRanked = rankVisualizationsForData({
      rows: ciSel.rows,
      currentKind: 'forest',
      sourceHintText: 'Mean difference 95% CI',
    });
    expect(ciRanked).toHaveLength(21);
    expect(ciRanked[0].kind).toBe('forest');
    expect(ciRanked[0].fitLabel).toContain('Recommended #1');
    expect(ciRanked.every((item) => item.previewSvg.startsWith('<svg') && item.shortTitle.length > 2)).toBe(true);
    const barItem = ciRanked.find((r) => r.kind === 'bar')!;
    expect(barItem.fitTier).toBe('caution');

    // 2. Compositional 3D Simplex triples -> 3D Simplex Manifold ranked #1
    const sxSel = extractDataRowsFromSelectedText(
      'Expert trajectory (0.72, 0.18, 0.10) vs Novice trajectory (0.34, 0.36, 0.30)'
    );
    expect(sxSel.suggestedKind).toBe('simplex3d');
    const sxRanked = rankVisualizationsForData({
      rows: sxSel.rows,
      currentKind: 'simplex3d',
      sourceHintText: 'Fisher-Rao simplex trajectory',
    });
    expect(sxRanked[0].kind).toBe('simplex3d');

    // 3. Diagnostic classifier AUROC -> ROC / AUC and Decision Curve ranked top 2
    const rocRanked = rankVisualizationsForData({
      rows: [
        { id: 'r1', label: 't1', x: 0.1, value: 0.78 },
        { id: 'r2', label: 't2', x: 0.25, value: 0.91 },
      ],
      currentKind: 'roc',
      sourceHintText: 'Diagnostic AUROC sensitivity and specificity',
    });
    expect(rocRanked[0].kind).toBe('roc');
  });

  it('repels clustered 3D Simplex point labels with zero bounding-box overlap and honors palette, custom row color, font, and legend overrides', () => {
    // 5 tightly clustered points matching the Fisher-Rao 3D Simplex scenario
    const placed = placeNonOverlappingLabels({
      items: [
        { id: '1', px: 350, py: 245, text: 'LLM baseline rater', color: '#E64B35' },
        { id: '2', px: 344, py: 254, text: 'Resident cohort B', color: '#4DBBD5' },
        { id: '3', px: 332, py: 259, text: 'Resident cohort A', color: '#00A087' },
        { id: '4', px: 314, py: 266, text: 'Calibrated rubric rater', color: '#3C5488' },
        { id: '5', px: 306, py: 269, text: 'Expert consensus (p1, p2, p3)', color: '#F39B7F', bold: true },
      ],
      bounds: { minX: 18, maxX: 702, minY: 46, maxY: 386 },
      fontSize: 10.5,
      spreadMultiplier: 1.04,
    });
    expect(placed).toHaveLength(5);

    // Assert zero pairwise bounding-box overlap across all 5 labels
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        const overlapX = Math.min(a.boxRight, b.boxRight) - Math.max(a.boxLeft, b.boxLeft);
        const overlapY = Math.min(a.boxBottom, b.boxBottom) - Math.max(a.boxTop, b.boxTop);
        expect(overlapX > 0 && overlapY > 0).toBe(false);
      }
    }

    const baseSimplex = extractFigureFromText({
      title: 'Primary outcome comparison across study arms',
      abstractText: '',
      resultsText: '',
      checklistName: 'STROBE',
      preferredKind: 'simplex3d',
    });
    const styledSvg = renderFigureSvg({
      ...baseSimplex,
      cameraAzimuthDeg: -132,
      cameraElevationDeg: 31,
      paletteId: 'nature-npg',
      fontFamilyId: 'georgia',
      fontScale: 1.15,
      labelSpacing: 'wide',
      rows: baseSimplex.rows.map((r, i) => (i === 0 ? { ...r, color: '#7C3AED' } : r)),
    });
    expect(styledSvg).toContain('#7C3AED');
    expect(styledSvg).toContain('#4DBBD5');
    expect(styledSvg).toContain('Georgia');

    const legendSvg = renderFigureSvg({
      ...baseSimplex,
      labelMode: 'legend',
    });
    expect(legendSvg).toContain('>1</text>');
  });
});
