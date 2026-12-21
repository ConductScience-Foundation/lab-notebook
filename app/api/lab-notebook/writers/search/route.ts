import { NextRequest, NextResponse } from 'next/server';
import {
  computeImprintMonogram,
  inferJournalSpecialty,
  mapJournalToPublisherPreset,
  mapJournalToWriterFamily,
  WRITER_SPECIALTIES,
  type WriterStoreJournalEntry,
} from '@/components/labNotebook/writerCatalog';
import { JOURNAL_STORE_CATALOG } from '@/components/labNotebook/submissionNavigatorEngine';

export const dynamic = 'force-dynamic';
const TOTAL_NLM_CATALOG = 36651;

const OPEN_JOURNAL_SEED: WriterStoreJournalEntry[] = [
  {
    id: 'cs-conductscience-journal',
    nlmId: 'cs-0001',
    title: 'ConductScience Journal',
    issn: '3067-9915',
    publisher: 'ConductScience',
    policyId: null,
    specialty: 'Multidisciplinary Science',
    active: true,
    cslStyleId: 'american-medical-association',
    cslStyleTitle: 'American Medical Association 11th edition',
    abstractWordsLimit: 300,
    manuscriptWordsLimit: 4500,
    anyFormatFirstSubmission: true,
    writerFamily: 'csj-reproducible',
    figurePresetId: 'conductscience',
    iconMonogram: 'CSJ',
    paletteKey: 'conductscience',
    featured: true,
  },
  {
    id: 'cs-jamsa',
    nlmId: 'cs-0002',
    title: 'Journal of the American Medical Student Association (JAMSA)',
    issn: '2998-4110',
    publisher: 'ConductScience / AMSA',
    policyId: null,
    specialty: 'Internal & General Medicine',
    active: true,
    cslStyleId: 'american-medical-association',
    cslStyleTitle: 'American Medical Association 11th edition',
    abstractWordsLimit: 250,
    manuscriptWordsLimit: 3000,
    anyFormatFirstSubmission: true,
    writerFamily: 'jamsa-brief',
    figurePresetId: 'conductscience',
    iconMonogram: 'JMS',
    paletteKey: 'jamsa',
    featured: true,
  },
  {
    id: 'nlm-101731738',
    nlmId: '101731738',
    title: 'npj Digital Medicine',
    issn: '2398-6352',
    publisher: 'Springer Nature',
    policyId: 'nature-portfolio',
    specialty: 'Digital Medicine & AI',
    active: true,
    cslStyleId: 'nature',
    cslStyleTitle: 'Nature',
    abstractWordsLimit: 200,
    manuscriptWordsLimit: 4500,
    anyFormatFirstSubmission: true,
    writerFamily: 'npj-digital-medicine',
    figurePresetId: 'nature-portfolio',
    iconMonogram: 'npj',
    paletteKey: 'nature',
    featured: true,
  },
  {
    id: 'nlm-101729235',
    nlmId: '101729235',
    title: 'JAMA Network Open',
    issn: '2574-3805',
    publisher: 'American Medical Association',
    policyId: 'jama-network',
    specialty: 'Internal & General Medicine',
    active: true,
    cslStyleId: 'american-medical-association',
    cslStyleTitle: 'American Medical Association 11th edition',
    abstractWordsLimit: 350,
    manuscriptWordsLimit: 3000,
    anyFormatFirstSubmission: false,
    writerFamily: 'jama-house',
    figurePresetId: 'jama-network',
    iconMonogram: 'JNO',
    paletteKey: 'jama',
    featured: true,
  },
  {
    id: 'nlm-0255562',
    nlmId: '0255562',
    title: 'New England Journal of Medicine',
    issn: '0028-4793',
    publisher: 'Massachusetts Medical Society',
    policyId: 'nejm',
    specialty: 'Internal & General Medicine',
    active: true,
    cslStyleId: 'new-england-journal-of-medicine',
    cslStyleTitle: 'New England Journal of Medicine',
    abstractWordsLimit: 250,
    manuscriptWordsLimit: 2700,
    anyFormatFirstSubmission: false,
    writerFamily: 'jama-house',
    figurePresetId: 'nejm',
    iconMonogram: 'NEJM',
    paletteKey: 'nejm',
    featured: true,
  },
  {
    id: 'nlm-2985213R',
    nlmId: '2985213R',
    title: 'The Lancet',
    issn: '0140-6736',
    publisher: 'Elsevier',
    policyId: 'lancet',
    specialty: 'Internal & General Medicine',
    active: true,
    cslStyleId: 'the-lancet',
    cslStyleTitle: 'The Lancet',
    abstractWordsLimit: 300,
    manuscriptWordsLimit: 3500,
    anyFormatFirstSubmission: true,
    writerFamily: 'bmj-clinical',
    figurePresetId: 'lancet',
    iconMonogram: 'TL',
    paletteKey: 'lancet',
    featured: true,
  },
];

function buildMergedCatalog(): WriterStoreJournalEntry[] {
  const seen = new Set(OPEN_JOURNAL_SEED.map((j) => j.title.toLowerCase()));
  const merged = [...OPEN_JOURNAL_SEED];
  for (const item of JOURNAL_STORE_CATALOG) {
    const key = item.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      id: `store-${item.id}`,
      nlmId: `store-${item.id}`,
      title: item.name,
      issn: null,
      publisher: item.publisher,
      policyId: item.aiPolicySlug,
      specialty: inferJournalSpecialty(item.name, item.publisher),
      active: true,
      cslStyleId: item.citationStyle,
      cslStyleTitle: item.citationStyle.toUpperCase(),
      abstractWordsLimit: item.abstractWordLimit,
      manuscriptWordsLimit: item.wordLimitOriginal,
      anyFormatFirstSubmission: true,
      writerFamily: mapJournalToWriterFamily({
        title: item.name,
        policyId: item.aiPolicySlug,
        publisher: item.publisher,
      }),
      figurePresetId: mapJournalToPublisherPreset({
        title: item.name,
        policyId: item.aiPolicySlug,
        publisher: item.publisher,
      }),
      iconMonogram: computeImprintMonogram(item.name),
      paletteKey: 'conductscience',
      featured: false,
    });
  }
  return merged;
}

const CATALOG = buildMergedCatalog();

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  const specialty = (searchParams.get('specialty') || '').trim();
  const limit = Math.max(5, Math.min(80, Number(searchParams.get('limit') || 32) || 32));
  const page = Math.max(1, Math.min(100, Number(searchParams.get('page') || 1) || 1));

  const filtered = CATALOG.filter((item) => {
    if (specialty && specialty !== 'All Specialties' && item.specialty !== specialty) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.publisher.toLowerCase().includes(q) ||
      (item.issn || '').toLowerCase().includes(q) ||
      item.iconMonogram.toLowerCase().includes(q)
    );
  });

  const offset = (page - 1) * limit;
  const slice = filtered.slice(offset, offset + limit);

  return NextResponse.json({
    totalCatalogJournals: TOTAL_NLM_CATALOG,
    totalMatched: q || (specialty && specialty !== 'All Specialties') ? filtered.length : TOTAL_NLM_CATALOG,
    page,
    limit,
    journals: slice,
    specialties: WRITER_SPECIALTIES,
    publishers: Array.from(new Set(CATALOG.map((c) => c.publisher))),
  });
}
