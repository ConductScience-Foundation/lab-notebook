'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Upload } from 'lucide-react';
import styles from './labNotebook.module.css';
import elnStyles from './elnCore.module.css';
import WriterImprintIcon from './WriterImprintIcon';
import {
  buildMainSiteSubmissionHref,
  buildPreprintSubmissionHref,
  saveSubmissionHandoffDraft,
  type CitationStyle,
  type NotebookDocument,
  type NotebookView,
} from './labNotebookData';
import { evaluateSubmissionReadiness } from '@/lib/labNotebook/searchToNotebook';
import type { WriterStoreJournalEntry } from './writerCatalog';
import {
  JOURNAL_STORE_CATALOG,
  downloadJournalBranchPackageZip,
  rankJournalsForManuscript,
  type JournalFitResult,
  type JournalStoreItem,
  type WriterJournalFamilyId,
} from './submissionNavigatorEngine';

interface SubmissionNavigatorProps {
  doc: NotebookDocument;
  isPro: boolean;
  isResearcherPlus: boolean;
  initialJournalQuery?: string;
  onRequireUpgrade: (featureLabel: string, requiredTier: 'pro' | 'researcher_plus') => void;
  onApplyJournalBranch: (params: {
    journal: JournalStoreItem;
    citationStyle: CitationStyle;
    writerFamilyId: WriterJournalFamilyId;
  }) => void;
  onDraftCoverLetter: (journal: JournalStoreItem) => Promise<string>;
  onDropPaperForSubmission?: (file: File) => Promise<void>;
  onNavigateView?: (view: NotebookView) => void;
  onBackToEditor: () => void;
}

const SPECIALTIES = [
  'All',
  'General Medicine',
  'Endocrinology',
  'Cardiology',
  'Digital Health',
  'AI & Informatics',
  'Public Health',
  'Neurology',
  'Emergency Medicine',
  'Medical Education',
];

