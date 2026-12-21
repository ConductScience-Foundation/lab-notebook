'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, GitBranch, GitCommit, Plus, RotateCcw, ShieldCheck, ShieldAlert, X } from 'lucide-react';
import {
  SECTION_LABELS,
  SECTION_ORDER,
  type ManuscriptCommit,
  type SectionKey,
} from './labNotebookData';
import {
  createChainedSeal,
  exportSealChainJsonl,
  shortFingerprint,
  verifySealChain,
  type CryptoSealEnvelope,
  type SealChainVerificationResult,
} from '@/lib/labNotebook/cryptoSeal';

export interface DiffToken {
  kind: 'equal' | 'add' | 'del';
  value: string;
}

export function makeShortCommitSha(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(7, '0').slice(0, 7);
}

export function countSectionsWords(sections: Record<SectionKey, string>): number {
  let total = 0;
  for (const key of SECTION_ORDER) {
    const raw = (sections[key] || '').trim();
    if (raw) {
      total += raw.split(/\s+/).length;
    }
  }
  return total;
}

function tokenizeWordsAndWhitespace(text: string): string[] {
  if (!text) return [];
  return text.match(/\S+|\s+/g) || [];
}

/**
 * Deterministic LCS word diff tuned for scientific manuscript sections.
 * Falls back to paragraph/line chunking if a section exceeds 1,400 tokens so UI stays instant.
 */
export function computeWordDiff(beforeText: string, afterText: string): {
  tokens: DiffToken[];
  addedWords: number;
  removedWords: number;
} {
  if (beforeText === afterText) {
    return {
      tokens: beforeText ? [{ kind: 'equal', value: beforeText }] : [],
      addedWords: 0,
      removedWords: 0,
    };
  }

  const aRaw = tokenizeWordsAndWhitespace(beforeText);
  const bRaw = tokenizeWordsAndWhitespace(afterText);

  const useLineFallback = aRaw.length * bRaw.length > 1_800_000;
  const a = useLineFallback ? beforeText.split(/(\n+)/) : aRaw;
  const b = useLineFallback ? afterText.split(/(\n+)/) : bRaw;

  const n = a.length;
  const m = b.length;
  const dp = new Uint16Array((n + 1) * (m + 1));
  const width = m + 1;

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i * width + j] = dp[(i + 1) * width + (j + 1)] + 1;
      } else {
        const down = dp[(i + 1) * width + j];
        const right = dp[i * width + (j + 1)];
        dp[i * width + j] = down >= right ? down : right;
      }
    }
  }

  const rawTokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      rawTokens.push({ kind: 'equal', value: a[i] });
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * width + j] >= dp[i * width + (j + 1)]) {
      rawTokens.push({ kind: 'del', value: a[i] });
      i += 1;
    } else {
      rawTokens.push({ kind: 'add', value: b[j] });
      j += 1;
    }
  }
  while (i < n) {
    rawTokens.push({ kind: 'del', value: a[i] });
    i += 1;
  }
  while (j < m) {
    rawTokens.push({ kind: 'add', value: b[j] });
    j += 1;
  }

  const merged: DiffToken[] = [];
  let addedWords = 0;
  let removedWords = 0;

  for (const tok of rawTokens) {
    if (!tok.value) continue;
    const wc = tok.value.trim() ? tok.value.trim().split(/\s+/).length : 0;
    if (tok.kind === 'add') addedWords += wc;
    if (tok.kind === 'del') removedWords += wc;
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === tok.kind) {
      prev.value += tok.value;
    } else {
      merged.push({ ...tok });
    }
  }

  return { tokens: merged, addedWords, removedWords };
}

export interface VersionHistoryModalProps {
  open: boolean;
  currentTitle: string;
  currentSections: Record<SectionKey, string>;
  sectionOrder: SectionKey[];
  sectionLabels?: Partial<Record<SectionKey, string>>;
  commits: ManuscriptCommit[];
  documentId?: string;
  signerName?: string;
  onClose: () => void;
  onSaveCheckpoint: (message: string) => void;
  onSignSealRevision?: (params: {
    message: string;
    kind: 'sign' | 'witness';
    sealEnvelope: CryptoSealEnvelope;
  }) => void;
  onRestoreVersion: (commit: ManuscriptCommit) => void;
  onRestoreSection: (commit: ManuscriptCommit, section: SectionKey) => void;
}

