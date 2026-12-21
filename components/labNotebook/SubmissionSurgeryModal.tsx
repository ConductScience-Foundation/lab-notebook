'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ShieldCheck,
  Wand2,
  X,
} from 'lucide-react';
import type { SectionKey } from './labNotebookData';

export interface SurgeryComplianceCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  value: string;
  target: string;
  detail: string;
}

export interface SurgeryScorecard {
  score: number;
  bodyWords: number;
  abstractWords: number;
  referenceLines: number;
  placeholderRefCount: number;
  verifiedDoiCount: number;
  emDashCount: number;
  spellingDrift: boolean;
  hasDraftHeaders: boolean;
  hasDeclarations: boolean;
  hasKeywords: boolean;
  angramScore: number;
  statcheckIssueCount: number;
  checks: SurgeryComplianceCheck[];
}

export interface SurgeryHunk {
  section: SectionKey;
  label: string;
  originalText: string;
  proposedText: string;
  summary: string;
  changes: string[];
  originalWords: number;
  proposedWords: number;
  verification: {
    passed: boolean;
    numbersOriginal: number;
    numbersPreserved: number;
    angramScore?: number;
  };
  verifiedDoisAdded: string[];
  strippedUnverifiedDois: string[];
}

export interface SurgeryApiResponse {
  before: SurgeryScorecard;
  after: SurgeryScorecard;
  hunks: SurgeryHunk[];
  suggestedSubtitle?: string;
  suggestedKeywords?: string[];
  engineLabel: string;
  via: string;
  elapsedMs: number;
  warnings: string[];
}

export interface SubmissionSurgeryModalProps {
  open: boolean;
  loading: boolean;
  error: string;
  targetLabel: string;
  result: SurgeryApiResponse | null;
  canUndoLastSurgery: boolean;
  onClose: () => void;
  onRunSurgery: () => void;
  onAcceptHunks: (selected: SurgeryHunk[], suggestedSubtitle?: string) => void;
  onUndoLastSurgery: () => void;
}

