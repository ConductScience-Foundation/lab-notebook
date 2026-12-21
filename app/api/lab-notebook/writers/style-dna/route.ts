import { NextRequest, NextResponse } from 'next/server';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const proxied = await maybeProxyCloud(`/api/lab-notebook/writers/style-dna?${searchParams.toString()}`);
  if (proxied) return NextResponse.json(await proxied.json());

  const journalName = (searchParams.get('journal') || 'ConductScience Journal').trim();
  const issn = (searchParams.get('issn') || '3067-9915').trim();
  const pieceType = (searchParams.get('pieceType') || 'original-research').trim();
  const isNature = /nature|npj/i.test(journalName);

  return NextResponse.json({
    styleDna: {
      issn,
      journalName,
      publisherFamily: isNature ? 'nature-portfolio' : 'conductscience',
      pieceType,
      abstractMode: isNature ? 'unstructured' : 'structured',
      abstractHeadings: isNature ? [] : ['Background', 'Methods', 'Results', 'Conclusions'],
      abstractWordLimit: isNature ? 200 : 300,
      sectionOrder: isNature
        ? ['abstract', 'introduction', 'results', 'discussion', 'methods', 'references']
        : ['abstract', 'introduction', 'methods', 'results', 'discussion', 'references'],
      avgSentenceWords: 19,
      activeVoiceRatio: 0.72,
      resultsSubheadingStyle: 'declarative_finding',
      pValueFormat: 'P < .001',
      ciFormat: '95% CI',
      extraElements: [],
      source: 'open_house_prior',
      sampleCount: 24,
      exemplarSnippets: [],
    },
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    journal?: string;
    journalName?: string;
    issn?: string;
    pieceType?: string;
  };
  const proxied = await maybeProxyCloud('/api/lab-notebook/writers/style-dna', {
    method: 'POST',
    body,
  });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  const journalName = (body.journalName || body.journal || 'ConductScience Journal').trim();
  const issn = (body.issn || '3067-9915').trim();
  const pieceType = (body.pieceType || 'original-research').trim();
  const isNature = /nature|npj/i.test(journalName);

  return NextResponse.json({
    styleDna: {
      issn,
      journalName,
      publisherFamily: isNature ? 'nature-portfolio' : 'conductscience',
      pieceType,
      abstractMode: isNature ? 'unstructured' : 'structured',
      abstractHeadings: isNature ? [] : ['Background', 'Methods', 'Results', 'Conclusions'],
      abstractWordLimit: isNature ? 200 : 300,
      sectionOrder: isNature
        ? ['abstract', 'introduction', 'results', 'discussion', 'methods', 'references']
        : ['abstract', 'introduction', 'methods', 'results', 'discussion', 'references'],
      avgSentenceWords: 19,
      activeVoiceRatio: 0.72,
      resultsSubheadingStyle: 'declarative_finding',
      pValueFormat: 'P < .001',
      ciFormat: '95% CI',
      extraElements: [],
      source: 'open_house_prior',
      sampleCount: 24,
      exemplarSnippets: [],
    },
  });
}
