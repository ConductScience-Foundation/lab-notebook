/**
 * Helpers for ConductScience Lab Notebook Editor UX:
 * - Structured author tabs with per-author affiliations (synced with legacy strings)
 * - Smart inline citation range parser ([1,2], [13-15,22] -> [1, 2], [13, 14, 15, 22])
 * - Lightweight publication-grade mathematical equation extractor & structured formatter
 */

export interface AuthorEntry {
  id: string;
  name: string;
  affiliation: string;
  email?: string;
}

const INLINE_EMAIL_RE = /<([^<>\s]+@[^<>\s]+\.[^<>\s]+)>|\(([^()\s]+@[^()\s]+\.[^()\s]+)\)/;

export function parseAuthorEntries(authorsStr: string, fallbackAffiliation = ''): AuthorEntry[] {
  const parts = String(authorsStr || '')
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return [];
  const affParts = String(fallbackAffiliation || '')
    .split(/\s*[·;|]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.map((raw, idx) => {
    const emailMatch = raw.match(INLINE_EMAIL_RE);
    const email = (emailMatch?.[1] || emailMatch?.[2] || '').trim().toLowerCase();
    const name = emailMatch ? raw.replace(emailMatch[0], '').trim() : raw;
    return {
      id: `auth-${idx + 1}`,
      name,
      affiliation: affParts[idx] || affParts[0] || '',
      ...(email ? { email } : {}),
    };
  });
}

export function formatAuthorsSummary(entries: AuthorEntry[]): { authors: string; school: string } {
  const clean = entries.filter((e) => e.name.trim());
  const authors = clean.map((e) => e.name.trim()).join('; ');
  const uniqueAffs: string[] = [];
  for (const e of clean) {
    const a = e.affiliation.trim();
    if (a && !uniqueAffs.includes(a)) uniqueAffs.push(a);
  }
  return {
    authors,
    school: uniqueAffs.join(' · '),
  };
}

export function getAffiliationIndexMap(entries: AuthorEntry[]): {
  affiliations: string[];
  indexByAuthorId: Record<string, number | null>;
} {
  const affiliations: string[] = [];
  const indexByAuthorId: Record<string, number | null> = {};
  for (const entry of entries) {
    const aff = entry.affiliation.trim();
    if (!aff) {
      indexByAuthorId[entry.id] = null;
      continue;
    }
    let idx = affiliations.indexOf(aff);
    if (idx === -1) {
      affiliations.push(aff);
      idx = affiliations.length - 1;
    }
    indexByAuthorId[entry.id] = idx + 1;
  }
  return { affiliations, indexByAuthorId };
}

export type InlineCitationSegment =
  | { kind: 'text'; value: string }
  | { kind: 'cite'; raw: string; numbers: number[] };

const CITATION_BRACKET_RE = /\[([0-9,\s\-–]+)\]/g;

/** Expand a bracket body like "13-15, 22" into ordered unique citation numbers [13, 14, 15, 22]. */
export function expandCitationBracketBody(body: string): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (const token of String(body || '').split(',')) {
    const cleaned = token.trim();
    if (!cleaned) continue;
    const range = cleaned.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start <= 30) {
        for (let n = start; n <= end; n += 1) {
          if (n >= 1 && n <= 999 && !seen.has(n)) {
            seen.add(n);
            out.push(n);
          }
        }
      }
    } else if (/^\d+$/.test(cleaned)) {
      const n = Number(cleaned);
      if (n >= 1 && n <= 999 && !seen.has(n)) {
        seen.add(n);
        out.push(n);
      }
    }
  }
  return out;
}

