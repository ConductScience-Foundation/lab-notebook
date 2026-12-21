import { LabNotebookStudio } from '@/components/labNotebook/LabNotebookStudio';
import type { InitialNotebookSeed } from '@/components/labNotebook/labNotebookData';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return (val[0] || '').trim();
  return (val || '').trim();
}

export default async function SelfHostedNotebookPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const seed: InitialNotebookSeed = {
    source: 'blank',
    posterCode: '',
    title: first(params.title) || 'Untitled Research Manuscript',
    track: first(params.track) || 'ConductScience Lab Notebook',
    authors: first(params.authors),
    school: first(params.school),
    checklistName: first(params.checklist) || 'STROBE',
    checklistFocus: [],
    journalSlug: first(params.journal) || 'conductscience-journal',
    doi: first(params.doi),
    claimToken: '',
    background: '',
    methods: '',
    results: '',
    conclusions: '',
    structuredAbstract: first(params.abstract),
    question: first(params.question),
    specialty: first(params.specialty),
    datasetName: first(params.dataset),
    // Local self-hosted mode enables local filesystem document sync & BYOK writing unlocked by default
    isSignedIn: true,
    initialIsStaff: true,
  };

  return <LabNotebookStudio seed={seed} />;
}