export function buildAutomatedDiffNotes(
  beforeSections: Record<SectionKey, string>,
  afterSections: Record<SectionKey, string>,
  sectionOrder: SectionKey[] = SECTION_ORDER
): string[] {
  const notes: string[] = [];
  for (const sec of sectionOrder) {
    const before = (beforeSections[sec] || '').trim();
    const after = (afterSections[sec] || '').trim();
    if (before === after) continue;
    const diff = computeWordDiff(before, after);
    const beforeWords = before ? before.split(/\s+/).length : 0;
    const afterWords = after ? after.split(/\s+/).length : 0;
    const beforeParas = before ? before.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
    const afterParas = after ? after.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
    const paraDelta = afterParas - beforeParas;
    const paraNote =
      paraDelta > 0
        ? `, +${paraDelta} paragraph${paraDelta === 1 ? '' : 's'}`
        : paraDelta < 0
          ? `, ${paraDelta} paragraph${paraDelta === -1 ? '' : 's'}`
          : '';
    const actionHint =
      !before && after
        ? 'added section'
        : before && !after
          ? 'cleared section'
          : diff.addedWords === 0 && diff.removedWords > 0
            ? 'trimmed passage'
            : diff.removedWords === 0 && diff.addedWords > 0
              ? 'expanded text'
              : 'revised prose';
    notes.push(
      `${SECTION_LABELS[sec]}: ${actionHint} (+${diff.addedWords} / -${diff.removedWords} words; ${beforeWords}w -> ${afterWords}w${paraNote}).`
    );
  }
  return notes;
}

function sectionsAreIdentical(
  a: Record<SectionKey, string>,
  b: Record<SectionKey, string>
): boolean {
  return SECTION_ORDER.every((k) => (a[k] || '') === (b[k] || ''));
}

function formatCommitTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function VersionHistoryModal({
  open,
  currentTitle,
  currentSections,
  sectionOrder,
  sectionLabels,
  commits,
  documentId = 'lab-notebook-entry',
  signerName = 'Research Author',
  onClose,
  onSaveCheckpoint,
  onSignSealRevision,
  onRestoreVersion,
  onRestoreSection,
}: VersionHistoryModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [checkpointMsg, setCheckpointMsg] = useState('');
  const [sealKind, setSealKind] = useState<'sign' | 'witness'>('sign');
  const [sealingBusy, setSealingBusy] = useState(false);
  const [sealError, setSealError] = useState<string | null>(null);
  const [chainVerification, setChainVerification] = useState<SealChainVerificationResult | null>(null);
  const [diffMode, setDiffMode] = useState<'unified' | 'split'>('unified');
  const [onlyChanged, setOnlyChanged] = useState<boolean>(true);
  const [targetId, setTargetId] = useState<string>('WORKING_TREE');
  const [baseId, setBaseId] = useState<string>('');

  // Ordered newest first for GitHub commit timeline
  const orderedCommits = useMemo(
    () => [...commits].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [commits]
  );

  // Ordered chronologically (oldest first) for append-only cryptographic seal verification
  const sealedCommitsChronological = useMemo(
    () =>
      [...commits]
        .filter((c): c is ManuscriptCommit & { cryptoSeal: CryptoSealEnvelope } => Boolean(c.cryptoSeal))
        .sort((a, b) => a.cryptoSeal.seal.seq - b.cryptoSeal.seal.seq),
    [commits]
  );

  useEffect(() => {
    if (!open || sealedCommitsChronological.length === 0) {
      setChainVerification(null);
      return;
    }
    let cancelled = false;
    void verifySealChain(
      sealedCommitsChronological.map((c) => c.cryptoSeal),
      sealedCommitsChronological.map((c) => ({ title: c.title, sections: c.sections }))
    )
      .then((res) => {
        if (!cancelled) setChainVerification(res);
      })
      .catch(() => {
        if (!cancelled) setChainVerification(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, sealedCommitsChronological]);

  const handleSignAndSeal = async () => {
    if (!onSignSealRevision || sealingBusy) return;
    setSealingBusy(true);
    setSealError(null);
    try {
      const latestSeal =
        sealedCommitsChronological.length > 0
          ? sealedCommitsChronological[sealedCommitsChronological.length - 1].cryptoSeal
          : null;
      const reason =
        checkpointMsg.trim() ||
        (sealKind === 'witness' ? 'Witnessed manuscript revision' : 'Signed manuscript revision');
      const sealEnvelope = await createChainedSeal({
        previous: latestSeal,
        entryId: documentId,
        title: currentTitle,
        sections: currentSections,
        signer: { account: null, name: signerName.trim() || 'Research Author' },
        kind: sealKind,
        reason,
      });
      onSignSealRevision({
        message: reason,
        kind: sealKind,
        sealEnvelope,
      });
      setCheckpointMsg('');
    } catch (err) {
      setSealError(
        err instanceof Error ? err.message : 'Unable to sign and seal this revision in this browser.'
      );
    } finally {
      setSealingBusy(false);
    }
  };

  const latestCommit = orderedCommits[0] ?? null;
  const hasUncommittedChanges = useMemo(() => {
    if (!latestCommit) return true;
    return (
      latestCommit.title !== currentTitle ||
      !sectionsAreIdentical(latestCommit.sections, currentSections)
    );
  }, [currentSections, currentTitle, latestCommit]);

  useEffect(() => {
    if (!open) return;
    if (hasUncommittedChanges && latestCommit) {
      setTargetId('WORKING_TREE');
      setBaseId(latestCommit.id);
    } else if (orderedCommits.length >= 2) {
      setTargetId(orderedCommits[0].id);
      setBaseId(orderedCommits[1].id);
    } else if (orderedCommits.length === 1) {
      setTargetId('WORKING_TREE');
      setBaseId(orderedCommits[0].id);
    }
  }, [open, orderedCommits.length, hasUncommittedChanges, latestCommit]);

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

  const targetSnapshot = useMemo(() => {
    if (targetId === 'WORKING_TREE') {
      return {
        label: 'Working draft (current)',
        shortSha: 'working',
        title: currentTitle,
        sections: currentSections,
        commit: null as ManuscriptCommit | null,
      };
    }
    const found = orderedCommits.find((c) => c.id === targetId) ?? latestCommit;
    if (!found) {
      return {
        label: 'Working draft (current)',
        shortSha: 'working',
        title: currentTitle,
        sections: currentSections,
        commit: null as ManuscriptCommit | null,
      };
    }
    return {
      label: `${found.shortSha} · ${found.message}`,
      shortSha: found.shortSha,
      title: found.title,
      sections: found.sections,
      commit: found,
    };
  }, [currentSections, currentTitle, latestCommit, orderedCommits, targetId]);

  const baseSnapshot = useMemo(() => {
    const found = orderedCommits.find((c) => c.id === baseId) ?? orderedCommits[1] ?? latestCommit;
    if (!found) {
      return {
        label: 'Empty baseline',
        shortSha: '0000000',
        title: currentTitle,
        sections: {
          abstract: '',
          introduction: '',
          methods: '',
          results: '',
          discussion: '',
          references: '',
        } as Record<SectionKey, string>,
        commit: null as ManuscriptCommit | null,
      };
    }
    return {
      label: `${found.shortSha} · ${found.message}`,
      shortSha: found.shortSha,
      title: found.title,
      sections: found.sections,
      commit: found,
    };
  }, [baseId, currentTitle, latestCommit, orderedCommits]);

  const sectionDiffs = useMemo(() => {
    return sectionOrder.map((sec) => {
      const before = baseSnapshot.sections[sec] || '';
      const after = targetSnapshot.sections[sec] || '';
      const changed = before !== after;
      const diff = computeWordDiff(before, after);
      return {
        section: sec,
        label: sectionLabels?.[sec]?.trim() || SECTION_LABELS[sec],
        before,
        after,
        changed,
        ...diff,
      };
    });
  }, [baseSnapshot.sections, sectionLabels, sectionOrder, targetSnapshot.sections]);

  const totalAdded = sectionDiffs.reduce((s, d) => s + d.addedWords, 0);
  const totalRemoved = sectionDiffs.reduce((s, d) => s + d.removedWords, 0);
  const changedCount = sectionDiffs.filter((d) => d.changed).length;
  const visibleDiffs = onlyChanged ? sectionDiffs.filter((d) => d.changed) : sectionDiffs;
  const activeDiffNotes = useMemo(() => {
    if (targetSnapshot.commit?.diffNotes && targetSnapshot.commit.diffNotes.length > 0) {
      return targetSnapshot.commit.diffNotes;
    }
    return buildAutomatedDiffNotes(baseSnapshot.sections, targetSnapshot.sections, sectionOrder);
  }, [baseSnapshot.sections, sectionOrder, targetSnapshot.commit?.diffNotes, targetSnapshot.sections]);

  const handleSelectTimelineCommit = (commit: ManuscriptCommit, idx: number) => {
    setTargetId(commit.id);
    const parent = orderedCommits[idx + 1];
    if (parent) {
      setBaseId(parent.id);
    } else {
      setBaseId(commit.id);
    }
  };

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-label="Manuscript Version History and GitHub Diffs"
      className="m-auto w-[min(96vw,1160px)] max-w-6xl rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45"
    >
      <div className="flex max-h-[88vh] flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <GitBranch className="h-5 w-5 text-[#1E42A8]" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Manuscript Version History &amp; Diffs
              </h2>
              <p className="text-[13px] text-slate-600">
                Every AI Writer edit, inline comment apply, and manual checkpoint is saved like a GitHub commit so you can compare and restore anytime.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const lines = [
                  `# Authoring & Model Provenance Log: ${currentTitle}`,
                  '',
                  '| Version / Commit | Date | Model / Engine | Host / Runtime | Method | Verification |',
                  '| --- | --- | --- | --- | --- | --- |',
                  ...orderedCommits.map((c) => {
                    const ver = c.versionTag ? `${c.versionTag} (${c.shortSha})` : c.shortSha;
                    const model = c.modelId || c.engineLabel || (c.source === 'checkpoint' || c.source === 'baseline' ? 'Human author' : c.source);
                    const host = c.executionHost || (c.source === 'ai-writer' || c.source === 'inline-comment' ? 'ConductScience Cloud API' : 'Lab Notebook');
                    const method = c.methodSummary || c.message;
                    const verify = c.verificationSummary || `${c.wordCount}w (${c.deltaWords >= 0 ? `+${c.deltaWords}` : c.deltaWords})`;
                    const noteStr = c.diffNotes && c.diffNotes.length > 0 ? ` Notes: ${c.diffNotes.join(' ')}` : '';
                    return `| ${ver} | ${c.createdAt.slice(0, 19).replace('T', ' ')} | ${model.replace(/\|/g, '/')} | ${host.replace(/\|/g, '/')} | ${(method + noteStr).replace(/\|/g, '/')} | ${verify.replace(/\|/g, '/')} |`;
                  }),
                  '',
                ];
                const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'manuscript-provenance-log.md';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5 text-[#1E42A8]" />
              <span>Export Provenance Log (.md)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Version History"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Manual Commit Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const label = checkpointMsg.trim() || 'Manual manuscript checkpoint';
            onSaveCheckpoint(label);
            setCheckpointMsg('');
          }}
          className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={checkpointMsg}
            onChange={(e) => setCheckpointMsg(e.target.value)}
            placeholder="Describe this version checkpoint (e.g. Before JAMA Network Open restyle)..."
            aria-label="Checkpoint commit message"
            className="min-h-[44px] flex-1 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E42A8] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#1E42A8] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#163282]"
          >
            <Plus className="h-4 w-4" />
            <span>Commit current version</span>
          </button>
          {onSignSealRevision && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="vh-seal-kind" className="sr-only">
                Signature role
              </label>
              <select
                id="vh-seal-kind"
                value={sealKind}
                onChange={(e) => setSealKind(e.target.value === 'witness' ? 'witness' : 'sign')}
                aria-label="Cryptographic seal role"
                className="min-h-[44px] rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
              >
                <option value="sign">Author sign</option>
                <option value="witness">Witness seal</option>
              </select>
              <button
                type="button"
                disabled={sealingBusy}
                onClick={() => void handleSignAndSeal()}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-slate-800 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{sealingBusy ? 'Sealing...' : 'Sign & seal revision'}</span>
              </button>
            </div>
          )}
        </form>

        {/* Cryptographic Hash-Chained Seal Verification Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-2.5 text-[13px] text-slate-700">
          <div className="flex flex-wrap items-center gap-2">
            {sealedCommitsChronological.length === 0 ? (
              <>
                <ShieldCheck className="h-4 w-4 text-slate-400" />
                <span>
                  Cryptographic seal chain: 0 sealed revisions. Use Sign &amp; seal revision to record a tamper-evident SHA-256 and Ed25519 chain.
                </span>
              </>
            ) : chainVerification?.valid ? (
              <>
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <span className="font-semibold text-emerald-900">
                  Seal chain verified ({chainVerification.verifiedCount}/{chainVerification.totalCount})
                </span>
                <span className="tabular-nums text-xs text-slate-600">
                  Tip {shortFingerprint(sealedCommitsChronological[sealedCommitsChronological.length - 1].cryptoSeal.sealHash)} ·{' '}
                  {chainVerification.signatureMode === 'ed25519'
                    ? 'Ed25519 + SHA-256'
                    : chainVerification.signatureMode === 'mixed'
                      ? 'Ed25519 / SHA-256 chain'
                      : 'SHA-256 hash chain'}
                </span>
              </>
            ) : chainVerification ? (
              <>
                <ShieldAlert className="h-4 w-4 text-red-700" />
                <span className="font-semibold text-red-800">
                  Seal verification failed ({chainVerification.issues.length} issue{chainVerification.issues.length === 1 ? '' : 's'})
                </span>
                <span className="text-xs text-red-700">
                  {chainVerification.issues[0]?.detail}
                </span>
              </>
            ) : (
              <span className="text-xs text-slate-500">Verifying cryptographic seal chain...</span>
            )}
            {sealError && <span className="text-xs font-medium text-red-700">{sealError}</span>}
          </div>
          {sealedCommitsChronological.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const jsonl = exportSealChainJsonl(
                  sealedCommitsChronological.map((c) => c.cryptoSeal)
                );
                const blob = new Blob([jsonl], { type: 'application/x-ndjson;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${documentId}-seal-chain.jsonl`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5 text-[#1E42A8]" />
              <span>Export seal chain (.jsonl)</span>
            </button>
          )}
        </div>

        {/* Body Split: Commit Timeline + Diff Stage */}
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200 overflow-hidden lg:grid-cols-[310px_1fr] lg:divide-x lg:divide-y-0">
          {/* Left Commit Timeline */}
          <aside className="flex max-h-60 flex-col overflow-y-auto bg-slate-50/60 p-3 lg:max-h-none">
            <h3 className="px-1.5 pb-2 text-[13px] font-semibold text-slate-800">
              Commits ({orderedCommits.length})
            </h3>
            <div className="space-y-1.5">
              {/* Live Working Tree Entry */}
              <button
                type="button"
                onClick={() => {
                  setTargetId('WORKING_TREE');
                  if (latestCommit) setBaseId(latestCommit.id);
                }}
                className={`flex min-h-[54px] w-full flex-col rounded-md border px-3 py-2 text-left transition-colors duration-150 ${
                  targetId === 'WORKING_TREE'
                    ? 'border-[#1E42A8] bg-blue-50/80'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-slate-900">
                    Working draft (live)
                  </span>
                  <span className="tabular-nums text-xs font-medium text-[#1E42A8]">
                    {hasUncommittedChanges ? 'Uncommitted edits' : 'Clean'}
                  </span>
                </div>
                <span className="mt-0.5 tabular-nums text-xs text-slate-600">
                  {countSectionsWords(currentSections).toLocaleString()} words across manuscript
                </span>
              </button>

              {orderedCommits.map((commit, idx) => {
                const isSelected = targetId === commit.id;
                const deltaSign = commit.deltaWords > 0 ? `+${commit.deltaWords}` : `${commit.deltaWords}`;
                return (
                  <div
                    key={commit.id}
                    className={`rounded-md border p-2.5 transition-colors duration-150 ${
                      isSelected
                        ? 'border-[#1E42A8] bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectTimelineCommit(commit, idx)}
                      className="w-full text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-slate-700">
                          <GitCommit className="h-3.5 w-3.5 text-[#1E42A8]" />
                          <span>{commit.versionTag ? `${commit.versionTag} · ${commit.shortSha}` : commit.shortSha}</span>
                        </span>
                        <span className="tabular-nums text-xs text-slate-500">
                          {formatCommitTime(commit.createdAt)}
                        </span>
                      </div>
                      <div className="mt-1 text-[13px] font-semibold leading-snug text-slate-900">
                        {commit.message}
                      </div>
                      {(commit.engineLabel || commit.modelId) && (
                        <div className="mt-1 truncate text-xs font-medium text-[#1E42A8]">
                          {commit.engineLabel || commit.modelId}
                        </div>
                      )}
                      {commit.cryptoSeal && (
                        <div className="mt-1 flex items-center gap-1 text-xs font-medium tabular-nums text-emerald-800">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Sealed #{commit.cryptoSeal.seal.seq} ({commit.cryptoSeal.seal.kind}) ·{' '}
                            {shortFingerprint(commit.cryptoSeal.sealHash)}
                          </span>
                        </div>
                      )}
                      <div className="mt-1 flex items-center justify-between text-xs text-slate-600">
                        <span>{commit.journalTitle || commit.source}</span>
                        <span className="tabular-nums">
                          {commit.wordCount}w ({deltaSign})
                        </span>
                      </div>
                    </button>
                    <div className="mt-2 flex items-center justify-end border-t border-slate-100 pt-1.5">
                      <button
                        type="button"
                        onClick={() => onRestoreVersion(commit)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-[#1E42A8] transition-colors duration-150 hover:bg-blue-100/70"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restore this version</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right Diff Inspector */}
          <div className="flex min-h-0 flex-col overflow-hidden">
            {/* Compare Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-5 py-3">
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <label htmlFor="vh-base-select" className="font-medium text-slate-700">
                  Base:
                </label>
                <select
                  id="vh-base-select"
                  value={baseId}
                  onChange={(e) => setBaseId(e.target.value)}
                  className="min-h-[38px] max-w-[230px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[13px] text-slate-900"
                >
                  {orderedCommits.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortSha} · {c.message}
                    </option>
                  ))}
                </select>

                <span className="text-slate-400">-&gt;</span>

                <label htmlFor="vh-target-select" className="font-medium text-slate-700">
                  Compare:
                </label>
                <select
                  id="vh-target-select"
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="min-h-[38px] max-w-[240px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[13px] text-slate-900"
                >
                  <option value="WORKING_TREE">Working draft (live)</option>
                  {orderedCommits.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortSha} · {c.message}
                    </option>
                  ))}
                </select>
              </div>

              {/* Segmented View Toggles */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Diff layout mode"
                  className="inline-flex rounded-md border border-slate-300 bg-slate-100 p-0.5 text-[13px]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={diffMode === 'unified'}
                    onClick={() => setDiffMode('unified')}
                    className={`min-h-[34px] rounded px-2.5 py-1 font-medium transition-colors duration-150 ${
                      diffMode === 'unified'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Unified
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={diffMode === 'split'}
                    onClick={() => setDiffMode('split')}
                    className={`min-h-[34px] rounded px-2.5 py-1 font-medium transition-colors duration-150 ${
                      diffMode === 'split'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Split (side-by-side)
                  </button>
                </div>

                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 text-[13px] text-slate-700">
                  <input
                    type="checkbox"
                    checked={onlyChanged}
                    onChange={(e) => setOnlyChanged(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1E42A8]"
                  />
                  <span>Changed sections only ({changedCount})</span>
                </label>
              </div>
            </div>

            {/* Selected Commit Authoring & Model Provenance Strip */}
            {targetSnapshot.commit &&
              (targetSnapshot.commit.modelId ||
                targetSnapshot.commit.engineLabel ||
                targetSnapshot.commit.executionHost ||
                targetSnapshot.commit.methodSummary ||
                targetSnapshot.commit.cryptoSeal) && (
                <div className="border-b border-blue-200/80 bg-blue-50/50 px-5 py-2.5 text-[13px] text-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-900">
                    <span>
                      Version Provenance{targetSnapshot.commit.versionTag ? ` (${targetSnapshot.commit.versionTag})` : ''}
                    </span>
                    {targetSnapshot.commit.executionHost && (
                      <span className="text-xs font-medium text-slate-600">
                        Host: {targetSnapshot.commit.executionHost}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 grid grid-cols-1 gap-1 text-xs leading-relaxed text-slate-700 sm:grid-cols-2">
                    <div>
                      <strong className="text-slate-900">Model:</strong>{' '}
                      {targetSnapshot.commit.modelId || targetSnapshot.commit.engineLabel || 'Human author'}
                    </div>
                    {targetSnapshot.commit.verificationSummary && (
                      <div>
                        <strong className="text-slate-900">Verification:</strong>{' '}
                        {targetSnapshot.commit.verificationSummary}
                      </div>
                    )}
                  </div>
                  {targetSnapshot.commit.cryptoSeal && (
                    <div className="mt-1.5 border-t border-blue-200/70 pt-1.5 text-xs leading-relaxed text-slate-700">
                      <div className="font-semibold text-emerald-900">
                        Cryptographic Seal #{targetSnapshot.commit.cryptoSeal.seal.seq} ({targetSnapshot.commit.cryptoSeal.seal.kind}) ·{' '}
                        {targetSnapshot.commit.cryptoSeal.signatureAlg}
                      </div>
                      <div className="mt-0.5 break-all tabular-nums">
                        <strong className="text-slate-900">Seal SHA-256:</strong>{' '}
                        {targetSnapshot.commit.cryptoSeal.sealHash}
                      </div>
                      <div className="mt-0.5 break-all tabular-nums">
                        <strong className="text-slate-900">Prev link:</strong>{' '}
                        {targetSnapshot.commit.cryptoSeal.seal.prev || 'Genesis seal (seq 1)'}
                      </div>
                      <div className="mt-0.5">
                        <strong className="text-slate-900">Statement:</strong>{' '}
                        {targetSnapshot.commit.cryptoSeal.seal.meaning} ({targetSnapshot.commit.cryptoSeal.seal.signer.name})
                      </div>
                    </div>
                  )}
                  {targetSnapshot.commit.methodSummary && (
                    <div className="mt-1 text-xs leading-relaxed text-slate-700">
                      <strong className="text-slate-900">Method:</strong>{' '}
                      {targetSnapshot.commit.methodSummary}
                    </div>
                  )}
                  {activeDiffNotes.length > 0 && (
                    <div className="mt-1.5 border-t border-blue-200/70 pt-1.5 text-xs text-slate-700">
                      <strong className="text-slate-900">Automated diff notes:</strong>
                      <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                        {activeDiffNotes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

            {/* Diff Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2 text-[13px] text-slate-700">
              <span className="tabular-nums">
                <strong>{changedCount}</strong> section{changedCount === 1 ? '' : 's'} changed:{' '}
                <span className="font-semibold text-emerald-700">+{totalAdded} words</span>{' '}
                <span className="font-semibold text-red-700">-{totalRemoved} words</span>
              </span>
              {baseSnapshot.commit && (
                <button
                  type="button"
                  onClick={() => baseSnapshot.commit && onRestoreVersion(baseSnapshot.commit)}
                  className="inline-flex items-center gap-1 font-semibold text-[#1E42A8] hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Revert entire paper to {baseSnapshot.shortSha}</span>
                </button>
              )}
            </div>

            {/* Per-Section Diff Cards */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {visibleDiffs.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                  <Check className="mx-auto mb-2 h-6 w-6 text-emerald-600" />
                  <p className="font-medium text-slate-800">
                    No section differences between {baseSnapshot.shortSha} and {targetSnapshot.shortSha}.
                  </p>
                  <p className="mt-1 text-[13px] text-slate-600">
                    Select an earlier base commit on the left or uncheck &quot;Changed sections only&quot; to inspect every section.
                  </p>
                </div>
              ) : (
                visibleDiffs.map((sec) => (
                  <section
                    key={sec.section}
                    className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <h4 className="text-sm font-semibold text-slate-900">{sec.label}</h4>
                        <span className="tabular-nums text-[13px] font-medium text-emerald-700">
                          +{sec.addedWords}
                        </span>
                        <span className="tabular-nums text-[13px] font-medium text-red-700">
                          -{sec.removedWords}
                        </span>
                      </div>
                      {baseSnapshot.commit && sec.changed && (
                        <button
                          type="button"
                          onClick={() =>
                            baseSnapshot.commit && onRestoreSection(baseSnapshot.commit, sec.section)
                          }
                          className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-[#1E42A8]" />
                          <span>Restore {sec.label} from {baseSnapshot.shortSha}</span>
                        </button>
                      )}
                    </div>

                    {diffMode === 'unified' ? (
                      <div className="whitespace-pre-wrap p-4 text-sm leading-relaxed text-slate-900">
                        {sec.tokens.map((tok, tIdx) => {
                          if (tok.kind === 'add') {
                            return (
                              <ins
                                key={tIdx}
                                className="rounded-sm bg-emerald-100/90 px-0.5 text-emerald-950 no-underline"
                              >
                                {tok.value}
                              </ins>
                            );
                          }
                          if (tok.kind === 'del') {
                            return (
                              <del
                                key={tIdx}
                                className="rounded-sm bg-red-100/90 px-0.5 text-red-900 line-through"
                              >
                                {tok.value}
                              </del>
                            );
                          }
                          return <span key={tIdx}>{tok.value}</span>;
                        })}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                        <div className="p-4">
                          <div className="mb-1.5 text-xs font-semibold text-slate-500">
                            Base ({baseSnapshot.shortSha})
                          </div>
                          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                            {sec.tokens
                              .filter((t) => t.kind !== 'add')
                              .map((tok, tIdx) =>
                                tok.kind === 'del' ? (
                                  <del
                                    key={tIdx}
                                    className="rounded-sm bg-red-100/90 px-0.5 text-red-900 line-through"
                                  >
                                    {tok.value}
                                  </del>
                                ) : (
                                  <span key={tIdx}>{tok.value}</span>
                                )
                              )}
                          </div>
                        </div>
                        <div className="p-4">
                          <div className="mb-1.5 text-xs font-semibold text-emerald-800">
                            Compare ({targetSnapshot.shortSha})
                          </div>
                          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-900">
                            {sec.tokens
                              .filter((t) => t.kind !== 'del')
                              .map((tok, tIdx) =>
                                tok.kind === 'add' ? (
                                  <ins
                                    key={tIdx}
                                    className="rounded-sm bg-emerald-100/90 px-0.5 text-emerald-950 no-underline"
                                  >
                                    {tok.value}
                                  </ins>
                                ) : (
                                  <span key={tIdx}>{tok.value}</span>
                                )
                              )}
                          </div>
                        </div>
                      </div>
                    )}
                  </section>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