/** Split prose into plain text and interactive inline citation tokens ([1], [1,10], [13-15,22]). */
export function tokenizeInlineCitations(text: string): InlineCitationSegment[] {
  const src = String(text || '');
  if (!src) return [];
  const segments: InlineCitationSegment[] = [];
  const re = new RegExp(CITATION_BRACKET_RE.source, 'g');
  let lastIndex = 0;
  let match: RegExpExecArray | null = re.exec(src);
  while (match) {
    const nums = expandCitationBracketBody(match[1]);
    if (nums.length > 0) {
      if (match.index > lastIndex) {
        segments.push({ kind: 'text', value: src.slice(lastIndex, match.index) });
      }
      segments.push({ kind: 'cite', raw: match[0], numbers: nums });
      lastIndex = match.index + match[0].length;
    }
    match = re.exec(src);
  }
  if (lastIndex < src.length) {
    segments.push({ kind: 'text', value: src.slice(lastIndex) });
  }
  return segments;
}

/** Detect if a textarea caret sits inside or right next to an inline citation token like [13-15,22]. */
export function findCitationsAtCursor(
  text: string,
  cursorPos: number
): { numbers: number[]; raw: string; start: number; end: number } | null {
  const src = String(text || '');
  if (!src || cursorPos < 0) return null;
  const re = new RegExp(CITATION_BRACKET_RE.source, 'g');
  let match: RegExpExecArray | null = re.exec(src);
  while (match) {
    const start = match.index;
    const end = start + match[0].length;
    if (cursorPos >= start && cursorPos <= end) {
      const numbers = expandCitationBracketBody(match[1]);
      if (numbers.length > 0) {
        return { numbers, raw: match[0], start, end };
      }
    }
    match = re.exec(src);
  }
  return null;
}

/** Find the first bracket span in text containing citation number `targetNum`. */
export function findCitationOccurrence(
  text: string,
  targetNum: number
): { start: number; end: number } | null {
  const src = String(text || '');
  const re = new RegExp(CITATION_BRACKET_RE.source, 'g');
  let match: RegExpExecArray | null = re.exec(src);
  while (match) {
    const numbers = expandCitationBracketBody(match[1]);
    if (numbers.includes(targetNum)) {
      return { start: match.index, end: match.index + match[0].length };
    }
    match = re.exec(src);
  }
  return null;
}

/** Extract sorted unique citation numbers referenced via [n], [n,m], or [n-m] in text. */
export function extractSectionCitationNumbers(text: string): number[] {
  const found = new Set<number>();
  const re = new RegExp(CITATION_BRACKET_RE.source, 'g');
  let m: RegExpExecArray | null = re.exec(text || '');
  while (m) {
    for (const n of expandCitationBracketBody(m[1])) {
      found.add(n);
    }
    m = re.exec(text || '');
  }
  return Array.from(found).sort((a, b) => a - b);
}

/** Parse numbered lines from the References section text as fallback metadata for inline citations. */
export function parseReferenceLines(referencesText: string): Record<number, { raw: string; doi?: string; url?: string }> {
  const map: Record<number, { raw: string; doi?: string; url?: string }> = {};
  for (const line of String(referencesText || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    const match = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (!match) continue;
    const num = Number(match[1]);
    const raw = match[2].trim();
    const doiMatch = raw.match(/\b(10\.\d{4,9}\/[^\s,;)]+)/i);
    const urlMatch = raw.match(/(https?:\/\/[^\s,;)]+)/i);
    const doi = doiMatch ? doiMatch[1].replace(/\.$/, '') : undefined;
    const url = urlMatch ? urlMatch[1].replace(/\.$/, '') : doi ? `https://doi.org/${doi}` : undefined;
    map[num] = { raw, doi, url };
  }
  return map;
}

