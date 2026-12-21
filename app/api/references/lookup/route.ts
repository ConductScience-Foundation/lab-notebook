import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const doi = (new URL(req.url).searchParams.get('doi') || '')
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  if (!doi) return NextResponse.json({ error: 'Missing doi parameter' }, { status: 400 });

  try {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
    if (!res.ok) return NextResponse.json({ error: 'DOI not found' }, { status: 404 });
    const data = (await res.json()) as {
      message?: {
        title?: string[];
        author?: Array<{ given?: string; family?: string }>;
        'container-title'?: string[];
        issued?: { 'date-parts'?: number[][] };
      };
    };
    const msg = data.message || {};
    return NextResponse.json({
      doi,
      title: msg.title?.[0] || '',
      creators: (msg.author || []).map((a) => `${a.given || ''} ${a.family || ''}`.trim()).filter(Boolean),
      source: msg['container-title']?.[0] || 'Peer-reviewed journal',
      year: msg.issued?.['date-parts']?.[0]?.[0] || new Date().getFullYear(),
      doiUrl: `https://doi.org/${doi}`,
    });
  } catch {
    return NextResponse.json({ error: 'Lookup unavailable' }, { status: 502 });
  }
}
