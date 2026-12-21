'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, GitBranch, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { SECTION_LABELS, type SectionKey } from './labNotebookData';
import { computeWordDiff } from './VersionHistoryModal';

export interface DiffVerificationBadgeState {
  passed: boolean;
  numbersOriginal: number;
  numbersPreserved: number;
  novelNumbers: string[];
  armSwapSuspected: boolean;
  citationsOriginal: number;
  citationsPreserved: number;
  equationsOriginal: number;
  equationsPreserved: number;
  bleedIssues?: Array<{ code: string; message: string }>;
  missingCiRequest?: string;
  repairAttempts?: number;
  repairedAutomatically?: boolean;
  mechanicallyCleaned?: boolean;
  identityCopyDetected?: boolean;
  statcheckIssues?: Array<{ code: string; message: string; severity?: string }>;
  ungroundedDrugDoses?: string[];
  angramScore?: number;
}

export interface PendingSectionDiffState {
  section: SectionKey;
  actionLabel: string;
  originalText: string;
  proposedText: string;
  engineLabel?: string;
  verification: DiffVerificationBadgeState;
}

export interface ReviewableDiffCardProps {
  pendingDiff: PendingSectionDiffState | null;
  canUndoSection: boolean;
  activeSectionLabel: string;
  onAcceptDiff: () => void;
  onDismissDiff: () => void;
  onUndoLastChange: () => void;
  onOpenStatistician?: () => void;
  onOpenVersionHistory?: () => void;
}

const EMPIRICAL_NUM_RE = /(?<![A-Za-z0-9_])(?:[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|[+-]?\.\d+)%?/g;

export function verifyClientDiffFallback(originalText: string, proposedText: string): DiffVerificationBadgeState {
  const strip = (s: string) => {
    const eqs: string[] = [...(s.match(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g) || [])];
    const cites: string[] = [...s.matchAll(/\[(\d+(?:\s*[-,]\s*\d+)*)\]/g)].map((m) =>
      m[1].replace(/\s+/g, '')
    );
    const clean = s
      .replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g, ' ')
      .replace(/\[\d+(?:\s*[-,]\s*\d+)*\]/g, ' ');
    const nums = (clean.match(EMPIRICAL_NUM_RE) || [])
      .map((n) => n.replace(/,/g, '').replace(/^\+/, ''))
      .filter((n) => !['1', '2', '3'].includes(n));
    return { eqs, cites, nums };
  };
  const orig = strip(originalText);
  const prop = strip(proposedText);
  const origSet = new Set(orig.nums);
  const propSet = new Set(prop.nums);
  const preserved = orig.nums.filter((n) => propSet.has(n)).length;
  const novel = [...new Set(prop.nums.filter((n) => !origSet.has(n) && n !== '95'))];
  const citesPreserved = orig.cites.filter((c) => prop.cites.includes(c)).length;
  const eqsPreserved = orig.eqs.filter((e) => prop.eqs.includes(e)).length;
  const passed =
    novel.length === 0 &&
    preserved === orig.nums.length &&
    citesPreserved === orig.cites.length &&
    eqsPreserved === orig.eqs.length;

  return {
    passed,
    numbersOriginal: orig.nums.length,
    numbersPreserved: preserved,
    novelNumbers: novel,
    armSwapSuspected: false,
    citationsOriginal: orig.cites.length,
    citationsPreserved: citesPreserved,
    equationsOriginal: orig.eqs.length,
    equationsPreserved: eqsPreserved,
  };
}