/** Short label for a citation pill, e.g. "Elstein 1978". */
export function shortCitationLabel(authors: string, year: string, fallbackRaw?: string): string {
  const firstAuthor = (authors || fallbackRaw || '').split(/[,;]/)[0]?.trim() || '';
  const surname = firstAuthor.split(/\s+/)[0]?.replace(/[^A-Za-z0-9'-]/g, '') || '';
  const yr = (year || (fallbackRaw?.match(/\b(19|20)\d{2}\b/)?.[0] ?? '')).trim();
  if (surname && yr) return `${surname} ${yr}`;
  if (surname) return surname;
  return yr || '';
}

export interface FormattedEquation {
  id: string;
  label: string;
  displayText: string;
}

export type MathToken =
  | { kind: 'text'; value: string }
  | { kind: 'sub'; value: string }
  | { kind: 'sup'; value: string };

export type RichInlineToken =
  | { kind: 'text'; value: string }
  | { kind: 'code'; value: string }
  | { kind: 'link'; label: string; href: string }
  | { kind: 'strong'; value: string; children?: RichInlineToken[] }
  | { kind: 'em'; value: string; children?: RichInlineToken[] }
  | { kind: 'sub'; value: string }
  | { kind: 'sup'; value: string }
  | { kind: 'cite'; raw: string; numbers: number[] }
  | { kind: 'figref'; raw: string; figureNumber: number; panelLetter?: string };

export type ManuscriptBlock =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'list'; items: string[] }
  | { kind: 'orderedList'; items: string[]; start: number }
  | { kind: 'figureCallout'; label: string; filename?: string; caption: string }
  | { kind: 'hr' }
  | { kind: 'paragraph'; text: string };

const EQUATION_CANDIDATE_RE =
  /(?:d(?:_?FR|ꜰʀ)\([^)]+\)\s*=\s*[^.;\n]+|I\(Y;\s*[^)]+\)\s*=\s*[^.;\n]+|LR\([^)]+\)\s*=\s*[^.;\n]+|r(?:_?rob|ᵣₒb)\([^)]+\)\s*=\s*[^.;\n]+|(?:tau|τ)\s*=\s*[^.;,\n]+|L_?path\s*=\s*[^.;,\n]+|d_?net\s*=\s*[^.;,\n]+|ΔH\s*=\s*[^.;,\n]+|D_?KL\([^)]+\)\s*=\s*[^.;\n]+)/gi;

export function prettifyMathExpression(raw: string): string {
  return raw
    .replace(/\bP\s*=\s*<\s*/g, 'P < ')
    .replace(/\bP\s*=\s*>\s*/g, 'P > ')
    .replace(/\bp\s*=\s*<\s*/g, 'p < ')
    .replace(/\bp\s*=\s*>\s*/g, 'p > ')
    .replace(/sum_\{t=1\}\^T/g, '∑_{t=1}^{T}')
    .replace(/sum_k/g, '∑_{k}')
    .replace(/sum_t/g, '∑_{t}')
    .replace(/sqrt\(([^)]+)\)/g, '√($1)')
    .replace(/partial\s+C_\{a\*\}/g, '∂C_{a*}')
    .replace(/S_\+\^\{?K-1\}?/g, 'S_{+}^{K−1}')
    .replace(/S_\+\^2/g, 'S_{+}^{2}')
    .replace(/\bchi\^\{?2\}?\b/gi, 'χ^{2}')
    .replace(/χ\^2/g, 'χ^{2}')
    .replace(/\bchi2\b/gi, 'χ^{2}')
    .replace(/\bR\^\{?2\}?\b/g, 'R^{2}')
    .replace(/\br\^\{?2\}?\b/g, 'r^{2}')
    .replace(/\bDelta\s+([A-Za-z])/g, 'Δ$1')
    .replace(/\btau\b/g, 'τ')
    .replace(/\brho\b/g, 'ρ')
    .replace(/\+\/-|\+-/g, '±')
    .replace(/>=/g, '≥')
    .replace(/<=/g, '≤')
    .replace(/!=/g, '≠')
    .replace(/10\^\s*\{?\s*[-−](\d+)\s*\}?/g, '10^{−$1}')
    .replace(/10\^\s*\{?\s*(\d+)\s*\}?/g, '10^{$1}')
    .replace(/(\d|\))\s+\*\s+(\d|\()/g, '$1 · $2')
    .replace(/[ \t]{2,}/g, ' ');
}

