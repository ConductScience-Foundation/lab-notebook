import type { NotebookCitation } from './labNotebookData';

export type CitationVerificationStatus =
  | 'verified'
  | 'retracted'
  | 'preprint_upgradable'
  | 'preprint_upgraded'
  | 'unverified'
  /** The citation service could not be reached, so nothing is known about this citation. */
  | 'not_checked';

export interface VerifiedCitationReport {
  id: string;
  number?: number;
  title?: string;
  doi?: string;
  status: CitationVerificationStatus;
  existsInRegistry?: boolean;
  retracted: boolean;
  retractionNotice?: string;
  note?: string;
  citedByCount?: number | null;
  studyType?: string;
  venue?: string;
  resolvedVenue?: string | null;
  resolvedDoi?: string | null;
  resolvedTitle?: string | null;
  resolvedYear?: string | null;
  year?: string;
  publishedUpgradeDoi?: string | null;
  publishedUpgradeVenue?: string | null;
  publishedUpgradeTitle?: string | null;
  abstractText?: string;
  matchedUrl?: string;
  checkedSources?: string[];
}

export type ClaimVerdict = 'supported' | 'partial' | 'unsupported' | 'abstract_only';

export interface ClaimAuditItem {
  id: string;
  claimId?: string;
  section?: string;
  sentence: string;
  citationNumber: number;
  citationIndex?: number;
  citationTitle: string;
  verdict: ClaimVerdict;
  explanation: string;
  quote?: string;
  supportingQuote?: string;
  suggestedRewrite?: string;
}

export interface UncitedClaimSuggestion {
  id?: string;
  section?: string;
  sentence: string;
  reason?: string;
  suggestedPapers: Array<{
    title: string;
    authors: string;
    year: string;
    venue?: string;
    journal?: string;
    doi?: string;
    url?: string;
    ama?: string;
  }>;
}

function cleanDoi(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/\.$/, '');
  return cleaned || undefined;
}

export function formatImportedAma(item: {
  number: number;
  authors?: string;
  title: string;
  venue?: string;
  year?: string;
  doi?: string;
}): string {
  const a = (item.authors || 'Unknown authors').trim().replace(/\.$/, '');
  const t = item.title.trim().replace(/\.$/, '');
  const j = (item.venue || 'Journal').trim().replace(/\.$/, '');
  const y = (item.year || 'n.d.').trim();
  const d = cleanDoi(item.doi);
  return `${item.number}. ${a}. ${t}. ${j}. ${y}.${d ? ` doi:${d}` : ''}`;
}

export function mergeUniqueCitations(
  existing: NotebookCitation[],
  incoming: Omit<NotebookCitation, 'number' | 'ama'>[]
): NotebookCitation[] {
  const seenDoi = new Set(existing.map((c) => cleanDoi(c.doi)?.toLowerCase()).filter(Boolean));
  const seenTitle = new Set(existing.map((c) => c.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()));
  const next = [...existing];
  for (const item of incoming) {
    const d = cleanDoi(item.doi)?.toLowerCase();
    const t = item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!t) continue;
    if ((d && seenDoi.has(d)) || seenTitle.has(t)) continue;
    if (d) seenDoi.add(d);
    seenTitle.add(t);
    const num = next.length + 1;
    next.push({
      ...item,
      number: num,
      ama: formatImportedAma({ ...item, number: num }),
    });
  }
  return next;
}

