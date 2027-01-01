/**
 * ConductScience Search -> Notebook conversion and Notebook-as-Submission readiness helpers.
 */

import type { NotebookDocument } from '@/components/labNotebook/labNotebookData';

export interface SearchResultMinimal {
  title: string;
  href: string;
  summary?: string;
}

export interface SubmissionReadinessGate {
  id: 'metadata' | 'sections' | 'citations' | 'visuals' | 'checklist' | 'data';
  label: string;
  detail: string;
  ok: boolean;
  actionLabel: string;
  targetView: 'editor' | 'library' | 'data-library' | 'figures';
}

export interface SubmissionReadinessReport {
  readyCount: number;
  totalCount: number;
  wordCount: number;
  gates: SubmissionReadinessGate[];
}

export const HOMEPAGE_SEARCH_SCOPES: ReadonlyArray<{
  id: 'papers' | 'libraries' | 'journals' | 'data';
  label: string;
  href: string;
}> = [
  { id: 'papers', label: 'Papers', href: '/library/papers' },
  { id: 'libraries', label: 'ConductScience Libraries', href: '/library' },
  { id: 'journals', label: 'Journals you can submit to', href: '/notebook?view=submit' },
  { id: 'data', label: 'Data', href: '/data' },
];

export function notebookActionLabelForKind(kindId: string): string {
  const k = kindId.toLowerCase();
  if (k === 'journal-index' || k === 'journals') return 'Submit from Lab Notebook';
  if (k === 'papers' || k === 'articles' || k === 'preprints') return 'Open in Lab Notebook';
  return 'Save to Lab Notebook';
}

export function buildNotebookHrefFromSearchResult(
  kindId: string,
  kindName: string,
  row: SearchResultMinimal
): string {
  const k = kindId.toLowerCase();
  const title = (row.title || '').trim().slice(0, 180);
  const url = (row.href || '').trim();

  if (k === 'journal-index' || k === 'journals') {
    const params = new URLSearchParams({ view: 'submit' });
    if (title) params.set('journalQuery', title);
    return `/notebook?${params.toString()}`;
  }

  if (k === 'papers' || k === 'articles' || k === 'preprints') {
    const params = new URLSearchParams({
      from: 'search',
      kind: 'paper',
      pinTitle: title,
      pinDb: kindName || 'Papers',
      pinUrl: url,
    });
    return `/notebook?${params.toString()}`;
  }

  const params = new URLSearchParams({
    view: 'data-library',
    from: 'search',
    pinTitle: title,
    pinDb: kindName || 'ConductScience Libraries',
    pinUrl: url,
  });
  return `/notebook?${params.toString()}`;
}

export function evaluateSubmissionReadiness(doc: NotebookDocument): SubmissionReadinessReport {
  const sectionValues = Object.values(doc.sections || {});
  const wordCount = sectionValues
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const nonEmptySections = (['abstract', 'introduction', 'methods', 'results', 'discussion'] as const).filter(
    (key) => (doc.sections?.[key] || '').trim().length >= 40
  ).length;

  const hasTitle = Boolean(doc.title?.trim() && doc.title.trim() !== 'Untitled Research Manuscript');
  const hasAuthors = Boolean(
    (doc.authorEntries && doc.authorEntries.some((a) => a.name.trim().length > 0)) ||
      (doc.authors && doc.authors.trim().length > 0)
  );

  const citationCount = doc.citations?.length ?? 0;
  const visualCount =
    (doc.figures?.length ?? 0) +
    (doc.attachedFigures?.length ?? 0) +
    (doc.tables?.length ?? 0) +
    (doc.structuredTables?.length ?? 0);

  const checklistTotal = doc.checklistItems?.length ?? 0;
  const checklistDone = (doc.checklistItems || []).filter((item) => item.checked).length;

  const dataCount = doc.dataLibraryItems?.length ?? 0;
  const hasDataOrDoi = dataCount > 0 || Boolean(doc.doi?.trim());

  const gates: SubmissionReadinessGate[] = [
    {
      id: 'metadata',
      label: 'Title and authors',
      detail:
        hasTitle && hasAuthors
          ? `Title set with ${doc.authorEntries?.length || 1} author record(s).`
          : 'Add a manuscript title and at least one author before submitting.',
      ok: hasTitle && hasAuthors,
      actionLabel: 'Edit title & authors',
      targetView: 'editor',
    },
    {
      id: 'sections',
      label: 'Manuscript sections',
      detail: `${nonEmptySections}/5 core sections drafted (${wordCount.toLocaleString()} words).`,
      ok: nonEmptySections >= 3 && wordCount >= 150,
      actionLabel: 'Edit sections',
      targetView: 'editor',
    },
    {
      id: 'citations',
      label: 'Verified references',
      detail:
        citationCount > 0
          ? `${citationCount} citation${citationCount === 1 ? '' : 's'} linked in ${doc.citationStyle.toUpperCase()} style.`
          : 'No citations linked yet. Add references from Citations & PDFs.',
      ok: citationCount > 0,
      actionLabel: 'Open Citations',
      targetView: 'library',
    },
    {
      id: 'visuals',
      label: 'Figures and structured tables',
      detail:
        visualCount > 0
          ? `${visualCount} figure/table asset${visualCount === 1 ? '' : 's'} attached.`
          : 'Attach at least one figure or structured results table if applicable.',
      ok: visualCount > 0,
      actionLabel: 'Open Figures',
      targetView: 'figures',
    },
    {
      id: 'checklist',
      label: `Reporting standard (${doc.checklistName})`,
      detail:
        checklistTotal > 0
          ? `${checklistDone}/${checklistTotal} ${doc.checklistName} items verified.`
          : `${doc.checklistName} checklist attached.`,
      ok: checklistTotal === 0 || checklistDone >= Math.ceil(checklistTotal / 2),
      actionLabel: 'Review checklist',
      targetView: 'editor',
    },
    {
      id: 'data',
      label: 'Supporting data library or DOI',
      detail: hasDataOrDoi
        ? `${dataCount} Data Library item(s)${doc.doi ? ` · DOI ${doc.doi}` : ''} linked for FAIR review.`
        : 'Pin source data in Data Library or deposit a dataset DOI before final proof.',
      ok: hasDataOrDoi,
      actionLabel: 'Open Data Library',
      targetView: 'data-library',
    },
  ];

  const readyCount = gates.filter((g) => g.ok).length;
  return {
    readyCount,
    totalCount: gates.length,
    wordCount,
    gates,
  };
}
