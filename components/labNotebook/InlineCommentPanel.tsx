'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  MessageSquare,
  PenLine,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  SECTION_LABELS,
  type InlineWriterComment,
  type SectionKey,
} from './labNotebookData';
import { computeWordDiff } from './VersionHistoryModal';

export type InlineCommentMode = 'note' | 'suggestion' | 'ai';

export interface ActiveCommentDraft {
  section: SectionKey;
  quotedText: string;
  start: number;
  end: number;
  mode?: InlineCommentMode;
}

export interface InlineCommentComposerProps {
  draft: ActiveCommentDraft;
  journalTitle: string;
  authorLabel?: string;
  loading: boolean;
  onSubmit: (commentText: string) => void;
  onSubmitNote: (noteText: string) => void;
  onSubmitSuggestion: (proposedText: string, noteText: string) => void;
  onCancel: () => void;
}

const QUICK_PROMPTS = [
  'Tighten this passage to match target journal house style without changing numbers',
  'Soften any causal wording to fit an observational study design',
  'Check whether statistics and citations here are clear and complete',
];

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function InlineCommentComposer({
  draft,
  journalTitle,
  authorLabel,
  loading,
  onSubmit,
  onSubmitNote,
  onSubmitSuggestion,
  onCancel,
}: InlineCommentComposerProps) {
  const [mode, setMode] = useState<InlineCommentMode>(draft.mode || 'ai');
  const [text, setText] = useState('');
  const [suggestedText, setSuggestedText] = useState(draft.quotedText);

  useEffect(() => {
    setMode(draft.mode || 'ai');
    setText('');
    setSuggestedText(draft.quotedText);
  }, [draft.section, draft.quotedText, draft.mode]);

  const liveSuggestionDiff =
    mode === 'suggestion' && suggestedText !== draft.quotedText
      ? computeWordDiff(draft.quotedText, suggestedText)
      : null;

  return (
    <div
      role="region"
      aria-label={
        mode === 'note'
          ? `Add co-author note on ${SECTION_LABELS[draft.section]}`
          : mode === 'suggestion'
            ? `Suggest tracked edit on ${SECTION_LABELS[draft.section]}`
            : `Comment with AI Writer on ${SECTION_LABELS[draft.section]}`
      }
      className="mt-2.5 space-y-2.5 rounded-lg border border-slate-300 bg-slate-50/90 p-3.5 text-slate-900 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Comment mode"
          className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-xs font-medium"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'note'}
            onClick={() => setMode('note')}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded px-2.5 py-1 transition-colors duration-150 ${
              mode === 'note'
                ? 'bg-[#1E42A8] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Co-author note</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'suggestion'}
            onClick={() => setMode('suggestion')}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded px-2.5 py-1 transition-colors duration-150 ${
              mode === 'suggestion'
                ? 'bg-[#1E42A8] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Suggest edit</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ai'}
            onClick={() => setMode('ai')}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded px-2.5 py-1 transition-colors duration-150 ${
              mode === 'ai'
                ? 'bg-[#1E42A8] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{journalTitle} AI</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel inline comment"
          className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 transition-colors duration-150 hover:bg-slate-200/70 hover:text-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <blockquote className="rounded-md border border-slate-200 bg-white px-3 py-2 text-[13px] leading-relaxed text-slate-700">
        &ldquo;{draft.quotedText}&rdquo;
      </blockquote>

      {mode === 'note' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = text.trim();
            if (!trimmed) return;
            onSubmitNote(trimmed);
          }}
          className="space-y-2"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            autoFocus
            placeholder="Leave a note, question, or review comment for co-authors..."
            aria-label="Co-author note"
            className="w-full rounded-md border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E42A8] focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-xs text-slate-500">
              Posting as {authorLabel || 'Co-author'} (synced to shared workspace)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!text.trim()}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-[#1E42A8] px-4 py-1.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#163282] disabled:opacity-50"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Post note</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {mode === 'suggestion' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (suggestedText === draft.quotedText) return;
            onSubmitSuggestion(suggestedText, text.trim());
          }}
          className="space-y-2"
        >
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Proposed replacement text (clear field to propose deletion)
            </span>
            <textarea
              value={suggestedText}
              onChange={(e) => setSuggestedText(e.target.value)}
              rows={3}
              autoFocus
              aria-label="Proposed replacement text"
              className="w-full rounded-md border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-[#1E42A8] focus:outline-none"
            />
          </label>

          {liveSuggestionDiff && (
            <div className="rounded-md border border-slate-200 bg-white p-2.5">
              <div className="text-xs font-semibold text-slate-600">Tracked change preview</div>
              <div className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed">
                {liveSuggestionDiff.tokens.map((tok, idx) =>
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
              </div>
            </div>
          )}

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Optional rationale for co-authors (e.g., clarify denominator or phrasing)"
            aria-label="Suggestion rationale"
            className="min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-[#1E42A8] focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-xs text-slate-500">
              Co-authors can accept or reject this edit with one click
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={suggestedText === draft.quotedText}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-4 py-1.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-emerald-800 disabled:opacity-50"
              >
                <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Post suggestion</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {mode === 'ai' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = text.trim();
            if (!trimmed || loading) return;
            onSubmit(trimmed);
          }}
          className="space-y-2"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            autoFocus
            placeholder="Ask a question about this highlighted text or tell the AI Writer how to revise it..."
            aria-label="Comment or instruction for AI Writer"
            className="w-full rounded-md border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E42A8] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={loading}
                onClick={() => setText(qp)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 transition-colors duration-150 hover:border-[#1E42A8] hover:text-[#1E42A8]"
              >
                {qp}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !text.trim()}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-[#1E42A8] px-4 py-1.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#163282] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{loading ? 'Asking AI Writer...' : 'Ask AI Writer'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export interface InlineCommentThreadListProps {
  comments: InlineWriterComment[];
  replyLoadingId: string | null;
  onReply: (commentId: string, replyText: string) => void;
  onReplyHuman: (commentId: string, replyText: string) => void;
  onApplyProposal: (commentId: string, turnId: string, proposedText: string) => void;
  onRejectProposal: (commentId: string, turnId: string) => void;
  onResolve: (commentId: string) => void;
}

export function InlineCommentThreadList({
  comments,
  replyLoadingId,
  onReply,
  onReplyHuman,
  onApplyProposal,
  onRejectProposal,
  onResolve,
}: InlineCommentThreadListProps) {
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const openComments = comments.filter((c) => !c.resolved);
  if (openComments.length === 0) return null;

  return (
    <div className="mt-3 space-y-2.5" aria-label="Active co-author and AI comment threads">
      {openComments.map((thread) => {
        const isReplying = replyLoadingId === thread.id;
        const replyVal = replyDrafts[thread.id] || '';
        const threadKind = thread.kind || 'ai';
        const isHumanThread = threadKind === 'note' || threadKind === 'suggestion';

        return (
          <div
            key={thread.id}
            className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 text-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
                {threadKind === 'suggestion' ? (
                  <PenLine className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                ) : threadKind === 'note' ? (
                  <MessageSquare className="h-4 w-4 text-slate-700" aria-hidden="true" />
                ) : (
                  <MessageSquare className="h-4 w-4 text-[#1E42A8]" aria-hidden="true" />
                )}
                <span>
                  {threadKind === 'suggestion'
                    ? 'Tracked suggestion'
                    : threadKind === 'note'
                      ? 'Co-author note'
                      : `AI Writer Thread (${thread.journalTitle || 'Journal Writer'})`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onResolve(thread.id)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100"
              >
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Resolve</span>
              </button>
            </div>

            <blockquote className="mt-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[13px] text-slate-700">
              &ldquo;{thread.quotedText}&rdquo;
            </blockquote>

            <div className="mt-2.5 space-y-2">
              {thread.turns.map((turn) => {
                const hasProposal = typeof turn.proposedReplacement === 'string';
                const isDeletion = turn.proposedReplacement === '';
                const isPendingProposal = hasProposal && !turn.applied && !turn.rejected;
                const diff = isPendingProposal
                  ? computeWordDiff(thread.quotedText, turn.proposedReplacement as string)
                  : null;
                const speakerLabel =
                  turn.role === 'author'
                    ? turn.authorName || 'Co-author'
                    : `${thread.journalTitle || 'AI'} Writer`;
                const stamp = formatShortTime(turn.createdAt);

                return (
                  <div
                    key={turn.id}
                    className={`rounded-md p-2.5 text-[13px] ${
                      turn.role === 'author'
                        ? 'border border-slate-200 bg-white text-slate-900'
                        : 'border border-blue-200 bg-blue-50/50 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-slate-800">
                      <span>{speakerLabel}</span>
                      <span className="text-xs font-normal text-slate-500">
                        {turn.engineLabel || stamp}
                      </span>
                    </div>
                    {turn.text && (
                      <p className="mt-0.5 whitespace-pre-wrap leading-relaxed text-slate-800">
                        {turn.text}
                      </p>
                    )}

                    {hasProposal && (
                      <div className="mt-2 rounded border border-slate-200 bg-white p-2.5">
                        <div className="text-xs font-semibold text-slate-600">
                          {turn.applied
                            ? isDeletion
                              ? 'Deleted from manuscript:'
                              : 'Accepted and committed:'
                            : turn.rejected
                              ? 'Suggestion rejected:'
                              : isDeletion
                                ? 'Proposed deletion:'
                                : 'Proposed edit:'}
                        </div>
                        <div className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed">
                          {diff ? (
                            diff.tokens.map((tok, idx) =>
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
                            )
                          ) : isDeletion ? (
                            <del className="rounded-sm bg-red-100 px-0.5 text-red-900 line-through">
                              {thread.quotedText}
                            </del>
                          ) : (
                            turn.proposedReplacement
                          )}
                        </div>
                        {isPendingProposal && (
                          <div className="mt-2 flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onRejectProposal(thread.id, turn.id)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onApplyProposal(
                                  thread.id,
                                  turn.id,
                                  turn.proposedReplacement as string
                                )
                              }
                              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 ${
                                isDeletion
                                  ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                                  : threadKind === 'suggestion'
                                    ? 'bg-emerald-700 hover:bg-emerald-800'
                                    : 'bg-[#1E42A8] hover:bg-[#163282]'
                              }`}
                            >
                              {isDeletion ? (
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {isDeletion
                                  ? 'Delete highlighted text & commit'
                                  : threadKind === 'suggestion'
                                    ? 'Accept edit & commit'
                                    : 'Apply to highlighted text & commit'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = replyVal.trim();
                if (!trimmed || isReplying) return;
                if (isHumanThread) {
                  onReplyHuman(thread.id, trimmed);
                } else {
                  onReply(thread.id, trimmed);
                }
                setReplyDrafts((prev) => ({ ...prev, [thread.id]: '' }));
              }}
              className="mt-2.5 flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={replyVal}
                onChange={(e) =>
                  setReplyDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                }
                placeholder={
                  isHumanThread
                    ? 'Reply to co-authors on this passage...'
                    : 'Reply on this passage or ask AI Writer...'
                }
                aria-label="Follow-up reply on passage"
                className="min-h-[40px] min-w-[200px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-[#1E42A8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isReplying || !replyVal.trim()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-800 transition-colors duration-150 hover:bg-slate-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isReplying ? 'Sending...' : 'Reply'}</span>
              </button>
              {isHumanThread && (
                <button
                  type="button"
                  disabled={isReplying || !replyVal.trim()}
                  onClick={() => {
                    const trimmed = replyVal.trim();
                    if (!trimmed || isReplying) return;
                    onReply(thread.id, trimmed);
                    setReplyDrafts((prev) => ({ ...prev, [thread.id]: '' }));
                  }}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-[13px] font-semibold text-[#1E42A8] transition-colors duration-150 hover:bg-blue-100/80 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask AI</span>
                </button>
              )}
            </form>
          </div>
        );
      })}
    </div>
  );
}