export function SubmissionNavigator({
  doc,
  isPro,
  isResearcherPlus,
  initialJournalQuery = '',
  onRequireUpgrade,
  onApplyJournalBranch,
  onDraftCoverLetter,
  onDropPaperForSubmission,
  onNavigateView,
  onBackToEditor,
}: SubmissionNavigatorProps) {
  const [query, setQuery] = useState(initialJournalQuery);
  const [specialty, setSpecialty] = useState('All');
  const [feeModel, setFeeModel] = useState('all');
  const [aiPolicy, setAiPolicy] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [draftingCover, setDraftingCover] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [importingPaper, setImportingPaper] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [notice, setNotice] = useState('');
  const [catalogHits, setCatalogHits] = useState<WriterStoreJournalEntry[]>([]);
  const [catalogTotal, setCatalogTotal] = useState<number>(36651);
  const dropInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialJournalQuery) setQuery(initialJournalQuery);
  }, [initialJournalQuery]);

  const readiness = useMemo(() => evaluateSubmissionReadiness(doc), [doc]);

  const handleDropFile = async (file: File | null) => {
    if (!file || !onDropPaperForSubmission) return;
    setImportingPaper(true);
    setNotice('');
    try {
      await onDropPaperForSubmission(file);
      setNotice(`Imported "${file.name}" into your Submission Notebook. Review the readiness checklist below and pick a journal to format and submit.`);
    } finally {
      setImportingPaper(false);
    }
  };

  useEffect(() => {
    const qTrim = query.trim();
    if (qTrim.length < 2) {
      setCatalogHits([]);
      return;
    }
    const timer = setTimeout(() => {
      void fetch(`/api/lab-notebook/writers/search?q=${encodeURIComponent(qTrim)}&limit=12`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { journals?: WriterStoreJournalEntry[]; totalCatalogJournals?: number } | null) => {
          if (data?.journals) setCatalogHits(data.journals);
          if (typeof data?.totalCatalogJournals === 'number') setCatalogTotal(data.totalCatalogJournals);
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const { strength, results } = useMemo(
    () => rankJournalsForManuscript(doc, { query, specialty, feeModel, aiPolicy }),
    [doc, query, specialty, feeModel, aiPolicy]
  );

  const selectedResult: JournalFitResult | null =
    results.find((r) => r.journal.id === selectedId) || null;

  const handleOpenBranch = (item: JournalFitResult) => {
    setSelectedId(item.journal.id);
    setCoverLetter(
      `Dear Editors of ${item.journal.name},\n\nWe are pleased to submit our manuscript, "${doc.title}", for consideration. Our study (${strength.designLabel}; ${strength.sampleSummary}) adheres to ${doc.checklistName} reporting standards and includes publication-grade figures and structured tables.\n\nAll authors have approved this submission and confirm it is not under review elsewhere.\n\nSincerely,\n${doc.authors || 'The Authors'}${doc.school ? `\n${doc.school}` : ''}`
    );
    setNotice('');
  };

  const handleAiCoverLetter = async (journal: JournalStoreItem) => {
    if (!isResearcherPlus) {
      onRequireUpgrade('AI-tailored journal cover letters & custom journal writers', 'researcher_plus');
      return;
    }
    setDraftingCover(true);
    const text = await onDraftCoverLetter(journal);
    setDraftingCover(false);
    if (text) setCoverLetter(text);
  };

  const handleDownloadPackage = async (journal: JournalStoreItem) => {
    if (!journal.isConductScienceDirect && !isPro) {
      onRequireUpgrade(`Multi-journal reformat package for ${journal.name}`, 'pro');
      return;
    }
    setExportingZip(true);
    await downloadJournalBranchPackageZip(doc, journal, coverLetter);
    setExportingZip(false);
    setNotice(`Downloaded ${journal.name} submission package (.zip) with resized ${journal.figurePresetId} figures, cover letter, and publisher AI disclosure.`);
  };

  const directSubmitHref = (journal: JournalStoreItem) =>
    buildMainSiteSubmissionHref({
      ...doc,
      journalSlug: journal.directJournalSlug || journal.slug,
    });

  return (
    <section className={styles.figureSheet} aria-label='Submission Navigator journal store'>
      <div className={styles.figureHeader}>
        <div>
          <h1 className={styles.sheetH1}>Submit from Notebook</h1>
          <p className={styles.mutedLine}>
            Drop in a finished paper or promote your current notebook draft. Format for ConductScience Journal, JAMSA, or 36,651 indexed journals, verify readiness, and submit.
          </p>
        </div>
        <div className={elnStyles.structuredToolbar}>
          <Link
            href={buildMainSiteSubmissionHref(doc)}
            className={elnStyles.primaryBtn}
            onClick={() => saveSubmissionHandoffDraft(doc)}
          >
            Submit to ConductScience ($0)
          </Link>
          <Link
            href='/submission?form=steps'
            className={elnStyles.secondaryBtn}
            onClick={() => saveSubmissionHandoffDraft(doc)}
          >
            Switch to traditional submission
          </Link>
          <Link
            href={buildPreprintSubmissionHref(doc)}
            className={elnStyles.ghostBtn}
            onClick={() => saveSubmissionHandoffDraft(doc)}
          >
            Post Preprint ($0)
          </Link>
          <button type='button' className={elnStyles.secondaryBtn} onClick={onBackToEditor}>
            Back to notebook
          </button>
        </div>
      </div>

      {/* Drop-in Paper Submission Workbench */}
      {onDropPaperForSubmission && (
        <div
          className={dragActive ? elnStyles.dropZoneActive : elnStyles.dropZone}
          role='region'
          aria-label='Drop a paper to format for submission'
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const dropped = e.dataTransfer.files?.[0] ?? null;
            void handleDropFile(dropped);
          }}
        >
          <div className={elnStyles.rowMain}>
            <h2 className={elnStyles.rowTitle}>Drop in a manuscript to format for submission</h2>
            <p className={elnStyles.rowDesc}>
              Upload a Word (.docx), PDF (.pdf), LaTeX (.tex), or Markdown (.md) paper. ConductScience parses title, authors, abstract, sections, and references straight into this Notebook so you can format and submit without retyping forms.
            </p>
          </div>
          <div className={elnStyles.rowActions}>
            <input
              ref={dropInputRef}
              type='file'
              accept='.docx,.pdf,.tex,.md,.markdown,.txt'
              hidden
              aria-label='Upload manuscript file (.docx, .pdf, .tex, .md)'
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                void handleDropFile(picked);
                e.target.value = '';
              }}
            />
            <button
              type='button'
              className={elnStyles.primaryBtn}
              disabled={importingPaper}
              onClick={() => dropInputRef.current?.click()}
            >
              <Upload size={14} aria-hidden='true' />
              <span>{importingPaper ? 'Parsing manuscript...' : 'Drop or choose .docx / .pdf / .tex / .md'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Live 6-Point Notebook-as-Submission Readiness Checklist */}
      <div style={{ marginBottom: 22 }} role='region' aria-label='Submission readiness checklist'>
        <div className={elnStyles.readinessSummaryBar}>
          <h2 className={elnStyles.sectionSubhead} style={{ margin: 0 }}>
            Submission readiness ({readiness.readyCount}/{readiness.totalCount} complete)
          </h2>
          <span className={elnStyles.rowMeta}>
            Active draft: {doc.title} · {readiness.wordCount.toLocaleString()} words
          </span>
        </div>
        <ul className={elnStyles.editorialList}>
          {readiness.gates.map((gate) => (
            <li key={gate.id} className={elnStyles.editorialRow}>
              <div className={elnStyles.rowMain}>
                <div className={elnStyles.rowTitleLine}>
                  <span className={elnStyles.rowTitle}>{gate.label}</span>
                  <span className={gate.ok ? elnStyles.statusCellSubmitted : elnStyles.statusCellWarning}>
                    {gate.ok ? 'Ready' : 'Needs attention'}
                  </span>
                </div>
                <p className={elnStyles.rowDesc}>{gate.detail}</p>
              </div>
              {onNavigateView && (
                <div className={elnStyles.rowActions}>
                  <button
                    type='button'
                    className={elnStyles.secondaryBtn}
                    onClick={() => onNavigateView(gate.targetView)}
                  >
                    {gate.actionLabel}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* Manuscript Data-Strength Rubric Strip */}
      <div className={styles.strengthBand} role='region' aria-label='Manuscript data strength assessment'>
        <div className={styles.strengthTop}>
          <div>
            <div className={styles.gateLabel}>
              Data Strength Score: <strong>{strength.score}/100</strong> · {strength.designLabel}
            </div>
            <div className={styles.mutedLine}>
              {strength.sampleSummary} · {strength.wordCount.toLocaleString()} words · {(doc.figures?.length ?? 0)} figure(s) · {(doc.tables?.length ?? 0)} table(s) · {doc.citations.length} reference(s)
            </div>
          </div>
          <span className={styles.paperKind}>
            {catalogTotal.toLocaleString()} indexed NLM destinations
          </span>
        </div>
        <div className={styles.strengthCols}>
          <div>
            <div className={styles.fieldLabel}>Verified evidence strengths</div>
            <ul className={styles.proList}>
              {strength.strengths.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ul>
          </div>
          {strength.gaps.length > 0 && (
            <div>
              <div className={styles.fieldLabel}>Top lifts to improve acceptance odds</div>
              <ul className={styles.proList}>
                {strength.gaps.map((g, idx) => (
                  <li key={idx}>{g}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Storefront Search & Facet Filter Bar */}
      <div className={styles.navFilterBar}>
        <input
          type='search'
          className={styles.input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='Search journals, publishers, or specialties (e.g. JAMA, npj, Obesity, BMJ)'
          aria-label='Search target journals'
        />
        <select
          className={styles.formatSelect}
          value={specialty}
          onChange={(e) => setSpecialty(e.target.value)}
          aria-label='Filter by specialty'
        >
          {SPECIALTIES.map((sp) => (
            <option key={sp} value={sp}>
              {sp === 'All' ? 'All specialties' : sp}
            </option>
          ))}
        </select>
        <select
          className={styles.formatSelect}
          value={feeModel}
          onChange={(e) => setFeeModel(e.target.value)}
          aria-label='Filter by fee model'
        >
          <option value='all'>All fee models</option>
          <option value='diamond-oa'>$0 Diamond Open Access</option>
          <option value='apc-oa'>APC Open Access</option>
          <option value='hybrid'>Subscription / Hybrid</option>
        </select>
        <select
          className={styles.formatSelect}
          value={aiPolicy}
          onChange={(e) => setAiPolicy(e.target.value)}
          aria-label='Filter by AI policy'
        >
          <option value='all'>All AI policies</option>
          <option value='allowed-declare'>AI Allowed (Declare)</option>
          <option value='declare-required'>Formal AI Disclosure Required</option>
        </select>
      </div>

      {notice && (
        <div className={styles.statusStrip} role='status'>
          <span>{notice}</span>
          <button type='button' className={styles.linkBtn} onClick={() => setNotice('')}>
            Dismiss
          </button>
        </div>
      )}

      {/* Selected Journal Branch & Auto-Reformat Workbench */}
      {selectedResult && (
        <div className={styles.branchPanel} role='region' aria-label='Journal branch reformat workspace'>
          <div className={styles.figureHeader}>
            <div>
              <h2 className={styles.sectionTitle}>
                Journal Branch: {selectedResult.journal.name}
              </h2>
              <p className={styles.mutedLine}>
                {selectedResult.journal.publisher} · {selectedResult.journal.cslStyleLabel} · {selectedResult.journal.abstractStyle}
              </p>
            </div>
            <button type='button' className={styles.linkBtn} onClick={() => setSelectedId(null)}>
              Close branch
            </button>
          </div>

          <div className={styles.figureGateGrid}>
            {selectedResult.complianceChecks.map((chk, i) => (
              <div key={i} className={styles.figureGateItem}>
                <span className={chk.ok ? styles.gatePass : styles.gateWarn}>
                  {chk.ok ? '✓' : '!'}
                </span>
                <div>
                  <div className={styles.gateLabel}>{chk.label}</div>
                  <div className={styles.mutedLine}>{chk.detail}</div>
                </div>
              </div>
            ))}
          </div>

          {selectedResult.whatIfLifts.length > 0 && (
            <div className={styles.panelSection}>
              <div className={styles.subTitle}>
                What-If Acceptance Lift ({selectedResult.acceptanceLowPct}% to {selectedResult.acceptanceHighPct}% estimated · {selectedResult.confidence} confidence)
              </div>
              {isResearcherPlus || selectedResult.journal.isConductScienceDirect ? (
                <ul className={styles.proList}>
                  {selectedResult.whatIfLifts.map((w, i) => (
                    <li key={i}>
                      <strong>+{w.liftPct}%</strong>: {w.action}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className={styles.emptyFigureStrip}>
                  <span className={styles.mutedLine}>
                    Unlock full What-If acceptance gap analysis and custom journal writer restyling with Researcher Plus.
                  </span>
                  <button
                    type='button'
                    className={styles.btnOutline}
                    onClick={() =>
                      onRequireUpgrade('Full What-If Acceptance Simulator & Custom Journal Writers', 'researcher_plus')
                    }
                  >
                    Unlock Researcher Plus
                  </button>
                </div>
              )}
            </div>
          )}

          <div className={styles.panelSection}>
            <div className={styles.subTitle}>
              Publisher-Exact Generative AI Disclosure (
              <Link
                href={`/journals/ai-rules/${selectedResult.journal.aiPolicySlug}`}
                target='_blank'
                rel='noopener noreferrer'
                className={styles.linkBtn}
              >
                view /journals/ai-rules/{selectedResult.journal.aiPolicySlug}
              </Link>
              )
            </div>
            <p className={styles.mutedLine}>{selectedResult.journal.aiDisclosureTemplate}</p>
          </div>

          <div className={styles.fieldStack}>
            <div className={styles.dataTableHead}>
              <span className={styles.fieldLabel}>Tailored Submission Cover Letter</span>
              <button
                type='button'
                className={styles.btnOutline}
                disabled={draftingCover}
                onClick={() => void handleAiCoverLetter(selectedResult.journal)}
              >
                {draftingCover
                  ? 'Drafting with ConductScience Writer...'
                  : `Draft with AI Writer${!isResearcherPlus ? ' (Plus)' : ''}`}
              </button>
            </div>
            <textarea
              className={styles.input}
              rows={5}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              aria-label='Journal submission cover letter'
            />
          </div>

          <div className={styles.figureActionBar}>
            <button
              type='button'
              className={styles.btnOutline}
              onClick={() => {
                onApplyJournalBranch({
                  journal: selectedResult.journal,
                  citationStyle: selectedResult.journal.citationStyle,
                  writerFamilyId: selectedResult.journal.writerFamilyId,
                });
                setNotice(
                  `Switched active manuscript citations to ${selectedResult.journal.citationStyle.toUpperCase()} and Writer Picker to ${selectedResult.journal.name} house style.`
                );
              }}
            >
              Apply Journal Style &amp; Writer
            </button>
            <button
              type='button'
              className={styles.btnIndigo}
              disabled={exportingZip}
              onClick={() => void handleDownloadPackage(selectedResult.journal)}
            >
              {exportingZip
                ? 'Building package...'
                : `Download ${selectedResult.journal.name.split('(')[0].trim()} Package (.zip)`}
            </button>
            {selectedResult.journal.isConductScienceDirect ? (
              <Link
                href={directSubmitHref(selectedResult.journal)}
                className={styles.btnIndigo}
                onClick={() =>
                  saveSubmissionHandoffDraft({
                    ...doc,
                    journalSlug: selectedResult.journal.directJournalSlug || selectedResult.journal.slug,
                  })
                }
              >
                Direct Submit ($0)
              </Link>
            ) : (
              <a
                href={selectedResult.journal.submissionUrl}
                target='_blank'
                rel='noopener noreferrer'
                className={styles.linkBtn}
              >
                Open journal submission portal
              </a>
            )}
          </div>
        </div>
      )}

      {/* Storefront Journal Cards Grid */}
      <div className={styles.storeGrid}>
        {results.map((item) => {
          const j = item.journal;
          const isSelected = selectedId === j.id;
          return (
            <article
              key={j.id}
              className={isSelected ? styles.storeCardActive : styles.storeCard}
            >
              <div className={styles.storeCardTop}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
                  <WriterImprintIcon title={j.name} paletteKey={j.figurePresetId} size={36} />
                  <div>
                    <div className={styles.paperKind}>
                      {j.isConductScienceDirect ? '$0 Direct Publish · ConductScience' : j.publisher}
                    </div>
                    <h2 className={styles.storeCardTitle}>{j.name}</h2>
                  </div>
                </div>
                <div className={styles.scoreCol}>
                  <span className={styles.fitScore}>{item.fitScore} fit</span>
                  <span className={styles.acceptBand}>
                    {isResearcherPlus || j.isConductScienceDirect
                      ? `${item.acceptanceLowPct}-${item.acceptanceHighPct}% est.`
                      : 'Est. % (Plus)'}
                  </span>
                </div>
              </div>

              <div className={styles.storeMetaLine}>
                <span>{j.feeLabel}</span>
                <span>{item.wordLimitForFormat.toLocaleString()} words max</span>
                <span>{j.cslStyleLabel}</span>
                <span>~{j.medianDecisionDays}d decision</span>
              </div>

              <p className={styles.mutedLine}>
                {j.abstractStyle} · Indexing: {j.indexing.join(', ')}
              </p>

              <div className={styles.storeActions}>
                <button
                  type='button'
                  className={j.isConductScienceDirect ? styles.btnOutline : styles.btnIndigo}
                  onClick={() => handleOpenBranch(item)}
                >
                  Reformat &amp; Branch
                </button>
                {j.isConductScienceDirect && (
                  <Link
                    href={directSubmitHref(j)}
                    className={styles.btnIndigo}
                    onClick={() =>
                      saveSubmissionHandoffDraft({
                        ...doc,
                        journalSlug: j.directJournalSlug || j.slug,
                      })
                    }
                  >
                    Direct Submit ($0)
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {catalogHits.length > 0 && (
        <div className={styles.panelSection} style={{ marginTop: '1.25rem' }}>
          <h2 className={styles.subTitle}>
            Full NLM Journal Index Matches ({catalogHits.length} shown of {catalogTotal.toLocaleString()} journals)
          </h2>
          <div className={styles.storeGrid} style={{ marginTop: '0.75rem' }}>
            {catalogHits.map((hit) => (
              <article key={hit.id} className={styles.storeCard}>
                <div className={styles.storeCardTop}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
                    <WriterImprintIcon
                      title={hit.title}
                      paletteKey={hit.paletteKey}
                      monogram={hit.iconMonogram}
                      size={36}
                    />
                    <div>
                      <div className={styles.paperKind}>
                        {hit.publisher}
                        {hit.issn ? ` · ISSN ${hit.issn}` : ''}
                      </div>
                      <h3 className={styles.storeCardTitle}>{hit.title}</h3>
                    </div>
                  </div>
                </div>
                <p className={styles.mutedLine}>
                  {hit.specialty}
                  {hit.cslStyleTitle ? ` · ${hit.cslStyleTitle}` : ''}
                  {hit.manuscriptWordsLimit ? ` · ${hit.manuscriptWordsLimit.toLocaleString()}w max` : ''}
                </p>
                <div className={styles.storeActions}>
                  <button
                    type='button'
                    className={styles.btnIndigo}
                    onClick={() => {
                      onApplyJournalBranch({
                        journal: {
                          id: hit.id,
                          slug: hit.nlmId,
                          name: hit.title,
                          publisher: hit.publisher,
                          isConductScienceDirect: hit.id.startsWith('cs-'),
                          specialties: [hit.specialty],
                          keywords: [hit.specialty.toLowerCase()],
                          acceptedFormats: ['original-research', 'brief-report', 'study-protocol'],
                          feeModel: 'hybrid',
                          feeLabel: hit.publisher,
                          aiPolicyStatus: 'allowed-declare',
                          aiPolicySlug: hit.policyId || 'nature-portfolio',
                          aiDisclosureTemplate:
                            'Authors used ConductScience Lab Notebook for formatting and statistical verification and take full responsibility for the content.',
                          citationStyle: hit.cslStyleId?.includes('apa')
                            ? 'apa'
                            : hit.cslStyleId?.includes('vancouver')
                              ? 'vancouver'
                              : 'ama',
                          cslStyleLabel: hit.cslStyleTitle || 'Journal House CSL',
                          figurePresetId: (hit.figurePresetId || 'conductscience') as JournalStoreItem['figurePresetId'],
                          writerFamilyId: hit.writerFamily,
                          wordLimitOriginal: hit.manuscriptWordsLimit || 4000,
                          wordLimitBrief: 1200,
                          abstractWordLimit: hit.abstractWordsLimit || 300,
                          abstractStyle: hit.abstractWordsLimit ? `${hit.abstractWordsLimit} words max` : 'Per journal guidelines',
                          maxFiguresTables: 6,
                          baselineAcceptanceRate: 0.28,
                          medianDecisionDays: 28,
                          indexing: ['MEDLINE / NLM'],
                          submissionUrl: `https://conductscience.org/library/journal-index/${hit.nlmId}`,
                        },
                        citationStyle: hit.cslStyleId?.includes('apa') ? 'apa' : hit.cslStyleId?.includes('vancouver') ? 'vancouver' : 'ama',
                        writerFamilyId: hit.writerFamily,
                      });
                      setNotice(`Applied ${hit.title} citation style, figure preset (${hit.figurePresetId}), and Writer voice.`);
                    }}
                  >
                    Apply {hit.iconMonogram} Rules &amp; Writer
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
