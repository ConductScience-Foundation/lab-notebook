'use client';

import React, { useState } from 'react';
import type { FigureKind } from './figureEngine';
import type { RankedVisualRecommendation } from '@/lib/labNotebook/visualRecommendationEngine';

interface VisualRecommendationRibbonProps {
  recommendations: RankedVisualRecommendation[];
  activeKind: FigureKind;
  isPro: boolean;
  onSelectKind: (kind: FigureKind) => void;
  heading?: string;
  compact?: boolean;
}

export function VisualRecommendationRibbon({
  recommendations,
  activeKind,
  isPro,
  onSelectKind,
  heading = 'Visuals ranked for your data',
  compact = false,
}: VisualRecommendationRibbonProps) {
  const [layoutMode, setLayoutMode] = useState<'ribbon' | 'grid'>('ribbon');

  return (
    <div className='space-y-2.5'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex flex-wrap items-baseline gap-2'>
          <h2 className='text-[15px] font-semibold text-[#111827]'>{heading}</h2>
          <span className='text-[13px] text-[#6B7280]'>
            Live previews autofitted to your numbers, ordered by effectiveness
          </span>
        </div>

        <div
          role='radiogroup'
          aria-label='Visual gallery layout'
          className='inline-flex items-center rounded-md border border-[#D1D5DB] bg-[#FAFAFA] p-0.5 text-[13px]'
        >
          <button
            type='button'
            role='radio'
            aria-checked={layoutMode === 'ribbon'}
            onClick={() => setLayoutMode('ribbon')}
            className={`min-h-[44px] rounded px-2.5 py-0.5 font-medium transition-colors duration-150 sm:min-h-[30px] ${
              layoutMode === 'ribbon' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
            }`}
          >
            Ranked ribbon
          </button>
          <button
            type='button'
            role='radio'
            aria-checked={layoutMode === 'grid'}
            onClick={() => setLayoutMode('grid')}
            className={`min-h-[44px] rounded px-2.5 py-0.5 font-medium transition-colors duration-150 sm:min-h-[30px] ${
              layoutMode === 'grid' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
            }`}
          >
            All {recommendations.length} visuals
          </button>
        </div>
      </div>

      <div
        role='tablist'
        aria-label='Figure chart type'
        className={
          layoutMode === 'grid'
            ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
            : 'flex gap-2.5 overflow-x-auto pb-1.5 pt-0.5'
        }
      >
        {recommendations.map((item) => {
          const isSelected = activeKind === item.kind;
          const fitColorClass =
            item.fitTier === 'caution'
              ? 'text-[#B45309]'
              : item.rank <= 2 || item.fitTier === 'best'
                ? 'text-[#15803D]'
                : 'text-[#6B7280]';

          return (
            <button
              key={item.kind}
              type='button'
              role='tab'
              aria-selected={isSelected}
              aria-label={`${item.label}${item.pro && !isPro ? ' (Pro)' : ''} · ${item.fitLabel}`}
              onClick={() => onSelectKind(item.kind)}
              className={`group flex flex-col text-left rounded-xl border p-2.5 transition-colors duration-150 ${
                layoutMode === 'ribbon'
                  ? compact
                    ? 'w-[178px] shrink-0'
                    : 'w-[192px] shrink-0'
                  : 'w-full'
              } ${
                isSelected
                  ? 'border-[#4F46E5] bg-[#EEF2FF]/55 ring-1 ring-[#4F46E5]'
                  : 'border-[#ECEEF2] bg-white hover:border-[#C7D2FE] hover:bg-[#FAFAFA]'
              }`}
            >
              <div
                aria-hidden='true'
                className='mb-2 flex h-[96px] w-full items-center justify-center overflow-hidden rounded-lg border border-[#ECEEF2] bg-white'
                dangerouslySetInnerHTML={{ __html: item.previewSvg }}
              />

              <div className='text-[13px] font-semibold leading-snug text-[#111827]'>
                {item.shortTitle}
                {item.pro && !isPro ? ' (Pro)' : ''}
              </div>

              <div className={`mt-0.5 text-[13px] font-medium leading-tight ${fitColorClass}`}>
                {item.fitLabel}
              </div>

              <div className='mt-0.5 line-clamp-2 text-[13px] leading-snug text-[#4B5563]'>
                {item.messageReason}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
