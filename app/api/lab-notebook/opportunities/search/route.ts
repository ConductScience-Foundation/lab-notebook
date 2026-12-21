import { NextRequest, NextResponse } from 'next/server';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const proxied = await maybeProxyCloud(`/api/lab-notebook/opportunities/search?${searchParams.toString()}`);
  if (proxied) return NextResponse.json(await proxied.json());

  const q = (searchParams.get('q') || '').trim();
  const limit = Math.max(1, Math.min(20, Number(searchParams.get('limit') || 6) || 6));
  if (!q) return NextResponse.json({ items: [], source: 'grants-gov-live' });

  try {
    const res = await fetch('https://api.grants.gov/v1/api/search2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyword: q, oppStatuses: 'forecasted|posted', rows: limit * 2 }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: {
          oppHits?: Array<{
            id?: string;
            number?: string;
            title?: string;
            agencyName?: string;
            agencyCode?: string;
            closeDate?: string;
          }>;
        };
      };
      const today = new Date().toISOString().slice(0, 10);
      const items = (json.data?.oppHits || [])
        .map((h) => {
          const rawClose = (h.closeDate || '').trim();
          let isoClose: string | null = null;
          const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(rawClose);
          if (m) isoClose = `${m[3]}-${m[1]}-${m[2]}`;
          else if (/^\d{4}-\d{2}-\d{2}/.test(rawClose)) isoClose = rawClose.slice(0, 10);
          return {
            opportunityId: String(h.id || h.number || ''),
            source: 'grants-gov' as const,
            title: String(h.title || ''),
            agency: String(h.agencyName || h.agencyCode || 'Federal Agency'),
            opportunityNumber: String(h.number || ''),
            closeDate: isoClose,
            awardCeiling: null,
            descriptionExcerpt: `Open federal grant solicitation (${h.number || 'Grants.gov'}).`,
            url: h.id
              ? `https://www.grants.gov/search-results-detail/${encodeURIComponent(h.id)}`
              : 'https://www.grants.gov',
            suggestedPresetId: 'nih-grant',
          };
        })
        .filter((item) => item.title && (!item.closeDate || item.closeDate >= today))
        .slice(0, limit);
      return NextResponse.json({ items, source: 'grants-gov-live' });
    }
  } catch {
    // Ignore transient errors
  }

  return NextResponse.json({ items: [], source: 'grants-gov-live' });
}
