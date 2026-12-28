'use client';

import { useRef, useState } from 'react';
import styles from './labNotebook.module.css';
import type { CitationStyle, LibraryPaperResult, NotebookCitation, NotebookDocument } from './labNotebookData';
import {
  exportCitationsToBibtex,
  exportCitationsToRis,
  mergeUniqueCitations,
  parseBibtex,
  parseRis,
  triggerTextDownload,
  type ClaimAuditItem,
  type UncitedClaimSuggestion,
  type VerifiedCitationReport,
} from './citationTools';
import { extractAllFiguresFromText, type NotebookFigure } from './figureEngine';
import { FREE_PDF_SOURCE_LIMIT } from './pdfExtract';

interface SmartCitationPanelProps {
  doc: NotebookDocument;
  isPro: boolean;
  isResearcherPlus: boolean;
  onRequireUpgrade: (featureLabel: string, tier: 'pro' | 'researcher_plus') => void;
  onSetCitationStyle: (style: CitationStyle) => void;
  onUploadPdf: (file: File | null) => Promise<void>;
  onRemovePdf: (id: string) => void;
  onExtractFigureFromPdf: (figure: NotebookFigure) => void;
  onRemoveCitation: (id: string) => void;
  onImportCitations: (merged: NotebookCitation[], countAdded: number) => void;
  onUpgradePreprintDoi: (citationId: string, newDoi: string, newVenue?: string) => void;
  onAddSuggestedCitation: (paper: LibraryPaperResult) => void;
  onApplyClaimRewrite: (oldSentence: string, newSentence: string) => void;
  onStatus: (message: string) => void;
}