export function parseBibtex(raw: string): Omit<NotebookCitation, 'number' | 'ama'>[] {
  const entries: Omit<NotebookCitation, 'number' | 'ama'>[] = [];
  const blocks = raw.split(/@[a-zA-Z]+\s*\{/).slice(1);
  blocks.forEach((block, idx) => {
    const field = (name: string): string => {
      const m = block.match(new RegExp(`\\b${name}\\s*=\\s*(?:\\{([\\s\\S]*?)\\}|"([^"]*)"|(\\d+))`, 'i'));
      return (m?.[1] || m?.[2] || m?.[3] || '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
    };
    const title = field('title');
    if (!title) return;
    const authors = field('author').replace(/\s+and\s+/gi, ', ') || 'Unknown authors';
    const year = field('year') || 'n.d.';
    const venue = field('journal') || field('booktitle') || 'Journal';
    const doi = cleanDoi(field('doi'));
    const url = field('url') || (doi ? `https://doi.org/${doi}` : undefined);
    entries.push({
      id: `bib-${Date.now()}-${idx}`,
      title,
      authors,
      year,
      venue,
      doi,
      url,
    });
  });
  return entries;
}

export function parseRis(raw: string): Omit<NotebookCitation, 'number' | 'ama'>[] {
  const entries: Omit<NotebookCitation, 'number' | 'ama'>[] = [];
  const records = raw.split(/\r?\nER\s*-\s*/);
  records.forEach((rec, idx) => {
    const lines = rec.split(/\r?\n/);
    const authors: string[] = [];
    let title = '';
    let venue = '';
    let year = '';
    let doi = '';
    let url = '';
    for (const line of lines) {
      const m = line.match(/^([A-Z0-9]{2})\s*-\s*(.+)$/);
      if (!m) continue;
      const [, tag, val] = m;
      const v = val.trim();
      if (tag === 'AU' || tag === 'A1') authors.push(v);
      else if ((tag === 'TI' || tag === 'T1') && !title) title = v;
      else if ((tag === 'JO' || tag === 'JF' || tag === 'T2') && !venue) venue = v;
      else if ((tag === 'PY' || tag === 'Y1') && !year) year = v.slice(0, 4);
      else if (tag === 'DO' && !doi) doi = cleanDoi(v) || '';
      else if (tag === 'UR' && !url) url = v;
    }
    if (!title) return;
    const authorStr =
      authors.length > 0 ? authors.slice(0, 4).join(', ') + (authors.length > 4 ? ', et al.' : '') : 'Unknown authors';
    entries.push({
      id: `ris-${Date.now()}-${idx}`,
      title,
      authors: authorStr,
      year: year || 'n.d.',
      venue: venue || 'Journal',
      doi: doi || undefined,
      url: url || (doi ? `https://doi.org/${doi}` : undefined),
    });
  });
  return entries;
}

export function exportCitationsToBibtex(citations: NotebookCitation[]): string {
  return citations
    .map((c, idx) => {
      const firstWord = (c.authors.split(/[\s,]+/)[0] || 'ref').toLowerCase().replace(/[^a-z0-9]/g, '');
      const key = `${firstWord}${c.year || 'nd'}_${idx + 1}`;
      const lines = [
        `@article{${key},`,
        `  title = {${c.title}},`,
        `  author = {${c.authors}},`,
        `  journal = {${c.venue}},`,
        `  year = {${c.year}},`,
      ];
      if (c.doi) lines.push(`  doi = {${cleanDoi(c.doi)}},`);
      if (c.url) lines.push(`  url = {${c.url}},`);
      lines.push('}');
      return lines.join('\n');
    })
    .join('\n\n');
}

export function exportCitationsToRis(citations: NotebookCitation[]): string {
  return citations
    .map((c) => {
      const lines = ['TY  - JOUR', `TI  - ${c.title}`];
      c.authors
        .split(/,\s*/)
        .filter((a) => a && a.toLowerCase() !== 'et al.' && a.toLowerCase() !== 'et al')
        .forEach((a) => lines.push(`AU  - ${a.trim()}`));
      lines.push(`JO  - ${c.venue}`);
      if (c.year) lines.push(`PY  - ${c.year}`);
      if (c.doi) lines.push(`DO  - ${cleanDoi(c.doi)}`);
      if (c.url) lines.push(`UR  - ${c.url}`);
      lines.push('ER  - ');
      return lines.join('\n');
    })
    .join('\n\n');
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