/** Tokenize a math string with _{sub}, ^{sup}, _token, ^token into structured renderable spans. */
export function tokenizeMathExpression(expr: string): MathToken[] {
  const tokens: MathToken[] = [];
  const pattern =
    /_\{([^}]+)\}|\^\{([^}]+)\}|(?<![A-Za-z0-9_/])(S)(50|80|90)\b|(?<![A-Za-z0-9_/])([A-Za-z]|χ|Δ|∑|∂)_(net|path|FR|rob|KL|obs|exp|max|min|eff|tot|0|1|2|t|k|i|j)\b|\^([−-]?\d+)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null = pattern.exec(expr);
  while (m) {
    if (m.index > lastIndex) {
      tokens.push({ kind: 'text', value: expr.slice(lastIndex, m.index) });
    }
    if (m[1] !== undefined) {
      tokens.push({ kind: 'sub', value: m[1] });
    } else if (m[2] !== undefined) {
      tokens.push({ kind: 'sup', value: m[2] });
    } else if (m[3] !== undefined && m[4] !== undefined) {
      tokens.push({ kind: 'text', value: m[3] });
      tokens.push({ kind: 'sub', value: m[4] });
    } else if (m[5] !== undefined && m[6] !== undefined) {
      tokens.push({ kind: 'text', value: m[5] });
      tokens.push({ kind: 'sub', value: m[6] });
    } else if (m[7] !== undefined) {
      tokens.push({ kind: 'sup', value: m[7].replace(/^-/, '−') });
    }
    lastIndex = pattern.lastIndex;
    m = pattern.exec(expr);
  }
  if (lastIndex < expr.length) {
    tokens.push({ kind: 'text', value: expr.slice(lastIndex) });
  }
  return tokens;
}

const INLINE_FIG_REF_RE = /\b(Figs?\.\s*|Figure\s+)(\d+)([a-z])?\b/g;

function pushMathAndFigRefs(text: string, out: RichInlineToken[]): void {
  const re = new RegExp(INLINE_FIG_REF_RE.source, 'g');
  let last = 0;
  let m: RegExpExecArray | null = re.exec(text);
  while (m) {
    if (m.index > last) {
      for (const tok of tokenizeMathExpression(text.slice(last, m.index))) {
        out.push(tok);
      }
    }
    const figNum = Number(m[2]);
    const panelLetter = m[3] ? m[3].toLowerCase() : undefined;
    out.push({
      kind: 'figref',
      raw: m[0],
      figureNumber: figNum,
      panelLetter,
    });
    last = re.lastIndex;
    m = re.exec(text);
  }
  if (last < text.length) {
    for (const tok of tokenizeMathExpression(text.slice(last))) {
      out.push(tok);
    }
  }
}

const SAFE_URL_RE = /^https?:\/\/[^\s<>()]+$/i;

function trimUrlTrailingPunct(rawUrl: string): { href: string; trailing: string } {
  let href = rawUrl;
  let trailing = '';
  while (href.length > 0 && /[.,;:!?)]$/.test(href)) {
    const ch = href[href.length - 1];
    if (ch === ')') {
      const openCount = (href.match(/\(/g) || []).length;
      const closeCount = (href.match(/\)/g) || []).length;
      if (closeCount <= openCount) break;
    }
    trailing = ch + trailing;
    href = href.slice(0, -1);
  }
  return { href, trailing };
}

