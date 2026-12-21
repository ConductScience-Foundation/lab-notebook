import { NextRequest, NextResponse } from 'next/server';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { identifiers?: string[] };
  const proxied = await maybeProxyCloud('/api/lab-notebook/cite-graph/lookup', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json());

  const identifiers = Array.isArray(body.identifiers) ? body.identifiers.slice(0, 12) : [];
  const results = await Promise.all(
    identifiers.map(async (rawId) => {
      const id = String(rawId || '').trim();
      const isPmid = /^\d{5,10}$/.test(id);
      try {
        const q = isPmid ? `EXT_ID:${id} AND SRC:MED` : `DOI:"${id}"`;
        const res = await fetch(
          `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&pageSize=1`
        );
        if (res.ok) {
          const data = (await res.json()) as {
            resultList?: {
              result?: Array<{
                doi?: string;
                pmid?: string;
                pmcid?: string;
                title?: string;
                authorString?: string;
                journalTitle?: string;
                pubYear?: string;
                citedByCount?: number;
                pubType?: string;
              }>;
            };
          };
          const hit = data.resultList?.result?.[0];
          if (hit) {
            return {
              identifier: id,
              doi: hit.doi || (isPmid ? null : id),
              pmid: hit.pmid || (isPmid ? id : null),
              pmcid: hit.pmcid || null,
              title: hit.title || null,
              authors: hit.authorString || null,
              venue: hit.journalTitle || null,
              year: hit.pubYear ? Number(hit.pubYear) : null,
              citedByCount: Number(hit.citedByCount || 0),
              supportingCount: 0,
              contradictingCount: 0,
              mentioningCount: Number(hit.citedByCount || 0),
              patentCitations: 0,
              fdaCitations: 0,
              clinicalTrialLinks: 0,
              retracted: /retract/i.test(hit.pubType || ''),
              retractionNotice: null,
              citingContexts: [],
              source: 'public-fallback' as const,
            };
          }
        }
      } catch {
        // Ignore transient network errors
      }
      return null;
    })
  );

  return NextResponse.json({
    results: results.filter(Boolean),
    source: 'public-fallback',
    note: 'Set CONDUCTSCIENCE_CLOUD_URL=https://conductscience.org to load supporting and contradicting citation sentences plus linked clinical trials, patents, and FDA filings from ConductScience Library.',
  });
}
