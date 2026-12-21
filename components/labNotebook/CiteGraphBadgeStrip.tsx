'use client';

import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ExternalLink, Network, ShieldCheck } from 'lucide-react';

export interface CiteGraphContextSnippet {
  citingDoi?: string | null;
  citingPmcid?: string | null;
  citingYear?: number | null;
  section?: string | null;
  sentence: string;
  polarity: 'supports' | 'mentions' | 'contradicts';
  polarityConfidence?: number | null;
  license?: string | null;
}

export interface CiteGraphPacket {
  identifier: string;
  doi: string | null;
  pmid: string | null;
  pmcid: string | null;
  title: string | null;
  authors: string | null;
  venue: string | null;
  year: number | null;
  citedByCount: number;
  supportingCount: number;
  contradictingCount: number;
  mentioningCount: number;
  patentCitations: number;
  fdaCitations: number;
  clinicalTrialLinks: number;
  retracted: boolean;
  retractionNotice: string | null;
  citingContexts: CiteGraphContextSnippet[];
  source: 'conductgraph' | 'public-fallback' | 'paperclip-secondary' | 'cache';
}

export interface CiteGraphBadgeStripProps {
  doi?: string;
  pmid?: string;
  packet?: CiteGraphPacket | null;
  prefetching?: boolean;
  onFetchedPacket?: (key: string, packet: CiteGraphPacket) => void;
}

function formatSectionLabel(section?: string | null): string {
  const s = (section || '').trim().toLowerCase();
  if (!s || s === 'other') return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function citingPaperHref(ctx: CiteGraphContextSnippet): string | null {
  const pmc = (ctx.citingPmcid || '').trim();
  if (pmc) {
    const normalizedPmc = pmc.toUpperCase().startsWith('PMC') ? pmc.toUpperCase() : `PMC${pmc}`;
    return `https://pmc.ncbi.nlm.nih.gov/articles/${encodeURIComponent(normalizedPmc)}/`;
  }
  const doi = (ctx.citingDoi || '').trim();
  if (doi) return `https://doi.org/${doi}`;
  return null;
}

export default function CiteGraphBadgeStrip({
  doi,
  pmid,
  packet: externalPacket,
  prefetching = false,
  onFetchedPacket,
}: CiteGraphBadgeStripProps) {
  const [localPacket, setLocalPacket] = useState<CiteGraphPacket | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [err, setErr] = useState('');

  const packet = externalPacket ?? localPacket;
  const cleanDoi = (doi || '').trim();
  const cleanPmid = (pmid || '').trim();
  const lookupId = cleanDoi || cleanPmid;
  if (!lookupId && !packet) return null;

  const fetchEvidence = async () => {
    if (!lookupId || loading) return;
    setLoading(true);
    setErr('');
    try {
      const res = await fetch('/api/lab-notebook/cite-graph/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers: [lookupId], includeCitingContexts: true }),
      });
      if (!res.ok) throw new Error('Citation check unavailable.');
      const data = (await res.json()) as { results?: CiteGraphPacket[] };
      const first = data.results?.[0];
      if (first) {
        setLocalPacket(first);
        onFetchedPacket?.(lookupId.toLowerCase(), first);
        if (first.doi) onFetchedPacket?.(first.doi.toLowerCase(), first);
        if (first.pmid) onFetchedPacket?.(String(first.pmid).toLowerCase(), first);
      } else {
        setErr('No citation metadata found.');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  if (!packet) {
    return (
      <div className="mt-1.5 flex items-center gap-2">
        <button
          type="button"
          disabled={loading || prefetching}
          onClick={() => void fetchEvidence()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-[13px] font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
        >
          <Network className="h-3.5 w-3.5 text-[#4F46E5]" />
          <span>{loading || prefetching ? 'Checking citing papers...' : 'Check citing papers'}</span>
        </button>
        {err && <span className="text-[13px] text-red-700">{err}</span>}
      </div>
    );
  }

  const hasRefutations = packet.contradictingCount > 0;
  const trailingParts: string[] = [];
  if (packet.patentCitations > 0) trailingParts.push(`${packet.patentCitations} patents`);
  if (packet.fdaCitations > 0) trailingParts.push(`${packet.fdaCitations} FDA`);
  if (packet.clinicalTrialLinks > 0) trailingParts.push(`${packet.clinicalTrialLinks} trials`);

  return (
    <div className="mt-2 border-t border-slate-200 pt-1.5 text-[13px] text-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="inline-flex flex-wrap items-center gap-1.5 font-medium tabular-nums text-slate-800">
          {packet.retracted ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
          ) : hasRefutations ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          )}
          <span>Cited by {packet.citedByCount.toLocaleString()}</span>
          {(packet.supportingCount > 0 || packet.contradictingCount > 0) && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-emerald-800">{packet.supportingCount} supporting</span>
              {packet.contradictingCount > 0 && (
                <>
                  <span className="text-slate-600" aria-hidden="true">,</span>
                  <span className="font-semibold text-red-700">{packet.contradictingCount} refuting</span>
                </>
              )}
            </>
          )}
          {trailingParts.length > 0 && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>{trailingParts.join(' · ')}</span>
            </>
          )}
        </span>
        {packet.citingContexts.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1 font-medium text-[#4F46E5] hover:underline"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Hide contexts</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>{packet.citingContexts.length} citing context(s)</span>
              </>
            )}
          </button>
        )}
      </div>

      {packet.retracted && (
        <p className="mt-1 font-semibold text-red-700">
          Retracted publication: {packet.retractionNotice || 'Do not cite as valid supporting evidence.'}
        </p>
      )}

      {expanded && packet.citingContexts.length > 0 && (
        <div className="mt-1.5 divide-y divide-slate-200 border-t border-slate-200">
          {packet.citingContexts.slice(0, 4).map((ctx, idx) => {
            const secLabel = formatSectionLabel(ctx.section);
            const href = citingPaperHref(ctx);
            const refLabel = [ctx.citingPmcid || (ctx.citingDoi ? 'DOI' : ''), ctx.citingYear ? String(ctx.citingYear) : '']
              .filter(Boolean)
              .join(' · ');
            const polarityText =
              ctx.polarity === 'supports'
                ? 'Supports'
                : ctx.polarity === 'contradicts'
                  ? 'Refutes'
                  : 'Mentions';
            const polarityClass =
              ctx.polarity === 'supports'
                ? 'text-emerald-800'
                : ctx.polarity === 'contradicts'
                  ? 'text-red-700'
                  : 'text-slate-700';
            return (
              <div key={idx} className="py-2">
                <div className="flex items-center justify-between gap-2 text-[13px] text-slate-600">
                  <span className={`font-semibold ${polarityClass}`}>
                    {polarityText}
                    {secLabel ? <span className="font-normal text-slate-600">{` · ${secLabel}`}</span> : null}
                  </span>
                  {href && refLabel ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 tabular-nums text-[#4F46E5] hover:underline"
                    >
                      <span>{refLabel}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    ctx.citingYear && <span className="tabular-nums">{ctx.citingYear}</span>
                  )}
                </div>
                <p className="mt-1 leading-relaxed text-slate-800">&ldquo;{ctx.sentence}&rdquo;</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