function tokenizeProtectedInline(raw: string, allowEmphasis: boolean): RichInlineToken[] {
  const out: RichInlineToken[] = [];
  // Split out inline code (`...`), markdown links ([label](url)), and bare http(s) URLs first
  // so math/emphasis parsers never corrupt code spans or URLs.
  const protectedRe = /`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>)\]]+)/g;
  let last = 0;
  let m: RegExpExecArray | null = protectedRe.exec(raw);

  const pushPlain = (chunk: string) => {
    if (!chunk) return;
    if (!allowEmphasis) {
      const citeSegs = tokenizeInlineCitations(chunk);
      for (const seg of citeSegs) {
        if (seg.kind === 'cite') {
          out.push(seg);
        } else {
          pushMathAndFigRefs(prettifyMathExpression(seg.value), out);
        }
      }
      return;
    }
    const citeSegments = tokenizeInlineCitations(chunk);
    for (const seg of citeSegments) {
      if (seg.kind === 'cite') {
        out.push(seg);
        continue;
      }
      const pretty = prettifyMathExpression(seg.value);
      pushMathAndFigRefs(pretty, out);
    }
  };

  while (m) {
    if (m.index > last) {
      pushPlain(raw.slice(last, m.index));
    }
    if (m[1] !== undefined) {
      out.push({ kind: 'code', value: m[1] });
    } else if (m[2] !== undefined && m[3] !== undefined && SAFE_URL_RE.test(m[3])) {
      out.push({ kind: 'link', label: m[2], href: m[3] });
    } else if (m[4] !== undefined) {
      const { href, trailing } = trimUrlTrailingPunct(m[4]);
      if (SAFE_URL_RE.test(href)) {
        out.push({ kind: 'link', label: href, href });
        if (trailing) pushPlain(trailing);
      } else {
        pushPlain(m[4]);
      }
    }
    last = protectedRe.lastIndex;
    m = protectedRe.exec(raw);
  }
  if (last < raw.length) {
    pushPlain(raw.slice(last));
  }
  return out;
}

/**
 * Tokenize scientific prose with inline code (`...`), links ([text](url) and bare https://...),
 * inline citations [1, 10], clickable Fig. 1a refs, **bold** (including nested code/links/math),
 * *italic*, and math sub/superscripts.
 */
export function tokenizeRichScientificText(raw: string): RichInlineToken[] {
  const src = String(raw || '');
  if (!src) return [];
  const out: RichInlineToken[] = [];
  // Match inline code, markdown links, bare URLs, **bold**, or *italic* in one ordered pass so
  // emphasis markers inside code spans or URLs are never misinterpreted.
  const tokenRe =
    /`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>)\]]+)|\*\*([^*\n]+(?:\*(?!\*)[^*\n]+)*)\*\*|(?<![A-Za-z0-9*])\*([^*\n]+)\*(?!\*)/g;
  let last = 0;
  let m: RegExpExecArray | null = tokenRe.exec(src);
  while (m) {
    if (m.index > last) {
      out.push(...tokenizeProtectedInline(src.slice(last, m.index), true));
    }
    if (m[1] !== undefined) {
      out.push({ kind: 'code', value: m[1] });
    } else if (m[2] !== undefined && m[3] !== undefined && SAFE_URL_RE.test(m[3])) {
      out.push({ kind: 'link', label: m[2], href: m[3] });
    } else if (m[4] !== undefined) {
      const { href, trailing } = trimUrlTrailingPunct(m[4]);
      if (SAFE_URL_RE.test(href)) {
        out.push({ kind: 'link', label: href, href });
        if (trailing) out.push(...tokenizeProtectedInline(trailing, true));
      } else {
        out.push(...tokenizeProtectedInline(m[4], true));
      }
    } else if (m[5] !== undefined) {
      const children = tokenizeProtectedInline(m[5], false);
      out.push({ kind: 'strong', value: m[5], children });
    } else if (m[6] !== undefined) {
      const children = tokenizeProtectedInline(m[6], false);
      out.push({ kind: 'em', value: m[6], children });
    }
    last = tokenRe.lastIndex;
    m = tokenRe.exec(src);
  }
  if (last < src.length) {
    out.push(...tokenizeProtectedInline(src.slice(last), true));
  }
  return out;
}

