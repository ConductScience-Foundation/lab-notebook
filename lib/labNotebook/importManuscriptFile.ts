import {
  buildDocumentFromSeed,
  type DocumentMetaHeader,
  type DocumentMode,
  type NotebookDocument,
  type SectionKey,
} from '@/components/labNotebook/labNotebookData';
import { parseCsvToFigureRows, extractFigureFromText, type NotebookFigure } from '@/components/labNotebook/figureEngine';
import { summarizeMatrixToTable1, type NotebookTable } from '@/components/labNotebook/tableEngine';
import {
  extractEntryBytes,
  parseLabItemZipToDocument,
  readZipEntries,
} from '@/lib/labNotebook/parseLabItemZip';
import {
  detectBehavioralCsvFormat,
  parseBehavioralCsv,
} from '@/lib/labNotebook/behavioralCsvImporter';
import { extractTextFromUploadedSource } from '@/components/labNotebook/pdfExtract';

export type ImportedFileOutcome =
  | { kind: 'document'; doc: NotebookDocument; summary: string }
  | {
      kind: 'dataset';
      table: NotebookTable;
      figure: NotebookFigure | null;
      summary: string;
    };

const HEADING_MAP: Array<{ pattern: RegExp; section: SectionKey }> = [
  { pattern: /^(?:structured\s+)?abstract$|^summary$/i, section: 'abstract' },
  { pattern: /^introduction$|^background(?:\s+and\s+significance)?$|^rationale$/i, section: 'introduction' },
  {
    pattern: /^(?:materials?\s+and\s+)?methods?$|^methodology$|^study\s+design(?:\s+and\s+methods)?$|^experimental\s+procedures?$/i,
    section: 'methods',
  },
  { pattern: /^results?(?:\s+and\s+figures?)?$|^findings$/i, section: 'results' },
  {
    pattern: /^discussion(?:\s+and\s+conclusions?)?$|^conclusions?$|^limitations?(?:\s+and\s+conclusions?)?$/i,
    section: 'discussion',
  },
  { pattern: /^references?(?:\s+(?:and|&)\s+(?:further\s+reading|notes|bibliography))?$|^reference\s+list$|^bibliography$|^works\s+cited$/i, section: 'references' },
];