export function SmartCitationPanel({
  doc,
  isPro,
  isResearcherPlus,
  onRequireUpgrade,
  onSetCitationStyle,
  onUploadPdf,
  onRemovePdf,
  onExtractFigureFromPdf,
  onRemoveCitation,
  onImportCitations,
  onUpgradePreprintDoi,
  onAddSuggestedCitation,
  onApplyClaimRewrite,
  onStatus,
}: SmartCitationPanelProps) {
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const bibInputRef = useRef<HTMLInputElement | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [reports, setReports] = useState<Record<string, VerifiedCitationReport>>({});
  const [verifySummary, setVerifySummary] = useState<{
    total: number;
    verified: number;
    retracted: number;
    preprintUpgrades: number;
    unverified: number;
    notChecked?: number;
  } | null>(null);

  const [auditing, setAuditing] = useState(false);
  const [claimAudits, setClaimAudits] = useState<ClaimAuditItem[]>([]);
  const [uncitedClaims, setUncitedClaims] = useState<UncitedClaimSuggestion[]>([]);
  const [auditVia, setAuditVia] = useState<string>('');

  const handleVerifyCitations = async () => {
    if (!isPro) {
      onRequireUpgrade('Live Citation Registry & Retraction Watch Verification', 'pro');
      return;
    }
    if (doc.citations.length === 0) {
      onStatus('Add at least one reference before running citation verification.');
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch('/api/lab-notebook/citations/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          citations: doc.citations.map((c) => ({
            id: c.id,
            number: c.number,
            title: c.title,
            authors: c.authors,
            doi: c.doi,
            year: c.year,
            venue: c.venue,
          })),
        }),
      });
      if (res.status === 402) {
        onRequireUpgrade('Live Citation Registry & Retraction Watch Verification', 'pro');
        setVerifying(false);
        return;
      }
      const data = (await res.json()) as {
        reports?: VerifiedCitationReport[];
        summary?: {
          total: number;
          verified: number;
          retracted: number;
          preprintUpgrades: number;
          unverified: number;
          notChecked?: number;
        };
      };
      const list = data.reports || [];
      const map: Record<string, VerifiedCitationReport> = {};
      for (const r of list) map[r.id] = r;
      setReports(map);
      const computedSummary = data.summary ?? {
        total: list.length,
        verified: list.filter((r) => r.status === 'verified').length,
        retracted: list.filter((r) => r.retracted || r.status === 'retracted').length,
        preprintUpgrades: list.filter(
          (r) => r.status === 'preprint_upgradable' || r.status === 'preprint_upgraded'
        ).length,
        unverified: list.filter((r) => r.status === 'unverified').length,
        notChecked: list.filter((r) => r.status === 'not_checked').length,
      };
      setVerifySummary(computedSummary);
      const notChecked = computedSummary.notChecked ?? 0;
      onStatus(
        notChecked > 0
          ? `${notChecked} of ${computedSummary.total} citations were not checked because the citation service is down. Try again in a few minutes.`
          : `Verified ${computedSummary.verified}/${computedSummary.total} citations across Crossref & OpenAlex.`
      );
    } catch {
      onStatus('Unable to contact citation verification service right now.');
    } finally {
      setVerifying(false);
    }
  };

  const handleRunClaimAudit = async () => {
    if (!isResearcherPlus) {
      onRequireUpgrade('Deep AI Claim-to-Source Faithfulness Auditor & Uncited Claim Scanner', 'researcher_plus');
      return;
    }
    setAuditing(true);
    try {
      const manuscriptText = [
        doc.sections.abstract,
        doc.sections.introduction,
        doc.sections.methods,
        doc.sections.results,
        doc.sections.discussion,
      ]
        .filter(Boolean)
        .join('\n\n');

      const res = await fetch('/api/lab-notebook/citations/audit-claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sections: doc.sections,
          manuscriptText,
          citations: doc.citations.map((c) => ({
            id: c.id,
            number: c.number,
            title: c.title,
            authors: c.authors,
            year: c.year,
            venue: c.venue,
            doi: c.doi,
            abstractText: reports[c.id]?.abstractText,
          })),
          pdfSources: (doc.pdfSources || []).map((p) => ({ name: p.name, excerpt: p.excerpt })),
        }),
      });
      if (res.status === 402) {
        onRequireUpgrade('Deep AI Claim-to-Source Faithfulness Auditor & Uncited Claim Scanner', 'researcher_plus');
        setAuditing(false);
        return;
      }
      const data = (await res.json()) as {
        claimAudits?: ClaimAuditItem[];
        claims?: ClaimAuditItem[];
        verifiedCitations?: VerifiedCitationReport[];
        uncitedClaims?: UncitedClaimSuggestion[];
        via?: string;
      };
      if (Array.isArray(data.verifiedCitations) && data.verifiedCitations.length > 0) {
        setReports((prev) => {
          const next = { ...prev };
          for (const vc of data.verifiedCitations!) next[vc.id] = vc;
          return next;
        });
      }
      const auditItems = data.claimAudits || data.claims || [];
      const uncitedItems = data.uncitedClaims || [];
      setClaimAudits(auditItems);
      setUncitedClaims(uncitedItems);
      setAuditVia(data.via || 'Crossref + OpenAlex + AI');
      onStatus(
        `Audited ${auditItems.length} cited claim(s) and flagged ${uncitedItems.length} uncited empirical statement(s).`
      );
    } catch {
      onStatus('Unable to complete claim-faithfulness audit right now.');
    } finally {
      setAuditing(false);
    }
  };

  const handleImportBibOrRis = async (file: File | null) => {
    if (!file) return;
    const raw = await file.text();
    const isRis = file.name.toLowerCase().endsWith('.ris') || /^TY\s*-/m.test(raw);
    const parsed = isRis ? parseRis(raw) : parseBibtex(raw);
    if (parsed.length === 0) {
      onStatus(`No valid ${isRis ? 'RIS' : 'BibTeX'} entries found in ${file.name}.`);
      return;
    }
    const merged = mergeUniqueCitations(doc.citations, parsed);
    const added = merged.length - doc.citations.length;
    onImportCitations(merged, added);
  };

  return (
    <section className={styles.centerSheet}>
      <div className={styles.figureHeader}>
        <div>
          <h1 className={styles.sheetH1}>Smart Citation Manager &amp; Source PDFs</h1>
          <p className={styles.mutedLine}>
            Verify real DOIs against Crossref and OpenAlex, detect retractions and preprint upgrades, audit inline claims against source texts, and import BibTeX/RIS libraries.
          </p>
        </div>
        <label className={styles.fieldInline}>
          <span className={styles.fieldLabel}>Citation style</span>
          <select
            className={styles.formatSelect}
            value={doc.citationStyle || 'ama'}
            aria-label='Citation style'
            onChange={(e) => onSetCitationStyle(e.target.value as CitationStyle)}
          >
            <option value='ama'>AMA (JAMSA / JAMA)</option>
            <option value='vancouver'>Vancouver (BMJ / PLOS)</option>
            <option value='apa'>APA 7th</option>
          </select>
        </label>
      </div>

      {/* Smart Verification Action Strip */}
      <div className={styles.panelSection} style={{ marginTop: '1rem' }}>
        <div className={styles.figureActionBar}>
          <button
            type='button'
            className={styles.btnIndigo}
            disabled={verifying}
            onClick={() => void handleVerifyCitations()}
          >
            {verifying
              ? 'Verifying Crossref & OpenAlex...'
              : `Verify All Citations (${doc.citations.length})${!isPro ? ' · Pro' : ''}`}
          </button>
          <button
            type='button'
            className={styles.btnOutline}
            disabled={auditing}
            onClick={() => void handleRunClaimAudit()}
          >
            {auditing
              ? 'Auditing manuscript claims...'
              : `AI Claim-Faithfulness & Uncited Scanner${!isResearcherPlus ? ' · Plus' : ''}`}
          </button>
          <input
            ref={bibInputRef}
            type='file'
            accept='.bib,.ris,.txt'
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              void handleImportBibOrRis(f);
              e.target.value = '';
            }}
          />
          <button
            type='button'
            className={styles.btnOutline}
            onClick={() => bibInputRef.current?.click()}
          >
            Import .bib / .ris
          </button>
          <button
            type='button'
            className={styles.sectionAction}
            disabled={doc.citations.length === 0}
            onClick={() =>
              triggerTextDownload(
                `${doc.posterCode || 'manuscript'}-references.bib`,
                exportCitationsToBibtex(doc.citations)
              )
            }
          >
            Export .bib
          </button>
          <button
            type='button'
            className={styles.sectionAction}
            disabled={doc.citations.length === 0}
            onClick={() =>
              triggerTextDownload(
                `${doc.posterCode || 'manuscript'}-references.ris`,
                exportCitationsToRis(doc.citations)
              )
            }
          >
            Export .ris
          </button>
        </div>

        {verifySummary && (
          <div className={styles.statusStrip} style={{ marginTop: '0.75rem' }}>
            <span>
              <strong>Registry Verification:</strong> {verifySummary.verified} verified ·{' '}
              {verifySummary.preprintUpgrades} preprint upgrades available ·{' '}
              {verifySummary.unverified} unverified ·{' '}
              {(verifySummary.notChecked ?? 0) > 0 && <>{verifySummary.notChecked} not checked · </>}
              {verifySummary.retracted > 0 ? (
                <strong className={styles.verdictUnsupported}>
                  {verifySummary.retracted} RETRACTED ALERT
                </strong>
              ) : (verifySummary.notChecked ?? 0) > 0 ? (
                'retractions not fully checked'
              ) : (
                '0 retracted'
              )}
            </span>
          </div>
        )}
      </div>

      {/* Cited References List with Live Verification Status */}
      <div style={{ marginTop: '1.25rem' }}>
        <h2 className={styles.sectionTitle}>Cited References ({doc.citations.length})</h2>
        {doc.citations.length === 0 ? (
          <p className={styles.mutedLine} style={{ marginTop: '0.5rem' }}>
            No references yet. Open Find papers in the right panel to search ConductScience Library, paste a DOI, or import a Zotero/EndNote .bib or .ris file above.
          </p>
        ) : (
          <ol className={styles.docList}>
            {doc.citations.map((cite) => {
              const rep = reports[cite.id];
              return (
                <li key={cite.id} className={styles.docRow}>
                  <div>
                    <div>{cite.ama}</div>
                    {rep && (
                      <div className={styles.storeMetaLine} style={{ marginTop: '0.35rem' }}>
                        <span
                          className={
                            rep.retracted
                              ? styles.verdictUnsupported
                              : rep.status === 'verified'
                                ? styles.verdictSupported
                                : rep.status === 'preprint_upgradable' || rep.status === 'preprint_upgraded'
                                  ? styles.verdictPartial
                                  : styles.mutedLine
                          }
                        >
                          {rep.retracted
                            ? `RETRACTED (${rep.retractionNotice || rep.note || 'Flagged in registry'})`
                            : rep.status === 'verified'
                              ? rep.checkedSources?.includes('conductscience-verify')
                                ? 'Found in ConductScience Verify'
                                : 'Verified in Crossref/OpenAlex'
                              : rep.status === 'preprint_upgradable' || rep.status === 'preprint_upgraded'
                                ? 'Preprint published in peer-reviewed journal'
                                : rep.status === 'not_checked'
                                  ? 'Not checked: citation service is down'
                                  : 'Could not verify DOI/title'}
                        </span>
                        {typeof rep.citedByCount === 'number' && (
                          <span>Cited by {rep.citedByCount.toLocaleString()}</span>
                        )}
                        {rep.studyType && <span>{rep.studyType}</span>}
                        {rep.publishedUpgradeDoi && (
                          <button
                            type='button'
                            className={styles.sectionAction}
                            onClick={() =>
                              onUpgradePreprintDoi(
                                cite.id,
                                rep.publishedUpgradeDoi!,
                                rep.publishedUpgradeVenue || rep.resolvedVenue || undefined
                              )
                            }
                          >
                            Upgrade to published DOI ({rep.publishedUpgradeDoi})
                          </button>
                        )}
                      </div>
                    )}
                    {cite.url && (
                      <a href={cite.url} target='_blank' rel='noopener noreferrer' className={styles.linkBtn}>
                        {cite.url}
                      </a>
                    )}
                  </div>
                  <button
                    type='button'
                    className={styles.linkBtn}
                    onClick={() => onRemoveCitation(cite.id)}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Deep AI Claim-Faithfulness Audit Results */}
      {(claimAudits.length > 0 || uncitedClaims.length > 0) && (
        <div className={styles.panelSection} style={{ marginTop: '1.25rem' }}>
          <h2 className={styles.sectionTitle}>
            Claim-to-Source Faithfulness Audit ({claimAudits.length} claims checked · {auditVia})
          </h2>
          {claimAudits.length > 0 && (
            <div className={styles.docList} style={{ marginTop: '0.6rem' }}>
              {claimAudits.map((item, idx) => {
                const quoteText = item.quote || item.supportingQuote;
                const citeNum = item.citationNumber ?? item.citationIndex ?? idx + 1;
                return (
                <article key={item.id || item.claimId || idx} className={styles.auditCard}>
                  <div className={styles.storeCardTop}>
                    <strong>
                      Citation [{citeNum}] · {item.citationTitle.slice(0, 72)}
                    </strong>
                    <span
                      className={
                        item.verdict === 'supported'
                          ? styles.verdictSupported
                          : item.verdict === 'unsupported'
                            ? styles.verdictUnsupported
                            : styles.verdictPartial
                      }
                    >
                      {item.verdict.replace('_', ' ')}
                    </span>
                  </div>
                  <p className={styles.mutedLine}>&ldquo;{item.sentence}&rdquo;</p>
                  <p className={styles.mutedLine}>{item.explanation}</p>
                  {quoteText && (
                    <p className={styles.mutedLine}>
                      <strong>Source evidence:</strong> &ldquo;{quoteText}&rdquo;
                    </p>
                  )}
                  {item.suggestedRewrite && (
                    <div className={styles.storeActions}>
                      <button
                        type='button'
                        className={styles.sectionAction}
                        onClick={() => onApplyClaimRewrite(item.sentence, item.suggestedRewrite!)}
                      >
                        Apply faithful rewrite
                      </button>
                    </div>
                  )}
                </article>
                );
              })}
            </div>
          )}

          {uncitedClaims.length > 0 && (
            <div style={{ marginTop: '1rem' }}>
              <h3 className={styles.subTitle}>
                Uncited Empirical Claims Flagged ({uncitedClaims.length})
              </h3>
              <div className={styles.docList} style={{ marginTop: '0.5rem' }}>
                {uncitedClaims.map((uc, idx) => (
                  <article key={uc.id || idx} className={styles.auditCard}>
                    <p className={styles.mutedLine}>&ldquo;{uc.sentence}&rdquo;</p>
                    {uc.reason && <p className={styles.mutedLine}>{uc.reason}</p>}
                    {uc.suggestedPapers.map((sp, spIdx) => {
                      const venueName = sp.venue || sp.journal || 'Peer-reviewed journal';
                      return (
                      <div key={spIdx} className={styles.storeCardTop} style={{ marginTop: '0.35rem' }}>
                        <span className={styles.mutedLine}>
                          {sp.title} ({venueName}, {sp.year})
                        </span>
                        <button
                          type='button'
                          className={styles.sectionAction}
                          onClick={() =>
                            onAddSuggestedCitation({
                              id: `sug-${Date.now()}-${spIdx}`,
                              kind: 'Primary evidence',
                              title: sp.title,
                              summary: sp.ama || `${sp.authors} · ${venueName} (${sp.year})`,
                              authors: sp.authors,
                              venue: venueName,
                              year: sp.year,
                              doi: sp.doi,
                              url: sp.url || (sp.doi ? `https://doi.org/${sp.doi}` : ''),
                            })
                          }
                        >
                          + Cite
                        </button>
                      </div>
                      );
                    })}
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Uploaded Source PDFs */}
      <div className={styles.panelSection} style={{ marginTop: '1.25rem' }}>
        <div className={styles.dataTableHead}>
          <h2 className={styles.sectionTitle}>
            Uploaded Source PDFs ({(doc.pdfSources || []).length}
            {!isPro ? `/${FREE_PDF_SOURCE_LIMIT} free` : ''})
          </h2>
          <div>
            <input
              ref={pdfInputRef}
              type='file'
              accept='.pdf,.txt,.md,.csv'
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void onUploadPdf(f);
                e.target.value = '';
              }}
            />
            <button
              type='button'
              className={styles.btnOutline}
              onClick={() => pdfInputRef.current?.click()}
            >
              + Upload Source PDF / Paper
            </button>
          </div>
        </div>
        {(doc.pdfSources || []).length === 0 ? (
          <p className={styles.mutedLine} style={{ marginTop: '0.5rem' }}>
            Upload full-text trial PDFs so the AI Claim Auditor can verify inline results beyond abstracts and extract quantitative outcomes straight into Figure Studio.
          </p>
        ) : (
          <ul className={styles.docList}>
            {(doc.pdfSources || []).map((src) => (
              <li key={src.id} className={styles.docRow}>
                <div>
                  <strong>{src.name}</strong>
                  <p className={styles.mutedLine}>
                    {src.wordCount} words indexed · {src.excerpt.slice(0, 140)}...
                  </p>
                </div>
                <div className={styles.sectionActions}>
                  <button
                    type='button'
                    className={styles.sectionAction}
                    onClick={() => {
                      const figs = extractAllFiguresFromText({
                        title: src.name,
                        abstractText: src.excerpt,
                        resultsText: src.excerpt,
                        checklistName: doc.checklistName,
                        startNumber: doc.figures.length + 1,
                      });
                      onExtractFigureFromPdf(figs[0]);
                    }}
                  >
                    Extract Figure
                  </button>
                  <button
                    type='button'
                    className={styles.linkBtn}
                    onClick={() => onRemovePdf(src.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
