'use client';

import React, { useEffect, useState } from 'react';
import type { SectionKey } from './labNotebookData';

export interface StoryAngleOption {
  id: string;
  label: string;
  angleTag: string;
  suggestedTitle: string;
  recommendedJournal: string;
  recommendedJournalFamily: string;
  recommendedStructure: string;
  coreThesis: string;
  leadFinding: string;
  whatChanges: string;
  audienceHook: string;
}

export interface StoryRewriteProgress {
  active: boolean;
  angleLabel: string;
  currentSection: SectionKey | null;
  completedCount: number;
  totalCount: number;
  statusMessage: string;
}

interface StoryAnglesModalProps {
  open: boolean;
  manuscriptTitle: string;
  currentJournalTitle: string;
  loadingAngles: boolean;
  anglesSummary: string;
  angles: StoryAngleOption[];
  engineLabel?: string;
  rewriteProgress: StoryRewriteProgress;
  onClose: () => void;
  onGenerateAngles: (customFocus: string) => void;
  onRewriteFullPaper: (angle: StoryAngleOption, customInstruction: string) => void;
}

export default function StoryAnglesModal({
  open,
  manuscriptTitle,
  currentJournalTitle,
  loadingAngles,
  anglesSummary,
  angles,
  engineLabel,
  rewriteProgress,
  onClose,
  onGenerateAngles,
  onRewriteFullPaper,
}: StoryAnglesModalProps) {
  const [customFocus, setCustomFocus] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (angles.length > 0 && !angles.some((a) => a.id === selectedId)) {
      setSelectedId(angles[0].id);
    }
  }, [open, angles, selectedId]);

  if (!open) return null;

  const selectedAngle = angles.find((a) => a.id === selectedId) || angles[0] || null;
  const pct =
    rewriteProgress.totalCount > 0
      ? Math.round((rewriteProgress.completedCount / rewriteProgress.totalCount) * 100)
      : 0;

  return (
    <div
      role='dialog'
      aria-modal='true'
      aria-label='ConductStory narrative angle studio'
      className='fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5'
      onClick={(e) => {
        if (e.target === e.currentTarget && !rewriteProgress.active) onClose();
      }}
    >
      <div className='flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl'>
        <div className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5'>
          <div className='min-w-0 flex-1'>
            <h2 className='text-base font-semibold text-slate-900'>ConductStory</h2>
            <p className='mt-0.5 text-[13px] text-slate-600'>
              What&apos;s the story? Explore alternative publication angles from your locked results,
              then rewrite the full manuscript into a reversible Version History branch.
            </p>
          </div>
          <button
            type='button'
            onClick={onClose}
            disabled={rewriteProgress.active}
            className='min-h-[44px] rounded-md border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50'
          >
            Close
          </button>
        </div>

        <div className='border-b border-slate-200 bg-slate-50 px-5 py-3.5'>
          <div className='flex flex-col gap-2.5 sm:flex-row sm:items-center'>
            <label htmlFor='ln-story-focus-input' className='sr-only'>
              Optional custom narrative angle or editorial focus
            </label>
            <input
              id='ln-story-focus-input'
              type='text'
              value={customFocus}
              onChange={(e) => setCustomFocus(e.target.value)}
              disabled={loadingAngles || rewriteProgress.active}
              placeholder='Optional focus or custom angle (e.g., clinical AI safety, S50/S80 saturation, or brief report)...'
              className='min-h-[44px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] text-slate-900 placeholder:text-slate-500 focus:border-[#1E42A8] focus:outline-none'
            />
            <button
              type='button'
              onClick={() => onGenerateAngles(customFocus.trim())}
              disabled={loadingAngles || rewriteProgress.active}
              className='min-h-[44px] shrink-0 rounded-md bg-[#1E42A8] px-4 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#173486] disabled:opacity-60'
            >
              {loadingAngles
                ? 'Analyzing manuscript...'
                : angles.length > 0
                  ? 'Refresh Story Angles'
                  : 'Suggest Story Angles'}
            </button>
          </div>
          <div className='mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-600'>
            <span className='truncate'>
              Current draft: <strong className='text-slate-800'>{manuscriptTitle || 'Untitled Manuscript'}</strong> ({currentJournalTitle})
            </span>
            {engineLabel && <span className='font-medium text-[#1E42A8]'>Engine: {engineLabel}</span>}
          </div>
        </div>

        {rewriteProgress.active && (
          <div className='border-b border-blue-200 bg-blue-50 px-5 py-3.5' role='status'>
            <div className='flex flex-wrap items-center justify-between gap-2 text-[13px]'>
              <strong className='text-slate-900'>
                Rewriting manuscript around: {rewriteProgress.angleLabel}
              </strong>
              <span className='font-medium text-[#1E42A8]'>
                {rewriteProgress.completedCount}/{rewriteProgress.totalCount} sections ({pct}%)
              </span>
            </div>
            <p className='mt-1 text-[13px] text-slate-700'>{rewriteProgress.statusMessage}</p>
            <div className='mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-100'>
              <div
                className='h-full rounded-full bg-[#1E42A8] transition-[width] duration-200'
                style={{ width: `${Math.max(8, pct)}%` }}
              />
            </div>
          </div>
        )}

        <div className='flex-1 overflow-y-auto px-5 py-4'>
          {anglesSummary && !loadingAngles && (
            <p className='mb-3.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13px] leading-relaxed text-slate-800'>
              {anglesSummary}
            </p>
          )}

          {loadingAngles && angles.length === 0 ? (
            <div className='rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-[14px] text-slate-600'>
              Reading your locked findings, tables, and draft sections to propose distinct publication stories...
            </div>
          ) : angles.length === 0 ? (
            <div className='rounded-lg border border-slate-200 bg-slate-50 p-6 text-center'>
              <p className='text-[14px] font-medium text-slate-900'>
                Discover how the same verified data can tell 4 different flagship stories.
              </p>
              <p className='mt-1 text-[13px] text-slate-600'>
                Click Suggest Story Angles above. Every rewrite locks your numerical estimates and [n]
                citations verbatim and saves a new Version History commit with automated diff notes.
              </p>
            </div>
          ) : (
            <div className='grid grid-cols-1 gap-3.5 md:grid-cols-2'>
              {angles.map((angle) => {
                const isSelected = selectedAngle?.id === angle.id;
                return (
                  <div
                    key={angle.id}
                    className={`flex flex-col justify-between rounded-lg border p-4 transition-colors duration-150 ${
                      isSelected
                        ? 'border-[#1E42A8] bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className='flex flex-wrap items-center justify-between gap-2 text-[13px]'>
                        <span className='font-semibold text-[#1E42A8]'>{angle.label}</span>
                        <span className='font-medium text-slate-600'>{angle.recommendedJournal}</span>
                      </div>
                      <h3 className='mt-1.5 text-[15px] font-semibold leading-snug text-slate-900'>
                        {angle.suggestedTitle}
                      </h3>
                      <p className='mt-2 text-[13px] leading-relaxed text-slate-800'>
                        {angle.coreThesis}
                      </p>
                      <dl className='mt-3 space-y-1.5 border-t border-slate-200 pt-2.5 text-[13px] text-slate-700'>
                        <div>
                          <dt className='inline font-semibold text-slate-900'>Moves to lead: </dt>
                          <dd className='inline'>{angle.leadFinding}</dd>
                        </div>
                        <div>
                          <dt className='inline font-semibold text-slate-900'>What changes: </dt>
                          <dd className='inline'>{angle.whatChanges}</dd>
                        </div>
                        <div>
                          <dt className='inline font-semibold text-slate-900'>Structure: </dt>
                          <dd className='inline'>{angle.recommendedStructure}</dd>
                        </div>
                        <div>
                          <dt className='inline font-semibold text-slate-900'>Why editors care: </dt>
                          <dd className='inline'>{angle.audienceHook}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className='mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3'>
                      <button
                        type='button'
                        disabled={rewriteProgress.active}
                        onClick={() => {
                          setSelectedId(angle.id);
                          onRewriteFullPaper(angle, customFocus.trim());
                        }}
                        className='min-h-[44px] flex-1 rounded-md bg-[#1E42A8] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[#173486] disabled:opacity-50'
                      >
                        Rewrite Full Paper Around This Story
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-[13px] text-slate-600'>
          <span>
            Numeric &amp; [n] citation lock stays active on every rewritten section. Full paper snapshot saved to Version History automatically.
          </span>
          {customFocus.trim().length > 0 && (
            <button
              type='button'
              disabled={rewriteProgress.active}
              onClick={() =>
                onRewriteFullPaper(
                  {
                    id: 'custom-story-angle',
                    label: 'Custom Story Perspective',
                    angleTag: 'Custom Author Framing',
                    suggestedTitle: manuscriptTitle,
                    recommendedJournal: currentJournalTitle,
                    recommendedJournalFamily: 'default',
                    recommendedStructure: 'Preserve current manuscript section order',
                    coreThesis: customFocus.trim(),
                    leadFinding: 'Foreground the key evidence supporting this custom perspective.',
                    whatChanges: `Reframe all active sections around: ${customFocus.trim()}`,
                    audienceHook: 'Tailored directly to the author-specified narrative angle.',
                  },
                  customFocus.trim()
                )
              }
              className='min-h-[44px] rounded-md border border-[#1E42A8] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#1E42A8] transition-colors duration-150 hover:bg-blue-50 disabled:opacity-50'
            >
              Rewrite Using My Custom Focus Only
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