/** Detect whether a manuscript section contains explicit Markdown formatting that benefits from formatted preview. */
export function hasRichMarkdownSyntax(text: string): boolean {
  const src = String(text || '');
  if (!src.trim()) return false;
  if (/^#{2,4}\s+/m.test(src)) return true;
  if (/\*\*[^*\n]+\*\*/.test(src)) return true;
  if (/`[^`\n]+`/.test(src)) return true;
  if (/^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/m.test(src)) return true;
  if (/^\[FIGURE\s+\d+\s*:/im.test(src)) return true;
  return false;
}

function splitMarkdownTableRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return cleaned.split('|').map((cell) => cell.trim());
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

/** Parse a manuscript section into headings, markdown tables, unordered/ordered lists, figure callouts, rules, and paragraphs. */
export function parseManuscriptBlocks(text: string): ManuscriptBlock[] {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: ManuscriptBlock[] = [];
  let paraLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length === 0) return;
    const joined = paraLines.join('\n').trim();
    if (joined) blocks.push({ kind: 'paragraph', text: joined });
    paraLines = [];
  };

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushPara();
      i += 1;
      continue;
    }

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushPara();
      blocks.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    const figCallout = trimmed.match(/^\[(FIGURE\s+\d+)\s*:\s*([^|\]]+?)(?:\s*\|\s*([^\]]+))?\]$/i);
    if (figCallout) {
      flushPara();
      const label = figCallout[1].trim();
      const firstPart = figCallout[2].trim();
      const secondPart = figCallout[3]?.trim();
      blocks.push({
        kind: 'figureCallout',
        label,
        ...(secondPart ? { filename: firstPart, caption: secondPart } : { caption: firstPart }),
      });
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{2,4})\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      const level = Math.min(4, Math.max(2, headingMatch[1].length)) as 2 | 3 | 4;
      blocks.push({ kind: 'heading', level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      flushPara();
      const headers = splitMarkdownTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitMarkdownTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      flushPara();
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ kind: 'list', items });
      continue;
    }

    const orderedMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (orderedMatch) {
      flushPara();
      const start = Math.max(1, Number.parseInt(orderedMatch[1], 10) || 1);
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^\d+\.\s+(.+)$/);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push({ kind: 'orderedList', items, start });
      continue;
    }

    paraLines.push(rawLine);
    i += 1;
  }

  flushPara();
  return blocks;
}

/** Extract key mathematical equations from a section for clean typeset preview rendering. */
export function extractEquationsFromText(text: string): FormattedEquation[] {
  if (!text) return [];
  const seen = new Set<string>();
  const out: FormattedEquation[] = [];
  const matches = text.match(EQUATION_CANDIDATE_RE) || [];
  for (const raw of matches) {
    const trimmed = raw.trim().replace(/[,\s]+$/, '');
    const pretty = prettifyMathExpression(trimmed).trim();
    if (pretty.length < 8 || seen.has(pretty)) continue;
    seen.add(pretty);
    out.push({
      id: `eq-${out.length + 1}`,
      label: `Eq. ${out.length + 1}`,
      displayText: pretty,
    });
    if (out.length >= 6) break;
  }
  return out;
}

/**
 * Strip client-only collaborative session fields before sending a manuscript payload
 * to cloud sync so a collaborator's personal invite token is never written into shared JSON.
 */
export function stripClientSessionFields<T extends Record<string, unknown>>(doc: T): T {
  const clean: Record<string, unknown> = { ...doc };
  delete clean.collaboratorInviteToken;
  delete clean.isSharedWithMe;
  delete clean.sharedAccessRole;
  return clean as T;
}

/**
 * Stable content signature for debounced cloud auto-sync. Ignores server revision/timestamp
 * echoes and client-only session fields so hydrating a shared or cloud document never
 * triggers a spurious PUT save.
 */
export function buildCloudSyncSignature<T extends Record<string, unknown>>(doc: T): string {
  const clean = stripClientSessionFields(doc);
  return JSON.stringify({
    ...clean,
    versionRev: 0,
    shareToken: '',
    updatedAt: '',
  });
}
