/**
 * Lossless, deterministic Markdown <-> HTML bridge for ConductScience Lab Notebook's
 * WYSIWYG rich-text editor (Tiptap / ProseMirror).
 *
 * Keeps underlying manuscript sections stored as clean Markdown so Version History diffs,
 * AI Writer rewrites, citation indexing, Word (.docx), and LaTeX (.tex) exports all share
 * one canonical source of truth while users type directly in formatted prose (bold, italic,
 * inline code, headings, bullet/numbered lists, links, and tables).
 */

import { parseManuscriptBlocks, tokenizeRichScientificText, type RichInlineToken } from './editorHelpers';

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(text: string): string {
  return escapeHtml(text).replace(/'/g, '&#39;');
}

function tokensToHtml(tokens: RichInlineToken[]): string {
  return tokens
    .map((tok) => {
      if (tok.kind === 'text') return escapeHtml(tok.value);
      if (tok.kind === 'code') return `<code>${escapeHtml(tok.value)}</code>`;
      if (tok.kind === 'link') {
        return `<a href="${escapeAttr(tok.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tok.label)}</a>`;
      }
      if (tok.kind === 'strong') {
        const inner = tok.children ? tokensToHtml(tok.children) : escapeHtml(tok.value);
        return `<strong>${inner}</strong>`;
      }
      if (tok.kind === 'em') {
        const inner = tok.children ? tokensToHtml(tok.children) : escapeHtml(tok.value);
        return `<em>${inner}</em>`;
      }
      if (tok.kind === 'sup') return `<sup>${escapeHtml(tok.value)}</sup>`;
      if (tok.kind === 'sub') return `<sub>${escapeHtml(tok.value)}</sub>`;
      if (tok.kind === 'figref') return escapeHtml(tok.raw);
      return escapeHtml(tok.raw);
    })
    .join('');
}

function inlineMarkdownToHtml(raw: string): string {
  const src = String(raw || '');
  if (!src) return '';
  // Preserve line breaks inside paragraphs without corrupting raw Markdown tokens.
  const lines = src.split('\n');
  return lines
    .map((line) => tokensToHtml(tokenizeRichScientificText(line)))
    .join('<br>');
}

/** Convert section Markdown into clean ProseMirror/Tiptap-compatible HTML. */
export function markdownToEditorHtml(markdown: string): string {
  const src = String(markdown || '').trim();
  if (!src) return '<p></p>';
  const blocks = parseManuscriptBlocks(src);
  if (blocks.length === 0) return '<p></p>';

  return blocks
    .map((block) => {
      if (block.kind === 'hr') return '<hr>';
      if (block.kind === 'heading') {
        const tag = `h${block.level}`;
        return `<${tag}>${inlineMarkdownToHtml(block.text)}</${tag}>`;
      }
      if (block.kind === 'figureCallout') {
        const rawLine = block.filename
          ? `[${block.label}: ${block.filename} | ${block.caption}]`
          : `[${block.label}: ${block.caption}]`;
        return `<p>${escapeHtml(rawLine)}</p>`;
      }
      if (block.kind === 'list') {
        const items = block.items.map((item) => `<li><p>${inlineMarkdownToHtml(item)}</p></li>`).join('');
        return `<ul>${items}</ul>`;
      }
      if (block.kind === 'orderedList') {
        const startAttr = block.start > 1 ? ` start="${block.start}"` : '';
        const items = block.items.map((item) => `<li><p>${inlineMarkdownToHtml(item)}</p></li>`).join('');
        return `<ol${startAttr}>${items}</ol>`;
      }
      if (block.kind === 'table') {
        const thead = `<tr>${block.headers.map((h) => `<th><p>${inlineMarkdownToHtml(h)}</p></th>`).join('')}</tr>`;
        const tbody = block.rows
          .map((row) => `<tr>${row.map((cell) => `<td><p>${inlineMarkdownToHtml(cell)}</p></td>`).join('')}</tr>`)
          .join('');
        return `<table><tbody>${thead}${tbody}</tbody></table>`;
      }
      return `<p>${inlineMarkdownToHtml(block.text)}</p>`;
    })
    .join('');
}

function serializeInlineNode(node: Node): string {
  if (node.nodeType === 3) {
    return (node.textContent || '').replace(/\u00a0/g, ' ');
  }
  if (node.nodeType !== 1) return '';
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') return '\n';

  const inner = Array.from(el.childNodes).map(serializeInlineNode).join('');

  if (tag === 'code') {
    const clean = (el.textContent || '').replace(/`/g, '');
    return clean ? `\`${clean}\`` : '';
  }
  if (tag === 'strong' || tag === 'b') {
    const trimmed = inner.trim();
    if (!trimmed) return inner;
    const lead = inner.match(/^\s*/)?.[0] || '';
    const trail = inner.match(/\s*$/)?.[0] || '';
    return `${lead}**${trimmed}**${trail}`;
  }
  if (tag === 'em' || tag === 'i') {
    const trimmed = inner.trim();
    if (!trimmed) return inner;
    const lead = inner.match(/^\s*/)?.[0] || '';
    const trail = inner.match(/\s*$/)?.[0] || '';
    return `${lead}*${trimmed}*${trail}`;
  }
  if (tag === 'a') {
    const href = (el.getAttribute('href') || '').trim();
    const label = inner.trim();
    if (!href) return label;
    if (!label || label === href) return href;
    return `[${label}](${href})`;
  }
  if (tag === 'sup') {
    const t = inner.trim();
    return t ? `^{${t}}` : '';
  }
  if (tag === 'sub') {
    const t = inner.trim();
    return t ? `_{${t}}` : '';
  }
  return inner;
}

function serializeListItem(li: HTMLElement): string {
  const parts: string[] = [];
  for (const child of Array.from(li.childNodes)) {
    if (child.nodeType === 1) {
      const tag = (child as HTMLElement).tagName.toLowerCase();
      if (tag === 'p') {
        const text = Array.from(child.childNodes).map(serializeInlineNode).join('').trim();
        if (text) parts.push(text);
        continue;
      }
    }
    const text = serializeInlineNode(child).trim();
    if (text) parts.push(text);
  }
  return parts.join(' ').trim();
}

function serializeTable(tableEl: HTMLElement): string {
  const trEls = Array.from(tableEl.querySelectorAll('tr'));
  if (trEls.length === 0) return '';
  const matrix = trEls.map((tr) =>
    Array.from(tr.children)
      .filter((c) => {
        const t = c.tagName.toLowerCase();
        return t === 'th' || t === 'td';
      })
      .map((cell) => {
        const raw = serializeListItem(cell as HTMLElement);
        return raw.replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
      })
  );
  const nonEmpty = matrix.filter((r) => r.length > 0);
  if (nonEmpty.length === 0) return '';
  const colCount = Math.max(...nonEmpty.map((r) => r.length));
  const pad = (row: string[]) => {
    const out = [...row];
    while (out.length < colCount) out.push('');
    return `| ${out.join(' | ')} |`;
  };
  const header = pad(nonEmpty[0]);
  const sep = `|${Array.from({ length: colCount }, () => '---').join('|')}|`;
  const body = nonEmpty.slice(1).map(pad);
  return [header, sep, ...body].join('\n');
}

/** Convert ProseMirror/Tiptap editor HTML back into clean canonical Markdown. */
export function editorHtmlToMarkdown(html: string): string {
  const raw = String(html || '').trim();
  if (!raw || raw === '<p></p>' || raw === '<p><br></p>') return '';
  if (typeof DOMParser === 'undefined') {
    return raw.replace(/<[^>]+>/g, '').trim();
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${raw}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const blocks: string[] = [];
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === 3) {
      const t = (child.textContent || '').trim();
      if (t) blocks.push(t);
      continue;
    }
    if (child.nodeType !== 1) continue;
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'hr') {
      blocks.push('---');
      continue;
    }
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const level = tag === 'h1' ? 2 : Number(tag[1]);
      const text = Array.from(el.childNodes).map(serializeInlineNode).join('').trim();
      if (text) blocks.push(`${'#'.repeat(level)} ${text}`);
      continue;
    }
    if (tag === 'ul') {
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'li')
        .map((li) => serializeListItem(li as HTMLElement))
        .filter(Boolean)
        .map((item) => `- ${item}`);
      if (items.length > 0) blocks.push(items.join('\n'));
      continue;
    }
    if (tag === 'ol') {
      const startAttr = Number.parseInt(el.getAttribute('start') || '1', 10);
      const start = Number.isFinite(startAttr) && startAttr > 0 ? startAttr : 1;
      const items = Array.from(el.children)
        .filter((c) => c.tagName.toLowerCase() === 'li')
        .map((li) => serializeListItem(li as HTMLElement))
        .filter(Boolean)
        .map((item, idx) => `${start + idx}. ${item}`);
      if (items.length > 0) blocks.push(items.join('\n'));
      continue;
    }
    if (tag === 'table') {
      const mdTable = serializeTable(el);
      if (mdTable) blocks.push(mdTable);
      continue;
    }
    if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
      const text = Array.from(el.childNodes).map(serializeInlineNode).join('').trim();
      if (text) blocks.push(tag === 'blockquote' ? `> ${text}` : text);
      continue;
    }
    const fallback = serializeInlineNode(el).trim();
    if (fallback) blocks.push(fallback);
  }

  return blocks.join('\n\n').trim();
}