export default function ReviewableDiffCard({
  pendingDiff,
  canUndoSection,
  activeSectionLabel,
  onAcceptDiff,
  onDismissDiff,
  onUndoLastChange,
  onOpenStatistician,
  onOpenVersionHistory,
}: ReviewableDiffCardProps) {
  const [viewMode, setViewMode] = useState<'inline' | 'stacked'>('inline');
  const wordDiff = useMemo(
    () =>
      pendingDiff
        ? computeWordDiff(pendingDiff.originalText, pendingDiff.proposedText)
        : null,
    [pendingDiff]
  );

  if (!pendingDiff) {
    if (!canUndoSection) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <span>Previous {activeSectionLabel} version saved in commit history</span>
        <div className="flex items-center gap-3">
          {onOpenVersionHistory && (
            <button
              type="button"
              onClick={onOpenVersionHistory}
              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 hover:underline"
            >
              <GitBranch className="h-3.5 w-3.5 text-[#1E42A8]" />
              <span>Diffs</span>
            </button>
          )}
          <button
            type="button"
            onClick={onUndoLastChange}
            className="inline-flex items-center gap-1 font-semibold text-[#1E42A8] hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Undo AI change</span>
          </button>
        </div>
      </div>
    );
  }

  const v = pendingDiff.verification;
  const secLabel = SECTION_LABELS[pendingDiff.section];

  return (
    <div
      role="region"
      aria-label={`Review proposed changes for ${secLabel}`}
      className="space-y-2.5 rounded-lg border-2 border-[#1E42A8] bg-blue-50/40 p-3 text-xs text-slate-800"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-900">
            Review Proposed Diff: {secLabel} ({pendingDiff.actionLabel})
          </h4>
          {pendingDiff.engineLabel && (
            <div className="mt-0.5 text-[11px] font-medium text-slate-600">
              Engine: {pendingDiff.engineLabel}
            </div>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {v.passed ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                <ShieldCheck className="h-3 w-3" />
                <span>
                  {v.repairedAutomatically ? `Auto-repaired (${v.repairAttempts || 1}x)` : 'Verifier passed'}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-950">
                <AlertTriangle className="h-3 w-3" />
                <span>Inspect numeric / arm warnings</span>
              </span>
            )}
            <span className="tabular-nums text-[11px] text-slate-700">
              Numbers {v.numbersPreserved}/{v.numbersOriginal} · Citations {v.citationsPreserved}/{v.citationsOriginal} · Equations {v.equationsPreserved}/{v.equationsOriginal}
              {typeof v.angramScore === 'number' ? ` · Angram ${v.angramScore}/100` : ''}
            </span>
          </div>
        </div>
      </div>

      {v.ungroundedDrugDoses && v.ungroundedDrugDoses.length > 0 && (
        <div className="rounded border border-red-300 bg-red-50 p-2 text-[11px] font-medium text-red-900">
          IACUC Formulary Lock: ungrounded drug dose(s) <strong>{v.ungroundedDrugDoses.join(', ')}</strong> not present in original text or approved formulary.
        </div>
      )}

      {v.statcheckIssues && v.statcheckIssues.length > 0 && (
        <div className="rounded border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-950">
          Statcheck / GRIM alert: {v.statcheckIssues.map((s) => s.message).join(' ')}
        </div>
      )}

      {v.novelNumbers.length > 0 && (
        <div className="rounded border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-950">
          Unverified numeric tokens in draft: <strong>{v.novelNumbers.join(', ')}</strong>. Confirm against your Fact Ledger before accepting.
        </div>
      )}

      {v.armSwapSuspected && (
        <div className="rounded border border-red-300 bg-red-50 p-2 text-[11px] font-medium text-red-900">
          Verifier warning: an arm-specific estimate moved closer to the opposite treatment arm. Verify group assignment carefully.
        </div>
      )}

      {v.missingCiRequest && (
        <div className="flex items-center justify-between gap-2 rounded border border-blue-200 bg-white p-2 text-[11px] text-slate-800">
          <span>{v.missingCiRequest}</span>
          {onOpenStatistician && (
            <button
              type="button"
              onClick={onOpenStatistician}
              className="shrink-0 font-semibold text-[#1E42A8] hover:underline"
            >
              Open Statistician
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-slate-600">
        <span className="tabular-nums font-medium">
          {wordDiff ? (
            <>
              <span className="text-emerald-700">+{wordDiff.addedWords}w</span>{' '}
              <span className="text-red-700">-{wordDiff.removedWords}w</span>
            </>
          ) : null}
        </span>
        <div
          role="tablist"
          aria-label="Proposed diff view"
          className="inline-flex rounded border border-slate-300 bg-white p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'inline'}
            onClick={() => setViewMode('inline')}
            className={`rounded px-2 py-0.5 font-medium ${
              viewMode === 'inline' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            GitHub diff
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'stacked'}
            onClick={() => setViewMode('stacked')}
            className={`rounded px-2 py-0.5 font-medium ${
              viewMode === 'stacked' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Clean text
          </button>
        </div>
      </div>

      <div className="max-h-64 space-y-2 overflow-y-auto rounded border border-slate-200 bg-white p-2.5">
        {viewMode === 'inline' && wordDiff ? (
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-900">
            {wordDiff.tokens.map((tok, idx) =>
              tok.kind === 'add' ? (
                <ins
                  key={idx}
                  className="rounded-sm bg-emerald-100 px-0.5 text-emerald-950 no-underline"
                >
                  {tok.value}
                </ins>
              ) : tok.kind === 'del' ? (
                <del
                  key={idx}
                  className="rounded-sm bg-red-100 px-0.5 text-red-900 line-through"
                >
                  {tok.value}
                </del>
              ) : (
                <span key={idx}>{tok.value}</span>
              )
            )}
          </p>
        ) : (
          <div>
            <div className="text-[11px] font-semibold text-emerald-800">Proposed {secLabel}</div>
            <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-900">
              {pendingDiff.proposedText}
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onAcceptDiff}
          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-md bg-[#1E42A8] px-3 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#163282]"
        >
          <Check className="h-4 w-4" />
          <span>Accept &amp; commit into {secLabel}</span>
        </button>
        <button
          type="button"
          onClick={onDismissDiff}
          className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50"
        >
          <X className="h-4 w-4" />
          <span>Dismiss</span>
        </button>
      </div>
    </div>
  );
}