function classifySectionHeading(rawHeading: string): SectionKey | null {
  const cleaned = rawHeading
    .replace(/^(?:[#*\s]+|(?:[IVX]+|\d+)[.):-]\s+)+/, '')
    .replace(/[:.\s]+$/, '')
    .trim();
  if (!cleaned || cleaned.length > 64) return null;
  for (const rule of HEADING_MAP) {
    if (rule.pattern.test(cleaned)) {
      return rule.section;
    }
  }
  return null;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
}

/**
 * Extracts structured paragraphs and headings from a Word `word/document.xml` string.
 */
export function parseDocxXmlToSections(
  xml: string,
  fallbackTitle: string
): {
  title: string;
  authors: string;
  sections: Record<SectionKey, string>;
  sectionLabels?: Partial<Record<SectionKey, string>>;
  documentMode?: DocumentMode;
} {
  const paragraphs: Array<{ text: string; style: string }> = [];
  const pRe = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let pMatch: RegExpExecArray | null;

  while ((pMatch = pRe.exec(xml)) !== null) {
    const body = pMatch[1];
    const styleMatch = body.match(/<w:pStyle\s+w:val="([^"]+)"/i);
    const style = styleMatch ? styleMatch[1] : '';

    const runChunks: string[] = [];
    const rRe = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g;
    let rMatch: RegExpExecArray | null;
    while ((rMatch = rRe.exec(body)) !== null) {
      const rBody = rMatch[1];
      const tMatches = [...rBody.matchAll(/<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g)];
      if (tMatches.length === 0) {
        if (/<w:tab\b/i.test(rBody)) runChunks.push('\t');
        if (/<w:br\b/i.test(rBody)) runChunks.push('\n');
        continue;
      }
      const txt = decodeXmlEntities(tMatches.map((m) => m[1]).join(''));
      runChunks.push(txt);
    }

    const joined = runChunks.join('').replace(/\s+\n/g, '\n').trim();
    if (joined) {
      paragraphs.push({ text: joined, style });
    }
  }

  return splitParagraphsIntoManuscript(paragraphs, fallbackTitle);
}

function humanizeFrontmatterKey(key: string): string {
  return key
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/** Extract optional YAML frontmatter (`--- ... ---`) into title + flexible metaHeaders. */
export function extractYamlFrontmatter(raw: string): {
  body: string;
  title?: string;
  authors?: string;
  metaHeaders: DocumentMetaHeader[];
} {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { body: normalized, metaHeaders: [] };

  const block = match[1];
  const body = normalized.slice(match[0].length);
  const metaHeaders: DocumentMetaHeader[] = [];
  let title: string | undefined;
  let authors: string | undefined;

  for (const line of block.split('\n')) {
    const kv = line.match(/^\s*([A-Za-z0-9_-]+)\s*:\s*(.+?)\s*$/);
    if (!kv) continue;
    const rawKey = kv[1].trim().toLowerCase();
    const rawVal = kv[2].trim().replace(/^["']|["']$/g, '').trim();
    if (!rawVal) continue;
    if (rawKey === 'title') {
      title = rawVal;
      continue;
    }
    if (rawKey === 'authors' || rawKey === 'author') {
      authors = rawVal;
      continue;
    }
    const urlMatch = rawVal.match(/https?:\/\/[^\s)]+/i);
    metaHeaders.push({
      id: `fm-${rawKey}-${metaHeaders.length + 1}`,
      label: humanizeFrontmatterKey(kv[1]),
      value: rawVal,
      ...(urlMatch ? { url: urlMatch[0] } : {}),
    });
  }

  return { body, title, authors, metaHeaders };
}

const NON_REF_SECTION_SLOTS: SectionKey[] = [
  'abstract',
  'introduction',
  'methods',
  'results',
  'discussion',
];

function splitParagraphsIntoManuscript(
  paragraphs: Array<{ text: string; style?: string }>,
  fallbackTitle: string
): {
  title: string;
  authors: string;
  sections: Record<SectionKey, string>;
  sectionLabels?: Partial<Record<SectionKey, string>>;
  documentMode?: DocumentMode;
} {
  const sections: Record<SectionKey, string[]> = {
    abstract: [],
    introduction: [],
    methods: [],
    results: [],
    discussion: [],
    references: [],
  };
  const customLabels: Partial<Record<SectionKey, string>> = {};

  let title = '';
  let authors = '';
  let currentSection: SectionKey | null = null;
  let usedDynamicProposalSlots = false;
  let nextDynamicSlotIdx = 0;
  const unclaimedOpening: string[] = [];

  // Detect whether the document already uses standard IMRAD top-level sections.
  // When it does, unmatched Heading2/Heading3 items stay ### subsections inside the active IMRAD section.
  const hasStandardImradHeadings = paragraphs.some(({ text, style = '' }) => {
    const sec = classifySectionHeading(text);
    if (!sec || sec === 'references') return false;
    return /^heading\s*[12]|^h[12]$/i.test(style) || text.length <= 56 || /^#{1,3}\s+/.test(text);
  });

  for (let i = 0; i < paragraphs.length; i += 1) {
    const { text, style = '' } = paragraphs[i];
    const isTitleStyle = /title/i.test(style) && !/subtitle/i.test(style);
    const isHeading12Style = /^heading\s*[12]|^h[12]$/i.test(style);

    if (!title && (isTitleStyle || (i === 0 && text.length <= 220 && !classifySectionHeading(text)))) {
      title = text.replace(/^#+\s*/, '').trim();
      continue;
    }

    const matchedSec = classifySectionHeading(text);
    if (matchedSec && (isHeading12Style || text.length <= 56 || /^#{1,3}\s+/.test(text))) {
      currentSection = matchedSec;
      continue;
    }

    // Preserve non-IMRAD top-level proposal/grant headings (e.g., "## 1. Problem...", "## Specific Aims")
    // when the document is not using standard IMRAD top-level sections.
    if (!hasStandardImradHeadings && isHeading12Style && text.length <= 140) {
      usedDynamicProposalSlots = true;
      if (nextDynamicSlotIdx < NON_REF_SECTION_SLOTS.length) {
        const slot = NON_REF_SECTION_SLOTS[nextDynamicSlotIdx];
        nextDynamicSlotIdx += 1;
        currentSection = slot;
        customLabels[slot] = text.replace(/^#+\s*/, '').trim();
        if (unclaimedOpening.length > 0 && slot === 'abstract') {
          sections[slot].push(...unclaimedOpening);
          unclaimedOpening.length = 0;
        }
        continue;
      }
      // Overflow top-level heading folds cleanly as a ### subheading under the last narrative slot
      currentSection = 'discussion';
      sections.discussion.push(`### ${text.replace(/^#+\s*/, '').trim()}`);
      continue;
    }

    // Subheading inside active section (Heading 2/3 in IMRAD manuscripts, or Heading 3 in proposals)
    if (currentSection && /^heading\s*[23]|^h[23]$/i.test(style) && text.length <= 140) {
      sections[currentSection].push(`### ${text}`);
      continue;
    }

    // Heuristic author line right below title before first heading
    if (!currentSection && !authors && unclaimedOpening.length === 0 && text.length <= 180 && /,/.test(text) && !/\.\s/.test(text)) {
      authors = text;
      continue;
    }

    if (currentSection) {
      sections[currentSection].push(text);
    } else {
      unclaimedOpening.push(text);
    }
  }

  // If no explicit section headings existed, place opening paragraphs cleanly into Introduction (or Abstract + Introduction)
  if (unclaimedOpening.length > 0) {
    const firstOpeningWords = unclaimedOpening[0].split(/\s+/).filter(Boolean).length;
    if (!sections.abstract.length && unclaimedOpening.length >= 2 && firstOpeningWords >= 35 && firstOpeningWords <= 320) {
      sections.abstract.push(unclaimedOpening[0]);
      sections.introduction.push(...unclaimedOpening.slice(1));
    } else {
      sections.introduction.push(...unclaimedOpening);
    }
  }

  return {
    title: title || fallbackTitle,
    authors,
    sections: {
      abstract: sections.abstract.join('\n\n'),
      introduction: sections.introduction.join('\n\n'),
      methods: sections.methods.join('\n\n'),
      results: sections.results.join('\n\n'),
      discussion: sections.discussion.join('\n\n'),
      references: sections.references.join('\n'),
    },
    ...(Object.keys(customLabels).length > 0 ? { sectionLabels: customLabels } : {}),
    ...(usedDynamicProposalSlots ? { documentMode: 'proposal' as DocumentMode } : {}),
  };
}

/**
 * Parses extracted PDF manuscript text into structured sections, stripping common
 * running draft/confidential headers and standalone page numbers while recognizing
 * standard IMRaD headings, custom essay subheadings, and numbered reference lists.
 */
export function parsePdfTextToSections(rawText: string, fallbackTitle: string) {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/^©[^\n]*(?:draft|confidential|not\s+for\s+circulation)[^\n]*$/gim, '')
    .replace(/^\s*(?:page\s+\d+(?:\s+of\s+\d+)?|\d{1,3})\s*$/gim, '');

  const rawLines = cleaned.split('\n').map((l) => l.trim());
  const paragraphs: Array<{ text: string; style?: string }> = [];
  let buf: string[] = [];
  let inRefs = false;

  const flush = () => {
    if (buf.length > 0) {
      paragraphs.push({ text: buf.join(' ').replace(/\s+/g, ' ').trim() });
      buf = [];
    }
  };

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (!line) {
      flush();
      continue;
    }

    // First meaningful short line becomes Title
    if (paragraphs.length === 0 && buf.length === 0 && line.length <= 180) {
      paragraphs.push({ text: line, style: 'Title' });
      continue;
    }

    const matchedSec = classifySectionHeading(line);
    if (matchedSec && line.length <= 72) {
      flush();
      if (matchedSec === 'references') inRefs = true;
      paragraphs.push({ text: line, style: 'Heading1' });
      continue;
    }

    if (inRefs) {
      if (/^\d+\.\s+\S/.test(line) || /^(?:Acknowledgment|Acknowledgement|Funding|Conflict|Declaration)/i.test(line)) {
        flush();
        buf.push(line);
      } else {
        buf.push(line);
      }
      continue;
    }

    // Detect standalone non-IMRaD essay/section subheadings (short, no ending period, Title/Sentence case)
    const prevEndedCleanly = buf.length === 0 || /[.!?:”"]$/.test(buf[buf.length - 1]);
    const isLikelySubheading =
      prevEndedCleanly &&
      line.length >= 6 &&
      line.length <= 78 &&
      !/[.!]$/.test(line) &&
      !/^(?:Figure|Table)\s+\d+/i.test(line) &&
      !/^["“]/.test(line) &&
      /^[A-Z]/.test(line) &&
      line.split(/\s+/).length <= 10 &&
      (i + 1 >= rawLines.length || rawLines[i + 1].length > 35 || rawLines[i + 1] === '');

    if (isLikelySubheading && buf.length === 0) {
      paragraphs.push({ text: line, style: 'Heading2' });
      continue;
    }

    buf.push(line);
    // Start a new paragraph after sentence-ending lines that are notably shorter than wrapped body lines
    if (/[.!?”"]$/.test(line) && line.length < 76) {
      flush();
    }
  }
  flush();

  return splitParagraphsIntoManuscript(paragraphs, fallbackTitle);
}

const SEARCH_STOP_WORDS = new Set([
  'what', 'when', 'where', 'which', 'while', 'about', 'after', 'before', 'their', 'there', 'these', 'those',
  'through', 'under', 'between', 'within', 'without', 'using', 'based', 'study', 'analysis', 'review', 'approach',
  'have', 'with', 'from', 'that', 'this', 'into', 'over', 'more', 'most', 'some', 'such', 'than', 'then', 'they',
  'them', 'were', 'been', 'will', 'would', 'could', 'should', 'does', 'doing', 'make', 'making', 'also', 'other',
  'many', 'much', 'very', 'just', 'like', 'only', 'both', 'each', 'even', 'here', 'your', 'ours', 'into', 'onto',
]);

/**
 * Derives a focused PubMed/Library search query from an imported manuscript.
 * Keeps concise descriptive clinical titles intact, but extracts key biomedical/domain
 * terms from conversational or question-style titles (e.g. "What Do Refrigerators Have To Do With It?").
 */
export function deriveSearchKeywordsFromManuscript(title: string, bodyText: string): string {
  const cleanTitle = (title || '').trim();
  const titleWords = cleanTitle
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !SEARCH_STOP_WORDS.has(w));

  const looksConversational = /\?$|^(?:what|why|how)\s+(?:do|does|did|is|are)\b/i.test(cleanTitle) || titleWords.length <= 2;
  if (!looksConversational && cleanTitle && cleanTitle !== 'Untitled Research Manuscript') {
    return cleanTitle;
  }

  const domainTerms = [
    'emergency medicine',
    'critical care',
    'health systems resilience',
    'cognitive bias',
    'clinical decision',
    'patient safety',
    'quality improvement',
    'digital health',
    'clinical ai',
    'public health',
    'health equity',
    'medical education',
    'pandemic',
    'telemedicine',
    'diagnostic',
    'cardiovascular',
    'mental health',
    'resilience',
    'healthcare',
  ];
  const lowBody = (bodyText || '').slice(0, 6000).toLowerCase();
  const matched = domainTerms.filter((term) => lowBody.includes(term)).slice(0, 4);
  if (matched.length >= 2) {
    return matched.join(' ');
  }
  return cleanTitle || 'clinical medicine research';
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Parses Markdown or plain-text drafts into structured manuscript or proposal sections,
 * automatically converting YAML frontmatter into flexible metaHeaders.
 */
export function parseMarkdownOrTextToSections(raw: string, fallbackTitle: string) {
  const fm = extractYamlFrontmatter(raw);
  const lines = fm.body.split('\n');
  const paragraphs: Array<{ text: string; style?: string }> = [];
  let buf: string[] = [];

  const flush = () => {
    if (buf.length > 0) {
      paragraphs.push({ text: buf.join('\n').trim() });
      buf = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{1,3}\s+\S/.test(trimmed)) {
      flush();
      const level = (trimmed.match(/^#+/) || ['#'])[0].length;
      const clean = trimmed.replace(/^#+\s*/, '').trim();
      paragraphs.push({
        text: clean,
        style: level === 1 && paragraphs.length === 0 ? 'Title' : `Heading${level}`,
      });
    } else if (!trimmed) {
      flush();
    } else {
      buf.push(trimmed);
    }
  }
  flush();

  const parsed = splitParagraphsIntoManuscript(paragraphs, fm.title || fallbackTitle);
  return {
    ...parsed,
    title: fm.title || parsed.title,
    authors: fm.authors || parsed.authors,
    metaHeaders: fm.metaHeaders,
    documentMode:
      parsed.documentMode || (fm.metaHeaders.length > 0 ? ('proposal' as DocumentMode) : undefined),
  };
}

/**
 * Parses LaTeX (.tex) manuscripts while preserving inline `$...$` and display `$$...$$` math.
 */
export function parseLatexToSections(raw: string, fallbackTitle: string) {
  let text = raw.replace(/\r\n/g, '\n');
  // Strip LaTeX comments (ignoring escaped \%)
  text = text.replace(/(^|[^\\])%.*$/gm, '$1');

  const titleMatch = text.match(/\\title(?:\[[^\]]*\])?\{([\s\S]*?)\}/);
  const authorMatch = text.match(/\\author(?:\[[^\]]*\])?\{([\s\S]*?)\}/);
  const abstractMatch = text.match(/\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/);

  const cleanTexInline = (s: string) =>
    s
      .replace(/\\textbf\{([^{}]*)\}/g, '**$1**')
      .replace(/\\textit\{([^{}]*)\}/g, '*$1*')
      .replace(/\\emph\{([^{}]*)\}/g, '*$1*')
      .replace(/\\cite\{([^{}]*)\}/g, '[$1]')
      .replace(/\\\\/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const extractedTitle = titleMatch ? cleanTexInline(titleMatch[1]) : fallbackTitle;
  const extractedAuthors = authorMatch
    ? cleanTexInline(authorMatch[1].replace(/\s*\\and\b\s*/g, ', '))
    : '';

  const docBodyMatch = text.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  let body = docBodyMatch ? docBodyMatch[1] : text;
  body = body
    .replace(/\\maketitle\b/g, '')
    .replace(/\\begin\{abstract\}[\s\S]*?\\end\{abstract\}/g, '');

  // Convert \subsection{X} into ### X and \section{X} into Markdown H2 lines
  body = body
    .replace(/\\section\*?(?:\[[^\]]*\])?\{([^{}]*)\}/g, '\n\n## $1\n\n')
    .replace(/\\subsection\*?(?:\[[^\]]*\])?\{([^{}]*)\}/g, '\n\n### $1\n\n')
    .replace(/\\begin\{equation\*?\}([\s\S]*?)\\end\{equation\*?\}/g, (_, eq) => `\n\n$$${eq.trim()}$$\n\n`)
    .replace(/\\textbf\{([^{}]*)\}/g, '**$1**')
    .replace(/\\textit\{([^{}]*)\}/g, '*$1*')
    .replace(/\\emph\{([^{}]*)\}/g, '*$1*')
    .replace(/\\cite\{([^{}]*)\}/g, '[$1]');

  const parsed = parseMarkdownOrTextToSections(body, extractedTitle);
  if (abstractMatch && !parsed.sections.abstract) {
    parsed.sections.abstract = abstractMatch[1].trim();
  }
  if (extractedAuthors && !parsed.authors) {
    parsed.authors = extractedAuthors;
  }
  parsed.title = extractedTitle || parsed.title;
  return parsed;
}

function parseDelimitedTextToMatrix(raw: string, delimiter: string): string[][] {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.slice(0, 500).map((line) => {
    const cells: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  });
}

export async function importUniversalManuscriptFile(
  file: File,
  opts?: { defaultAuthor?: string; isSignedIn?: boolean }
): Promise<ImportedFileOutcome> {
  const name = file.name || 'Imported Draft';
  const lower = name.toLowerCase();
  const stem = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Imported Manuscript';

  if (lower.endsWith('.labitem.zip')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = await parseLabItemZipToDocument(bytes, opts);
    return { kind: 'document', doc, summary: `Imported ConductScience archive: ${doc.title}` };
  }

  if (lower.endsWith('.docx') || lower.endsWith('.zip')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const entries = readZipEntries(bytes);
    if (entries.has('item.json')) {
      const doc = await parseLabItemZipToDocument(bytes, opts);
      return { kind: 'document', doc, summary: `Imported ConductScience archive: ${doc.title}` };
    }
    const wordDoc = entries.get('word/document.xml');
    if (!wordDoc) {
      throw new Error('Selected archive does not contain a Word document (word/document.xml) or ConductScience item.json.');
    }
    const xml = new TextDecoder('utf-8').decode(await extractEntryBytes(wordDoc));
    const parsed = parseDocxXmlToSections(xml, stem);
    const doc = buildDocumentFromSeed({
      source: 'blank',
      posterCode: '',
      title: parsed.title,
      track: 'Imported Word Manuscript',
      authors: parsed.authors || opts?.defaultAuthor || '',
      school: '',
      checklistName: 'STROBE',
      checklistFocus: [],
      journalSlug: 'conductscience-journal',
      doi: '',
      claimToken: '',
      background: parsed.sections.introduction,
      methods: parsed.sections.methods,
      results: parsed.sections.results,
      conclusions: parsed.sections.discussion,
      structuredAbstract: parsed.sections.abstract,
      question: '',
      specialty: '',
      datasetName: name,
      isSignedIn: Boolean(opts?.isSignedIn),
    });
    if (parsed.sections.references) {
      doc.sections.references = parsed.sections.references;
    }
    if (parsed.sectionLabels) {
      doc.sectionLabels = parsed.sectionLabels;
    }
    if (parsed.documentMode) {
      doc.documentMode = parsed.documentMode;
    }
    doc.format = 'original-research';
    doc.writerPieceType = 'original-research';
    return {
      kind: 'document',
      doc,
      summary: `Imported Word manuscript "${doc.title}" into structured sections.`,
    };
  }

  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    const raw = await file.text();
    const detectedBehavioral = detectBehavioralCsvFormat(raw);
    if (detectedBehavioral !== 'unknown') {
      const parsedBehavioral = parseBehavioralCsv(raw, name);
      return {
        kind: 'dataset',
        table: parsedBehavioral.table,
        figure: parsedBehavioral.figure,
        summary: `Auto-detected ${parsedBehavioral.formatLabel} export (${name}) and imported normalized summary into Table 1 and Figure Studio.`,
      };
    }
    const delim = lower.endsWith('.tsv') ? '\t' : ',';
    const matrix = parseDelimitedTextToMatrix(raw, delim);
    if (matrix.length < 2) {
      throw new Error('CSV/TSV dataset needs a header row plus at least one data row.');
    }
    const table = summarizeMatrixToTable1(matrix[0], matrix.slice(1), stem, 1);
    table.title = `Table 1. ${stem} Summary`;
    const figRows = parseCsvToFigureRows(raw);
    let figure: NotebookFigure | null = null;
    if (figRows.length >= 2) {
      figure = {
        ...extractFigureFromText({
          title: stem,
          abstractText: '',
          resultsText: '',
          checklistName: 'STROBE',
          preferredKind: 'bar',
          figureNumber: 1,
        }),
        title: `Figure 1. ${stem}`,
        rows: figRows,
      };
    }
    return {
      kind: 'dataset',
      table,
      figure,
      summary: `Imported ${matrix.length - 1} rows from ${name} into Table 1${figure ? ' and Figure Studio' : ''}.`,
    };
  }

  if (lower.endsWith('.tex') || lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt')) {
    const raw = await file.text();
    const parsed = lower.endsWith('.tex')
      ? parseLatexToSections(raw, stem)
      : parseMarkdownOrTextToSections(raw, stem);
    const doc = buildDocumentFromSeed({
      source: 'blank',
      posterCode: '',
      title: parsed.title,
      track: lower.endsWith('.tex') ? 'Imported LaTeX Manuscript' : 'Imported Draft',
      authors: parsed.authors || opts?.defaultAuthor || '',
      school: '',
      checklistName: 'STROBE',
      checklistFocus: [],
      journalSlug: 'conductscience-journal',
      doi: '',
      claimToken: '',
      background: parsed.sections.introduction,
      methods: parsed.sections.methods,
      results: parsed.sections.results,
      conclusions: parsed.sections.discussion,
      structuredAbstract: parsed.sections.abstract,
      question: '',
      specialty: '',
      datasetName: name,
      isSignedIn: Boolean(opts?.isSignedIn),
    });
    if (parsed.sections.references) {
      doc.sections.references = parsed.sections.references;
    }
    if (parsed.sectionLabels) {
      doc.sectionLabels = parsed.sectionLabels;
    }
    if ('metaHeaders' in parsed && Array.isArray(parsed.metaHeaders) && parsed.metaHeaders.length > 0) {
      doc.metaHeaders = parsed.metaHeaders;
    }
    if (parsed.documentMode) {
      doc.documentMode = parsed.documentMode;
    }
    doc.format = 'original-research';
    doc.writerPieceType = 'original-research';
    return {
      kind: 'document',
      doc,
      summary:
        parsed.documentMode === 'proposal'
          ? `Imported "${doc.title}" from ${name} in Proposal mode with ${
              'metaHeaders' in parsed && Array.isArray(parsed.metaHeaders) ? parsed.metaHeaders.length : 0
            } metaheaders.`
          : `Imported "${doc.title}" from ${name} into structured sections.`,
    };
  }

  if (lower.endsWith('.pdf')) {
    let extractedText = '';
    let pageCount = 0;
    let serverError = '';
    try {
      const buf = await file.arrayBuffer();
      const dataBase64 = arrayBufferToBase64(buf);
      const res = await fetch('/api/lab-notebook/import-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: name, dataBase64 }),
      });
      if (res.ok) {
        const payload = (await res.json()) as { text?: string; numpages?: number };
        extractedText = String(payload.text || '').trim();
        pageCount = Number(payload.numpages || 0);
      } else {
        try {
          const errPayload = (await res.json()) as {
            error?: string | { message?: string };
            message?: string;
          };
          serverError =
            (typeof errPayload.error === 'string'
              ? errPayload.error
              : errPayload.error?.message) ||
            errPayload.message ||
            `HTTP ${res.status}`;
        } catch {
          serverError = `HTTP ${res.status}`;
        }
      }
    } catch (err) {
      serverError = err instanceof Error ? err.message : 'PDF extraction service unreachable';
    }
    if (!extractedText) {
      throw new Error(
        serverError
          ? `Could not import PDF "${name}": ${serverError}. If this PDF is a scanned image, save or export it as Word (.docx) and import again.`
          : `Could not extract selectable text from "${name}". If this PDF is a scanned image, save or export it as Word (.docx) and import again.`
      );
    }
    const parsed = parsePdfTextToSections(extractedText, stem);
    const doc = buildDocumentFromSeed({
      source: 'blank',
      posterCode: '',
      title: parsed.title,
      track: 'Imported PDF Manuscript',
      authors: parsed.authors || opts?.defaultAuthor || '',
      school: '',
      checklistName: 'STROBE',
      checklistFocus: [],
      journalSlug: 'conductscience-journal',
      doi: '',
      claimToken: '',
      background: parsed.sections.introduction,
      methods: parsed.sections.methods,
      results: parsed.sections.results,
      conclusions: parsed.sections.discussion,
      structuredAbstract: parsed.sections.abstract,
      question: '',
      specialty: '',
      datasetName: name,
      isSignedIn: Boolean(opts?.isSignedIn),
    });
    if (parsed.sections.references) {
      doc.sections.references = parsed.sections.references;
    }
    if (parsed.sectionLabels) {
      doc.sectionLabels = parsed.sectionLabels;
    }
    if (parsed.documentMode) {
      doc.documentMode = parsed.documentMode;
    }
    doc.format = 'original-research';
    doc.writerPieceType = 'original-research';
    return {
      kind: 'document',
      doc,
      summary: `Imported PDF manuscript "${doc.title}"${pageCount > 0 ? ` (${pageCount} pages)` : ''} into structured sections.`,
    };
  }

  throw new Error('Supported files: PDF (.pdf), Word (.docx), Markdown (.md), LaTeX (.tex), Plain Text (.txt), Dataset (.csv/.tsv), or ConductScience (.labitem.zip).');
}