export default function SubmissionSurgeryModal({
  open,
  loading,
  error,
  targetLabel,
  result,
  canUndoLastSurgery,
  onClose,
  onRunSurgery,
  onAcceptHunks,
  onUndoLastSurgery,
}: SubmissionSurgeryModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      if (typeof dlg.showModal === 'function') {
        if (!dlg.open) {
          try {
            dlg.showModal();
          } catch {
            dlg.setAttribute('open', '');
          }
        }
      } else {
        dlg.setAttribute('open', '');
      }
    } else if (dlg.open) {
      if (typeof dlg.close === 'function') {
        dlg.close();
      } else {
        dlg.removeAttribute('open');
      }
    }
  }, [open]);

  useEffect(() => {
    if (!result) return;
    const next: Record<string, boolean> = {};
    for (const h of result.hunks) {
      next[h.section] = h.verification.passed || h.section === 'references';
    }
    setSelectedMap(next);
    setExpandedSection(result.hunks[0]?.section ?? null);
  }, [result]);

  const selectedHunks = useMemo(() => {
    if (!result) return [];
    return result.hunks.filter((h) => selectedMap[h.section]);
  }, [result, selectedMap]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-label="One-Click Submission Surgery"
      className="m-auto w-[min(95vw,920px)] max-w-4xl rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45"
    >
      {open && (
        <div className="flex max-h-[88vh] flex-col">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                One-Click Submission Surgery
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Target: {targetLabel}. Audits word limits, draft headers, verified peer-reviewed DOIs, Declarations, and American English in one verified pass.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Submission Surgery"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {loading && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center">
                <p className="text-sm font-medium text-slate-900">
                  Running compliance audit, verifying peer-reviewed DOIs on Europe PMC &amp; Crossref, and drafting surgical patches...
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Every number and citation is checked deterministically before any edit appears.
                </p>
              </div>
            )}

            {error && !loading && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}

            {result && !loading && (
              <>
                {/* Before vs After Compliance Summary */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Before Surgery
                      </span>
                      <span className="tabular-nums text-lg font-bold text-slate-900">
                        {result.before.score}/100
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700 tabular-nums">
                      {result.before.bodyWords.toLocaleString()} body words · {result.before.verifiedDoiCount} DOIs · {result.before.placeholderRefCount} placeholder/weak links · Angram {result.before.angramScore}/100
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-300 bg-white p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[#1E42A8]">
                        After Selected Patches
                      </span>
                      <span className="tabular-nums text-lg font-bold text-[#1E42A8]">
                        {result.after.score}/100
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700 tabular-nums">
                      {result.after.bodyWords.toLocaleString()} body words · {result.after.verifiedDoiCount} DOIs · {result.after.placeholderRefCount} placeholder/weak links · Angram {result.after.angramScore}/100
                    </p>
                  </div>
                </div>

                {/* Hairline-Ruled Compliance Checklist Comparison */}
                <div className="divide-y divide-slate-200 border-y border-slate-200">
                  {result.after.checks.map((afterChk) => {
                    const beforeChk = result.before.checks.find((c) => c.id === afterChk.id);
                    return (
                      <div
                        key={afterChk.id}
                        className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                            {afterChk.status === 'pass' ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                            )}
                            <span>{afterChk.label}</span>
                          </div>
                          <p className="pl-6 text-xs text-slate-600">{afterChk.detail}</p>
                        </div>
                        <div className="pl-6 text-xs tabular-nums text-slate-700 sm:pl-0 sm:text-right">
                          {beforeChk && beforeChk.value !== afterChk.value ? (
                            <span>
                              <span className="text-slate-500 line-through">{beforeChk.value}</span>
                              {' -> '}
                              <span className="font-semibold text-slate-900">{afterChk.value}</span>
                            </span>
                          ) : (
                            <span className="font-medium text-slate-800">{afterChk.value}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {result.warnings.length > 0 && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                    {result.warnings.join(' ')}
                  </div>
                )}

                {result.suggestedSubtitle && (
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800">
                    <span className="font-semibold text-slate-900">Suggested subtitle: </span>
                    {result.suggestedSubtitle}
                  </div>
                )}

                {/* Section Patch Hunks */}
                {result.hunks.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-700">
                    No section edits needed. Your manuscript already satisfies the checked guidelines.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Reviewable Section Patches ({result.hunks.length})
                      </h3>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {result.engineLabel} · {(result.elapsedMs / 1000).toFixed(1)}s
                      </span>
                    </div>

                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                      {result.hunks.map((hunk) => {
                        const checked = Boolean(selectedMap[hunk.section]);
                        const expanded = expandedSection === hunk.section;
                        return (
                          <div key={hunk.section} className="p-3.5">
                            <div className="flex items-start gap-3">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setSelectedMap((prev) => ({
                                    ...prev,
                                    [hunk.section]: e.target.checked,
                                  }))
                                }
                                aria-label={`Include ${hunk.label} patch`}
                                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1E42A8]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-sm font-semibold text-slate-900">
                                    {hunk.label}
                                  </span>
                                  <span className="text-xs tabular-nums text-slate-600">
                                    {hunk.originalWords}w -&gt; {hunk.proposedWords}w
                                    {typeof hunk.verification.angramScore === 'number'
                                      ? ` · Angram ${hunk.verification.angramScore}/100`
                                      : ''}
                                    {hunk.verifiedDoisAdded.length > 0
                                      ? ` · ${hunk.verifiedDoisAdded.length} verified DOI(s)`
                                      : ''}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-slate-700">{hunk.summary}</p>
                                {hunk.changes.length > 0 && (
                                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                                    {hunk.changes.map((ch, idx) => (
                                      <li key={idx}>{ch}</li>
                                    ))}
                                  </ul>
                                )}
                                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    <span>
                                      Numbers preserved {hunk.verification.numbersPreserved}/{hunk.verification.numbersOriginal}
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedSection(expanded ? null : hunk.section)
                                    }
                                    className="inline-flex min-h-[32px] items-center gap-1 font-medium text-[#1E42A8] hover:underline"
                                  >
                                    {expanded ? (
                                      <>
                                        <ChevronUp className="h-3.5 w-3.5" />
                                        <span>Hide preview</span>
                                      </>
                                    ) : (
                                      <>
                                        <ChevronDown className="h-3.5 w-3.5" />
                                        <span>Inspect before / after</span>
                                      </>
                                    )}
                                  </button>
                                </div>

                                {expanded && (
                                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                    <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                                      <div className="mb-1 text-xs font-semibold text-slate-600">
                                        Original ({hunk.originalWords}w)
                                      </div>
                                      <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                                        {hunk.originalText || '(empty section)'}
                                      </pre>
                                    </div>
                                    <div className="rounded border border-slate-300 bg-white p-2.5">
                                      <div className="mb-1 text-xs font-semibold text-[#1E42A8]">
                                        Proposed ({hunk.proposedWords}w)
                                      </div>
                                      <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-900">
                                        {hunk.proposedText}
                                      </pre>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            <div className="flex items-center gap-2">
              {canUndoLastSurgery && (
                <button
                  type="button"
                  onClick={onUndoLastSurgery}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Undo Last Surgery Patch</span>
                </button>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={onRunSurgery}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-100 disabled:opacity-50"
              >
                <Wand2 className="h-4 w-4 text-[#1E42A8]" />
                <span>{result ? 'Re-Run Surgery' : 'Run Surgery Audit'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100"
              >
                Close
              </button>
              {result && result.hunks.length > 0 && (
                <button
                  type="button"
                  disabled={loading || selectedHunks.length === 0}
                  onClick={() => onAcceptHunks(selectedHunks, result.suggestedSubtitle)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#1E42A8] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#163282] disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  <span>Accept {selectedHunks.length} Verified Patch(es)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
