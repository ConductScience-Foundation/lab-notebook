'use client';

import React from 'react';
import { computeImprintMonogram, getWriterPiece, type WriterPieceTypeId } from './writerCatalog';

export interface WriterImprintIconProps {
  title: string;
  paletteKey?: string | null;
  monogram?: string | null;
  pieceType?: WriterPieceTypeId | null;
  size?: 20 | 36 | 48;
  className?: string;
}

interface CrestPalette {
  bg: string;
  fg: string;
  border: string;
  accent: string;
}

const CREST_PALETTES: Record<string, CrestPalette> = {
  conductscience: { bg: '#1E42A8', fg: '#FFFFFF', border: '#142E78', accent: '#93C5FD' },
  jamsa: { bg: '#1D3557', fg: '#FFFFFF', border: '#112239', accent: '#FDE68A' },
  'nature-portfolio': { bg: '#8B1E3F', fg: '#FFFFFF', border: '#61122B', accent: '#FBCFE8' },
  'springer-nature': { bg: '#1E3A5F', fg: '#FFFFFF', border: '#122640', accent: '#BAE6FD' },
  'jama-network': { bg: '#9E1B32', fg: '#FFFFFF', border: '#6E1021', accent: '#FECDD3' },
  nejm: { bg: '#7A1C1C', fg: '#FFFFFF', border: '#521010', accent: '#FDE68A' },
  'the-lancet': { bg: '#0B3C78', fg: '#FFFFFF', border: '#072750', accent: '#BFDBFE' },
  bmj: { bg: '#005EB8', fg: '#FFFFFF', border: '#003F7D', accent: '#DBEAFE' },
  plos: { bg: '#15614B', fg: '#FFFFFF', border: '#0D4031', accent: '#A7F3D0' },
  elsevier: { bg: '#9A3412', fg: '#FFFFFF', border: '#6C220A', accent: '#FED7AA' },
  elife: { bg: '#0F5378', fg: '#FFFFFF', border: '#093750', accent: '#BAE6FD' },
  pnas: { bg: '#1E3A8A', fg: '#FFFFFF', border: '#152861', accent: '#C7D2FE' },
  'science-journals': { bg: '#7F1D1D', fg: '#FFFFFF', border: '#571111', accent: '#FECACA' },
  ieee: { bg: '#0C4A6E', fg: '#FFFFFF', border: '#072F47', accent: '#BAE6FD' },
  acm: { bg: '#1E40AF', fg: '#FFFFFF', border: '#152C7A', accent: '#DBEAFE' },
  wiley: { bg: '#1F2937', fg: '#FFFFFF', border: '#111827', accent: '#CBD5E1' },
  'oxford-university-press': { bg: '#002147', fg: '#FFFFFF', border: '#00152E', accent: '#BFDBFE' },
  'cambridge-university-press': { bg: '#1F3A52', fg: '#FFFFFF', border: '#132535', accent: '#E2E8F0' },
  jmir: { bg: '#0F766E', fg: '#FFFFFF', border: '#0A4F4A', accent: '#99F6E4' },
  frontiers: { bg: '#374151', fg: '#FFFFFF', border: '#1F2937', accent: '#E5E7EB' },
};

const FALLBACK_PALETTES: CrestPalette[] = [
  { bg: '#1E3A5F', fg: '#FFFFFF', border: '#132640', accent: '#BFDBFE' },
  { bg: '#14532D', fg: '#FFFFFF', border: '#0C361C', accent: '#BBF7D0' },
  { bg: '#4C1D95', fg: '#FFFFFF', border: '#341269', accent: '#DDD6FE' },
  { bg: '#7C2D12', fg: '#FFFFFF', border: '#541D0A', accent: '#FED7AA' },
  { bg: '#134E4A', fg: '#FFFFFF', border: '#0B3330', accent: '#99F6E4' },
  { bg: '#312E81', fg: '#FFFFFF', border: '#1F1D54', accent: '#C7D2FE' },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolvePalette(title: string, paletteKey?: string | null): CrestPalette {
  const key = (paletteKey || '').toLowerCase();
  if (key && CREST_PALETTES[key]) return CREST_PALETTES[key];
  const low = title.toLowerCase();
  if (low.includes('conductscience')) return CREST_PALETTES.conductscience;
  if (low.includes('jamsa') || low.includes('medical student')) return CREST_PALETTES.jamsa;
  if (low.startsWith('npj ') || low.startsWith('nature')) return CREST_PALETTES['nature-portfolio'];
  if (low.startsWith('jama')) return CREST_PALETTES['jama-network'];
  if (low.includes('new england journal')) return CREST_PALETTES.nejm;
  if (low.includes('lancet')) return CREST_PALETTES['the-lancet'];
  if (low.startsWith('bmj')) return CREST_PALETTES.bmj;
  if (low.startsWith('plos')) return CREST_PALETTES.plos;
  const idx = hashSeed(title) % FALLBACK_PALETTES.length;
  return FALLBACK_PALETTES[idx];
}

export default function WriterImprintIcon({
  title,
  paletteKey,
  monogram,
  pieceType,
  size = 36,
  className = '',
}: WriterImprintIconProps) {
  const palette = resolvePalette(title, paletteKey);
  const letters = (monogram || computeImprintMonogram(title)).slice(0, 3);
  const motif = hashSeed(title) % 4;
  const piece = pieceType ? getWriterPiece(pieceType) : null;
  const radius = size === 20 ? 4 : size === 36 ? 7 : 9;
  const fontSize =
    size === 20
      ? letters.length >= 3
        ? 7.2
        : 8.5
      : size === 36
        ? letters.length >= 3
          ? 11.5
          : 13
        : letters.length >= 3
          ? 14.5
          : 16.5;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect
          x="1"
          y="1"
          width="46"
          height="46"
          rx={radius * (48 / size)}
          fill={palette.bg}
          stroke={palette.border}
          strokeWidth="2"
        />
        {motif === 0 && (
          <line x1="7" y1="9" x2="41" y2="9" stroke={palette.accent} strokeOpacity="0.55" strokeWidth="1.5" />
        )}
        {motif === 1 && (
          <rect
            x="5.5"
            y="5.5"
            width="37"
            height="37"
            rx={Math.max(3, radius * (48 / size) - 3)}
            stroke={palette.accent}
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />
        )}
        {motif === 2 && (
          <>
            <line x1="7" y1="8" x2="7" y2="40" stroke={palette.accent} strokeOpacity="0.5" strokeWidth="1.5" />
            <line x1="10.5" y1="8" x2="10.5" y2="40" stroke={palette.accent} strokeOpacity="0.28" strokeWidth="1" />
          </>
        )}
        {motif === 3 && (
          <path
            d="M10 39H38"
            stroke={palette.accent}
            strokeOpacity="0.55"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        )}
        <text
          x={motif === 2 ? '26.5' : '24'}
          y="25.5"
          textAnchor="middle"
          dominantBaseline="central"
          fill={palette.fg}
          fontFamily="Inter, system-ui, sans-serif"
          fontWeight="700"
          fontSize={fontSize * (48 / size)}
          letterSpacing={letters === 'npj' ? '-0.02em' : '0.03em'}
        >
          {letters}
        </text>
      </svg>
    </span>
  );
}
