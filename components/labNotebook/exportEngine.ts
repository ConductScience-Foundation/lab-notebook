/**
 * Zero-dependency pure-TypeScript PKZIP + OOXML (.docx) & Journal Submission Bundle (.zip) generator.
 *
 * Produces genuine Microsoft Word `.docx` files with real Heading styles,
 * formatted Word tables (`<w:tbl>`), embedded 600-DPI PNG figures (`<w:drawing>`),
 * and complete `.zip` Journal Submission Bundles containing `manuscript.docx`,
 * `manuscript.md`, standalone vector `.svg` & 600-DPI `.png` figures, table `.csv`s,
 * and the completed reporting checklist.
 */

import { renderFigureSvg, type NotebookFigure } from './figureEngine';
import type { NotebookDocument } from './labNotebookData';
import { SECTION_ORDER, buildManuscriptMarkdown, getSectionLabel } from './labNotebookData';
import { tableToCsv, type NotebookTable } from './tableEngine';

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const encoder = new TextEncoder();

export function utf8Bytes(text: string): Uint8Array {
  return encoder.encode(text);
}

/**
 * Builds a standards-compliant PKZIP archive (STORE method 0) readable by
 * Microsoft Word, Google Docs, Windows Explorer, macOS, and Python zipfile.
 */
export function buildZipArchive(entries: ZipEntry[]): Uint8Array {
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8Bytes(entry.name);
    const data = entry.data;
    const checksum = crc32(data);
    const size = data.length;

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression: STORE
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5921, true); // Mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localChunks.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5921, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralChunks.push(central);

    offset += local.length + data.length;
  }

  const centralSize = centralChunks.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of localChunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  for (const chunk of centralChunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  out.set(eocd, pos);
  return out;
}

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlParagraph(text: string, style?: string, opts?: { bold?: boolean; italic?: boolean; sizeHalfPt?: number }): string {
  const pPr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : '';
  const rPrParts: string[] = [];
  if (opts?.bold) rPrParts.push('<w:b/>');
  if (opts?.italic) rPrParts.push('<w:i/>');
  if (opts?.sizeHalfPt) rPrParts.push(`<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>`);
  const rPr = rPrParts.length > 0 ? `<w:rPr>${rPrParts.join('')}</w:rPr>` : '';
  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escXml(text)}</w:t></w:r></w:p>`;
}

function xmlTable(table: NotebookTable): string {
  const colCount = Math.max(1, table.columns.length);
  const colW = Math.floor(9360 / colCount); // 6.5 inches in twips
  const headerCells = table.columns
    .map(
      (col) =>
        `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/></w:tcPr><w:p><w:r><w:rPr><w:b/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${escXml(col)}</w:t></w:r></w:p></w:tc>`
    )
    .join('');
  const bodyRows = table.rows
    .map((row) => {
      const cells = table.columns
        .map(
          (_, idx) =>
            `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${escXml(row[idx] ?? '')}</w:t></w:r></w:p></w:tc>`
        )
        .join('');
      return `<w:tr>${cells}</w:tr>`;
    })
    .join('');

  return [
    xmlParagraph(table.title, 'Heading2'),
    table.caption ? xmlParagraph(table.caption, 'Normal', { italic: true, sizeHalfPt: 20 }) : '',
    `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="9360" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="8" w:space="0" w:color="111827"/>
          <w:bottom w:val="single" w:sz="8" w:space="0" w:color="111827"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="D1D5DB"/>
          <w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tr>${headerCells}</w:tr>
      ${bodyRows}
    </w:tbl>`,
    table.footnote ? xmlParagraph(table.footnote, 'Normal', { italic: true, sizeHalfPt: 18 }) : '',
    xmlParagraph(''),
  ].join('\n');
}

function xmlImageDrawing(rId: string, docPrId: number, widthPx: number, heightPx: number, name: string): string {
  // Fit cleanly within 6.2 inches page text width (1 inch = 914400 EMU)
  const maxEmuW = 5669280;
  const aspect = heightPx > 0 && widthPx > 0 ? heightPx / widthPx : 0.55;
  const cx = Math.min(maxEmuW, Math.round(widthPx * 9525));
  const cy = Math.round(cx * aspect);
  return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docPrId}" name="${escXml(name)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escXml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

export interface RenderedPngFigure {
  fig: NotebookFigure;
  bytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * Renders a NotebookFigure SVG to high-resolution PNG bytes in the browser
 * (returns null gracefully in non-canvas environments like jsdom tests).
 */
export async function renderFigureToPngBytes(fig: NotebookFigure, scale = 4): Promise<RenderedPngFigure | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const svg = renderFigureSvg(fig);
  const w = Number(/width="(\d+)"/.exec(svg)?.[1] ?? 720);
  const h = Number(/height="(\d+)"/.exec(svg)?.[1] ?? 360);

  return new Promise((resolve) => {
    try {
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = w * scale;
          canvas.height = h * scale;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0);
          canvas.toBlob((pngBlob) => {
            URL.revokeObjectURL(url);
            if (!pngBlob) {
              resolve(null);
              return;
            }
            void pngBlob.arrayBuffer().then((buf) =>
              resolve({ fig, bytes: new Uint8Array(buf), width: w, height: h })
            );
          }, 'image/png');
        } catch {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

/**
 * Builds a genuine OOXML `.docx` byte buffer with real Word headings, paragraphs,
 * Word tables (`<w:tbl>`), and embedded 600-DPI PNG figures (`<w:drawing>`).
 */
export function buildRealDocxBytes(
  doc: NotebookDocument,
  pngFigures: RenderedPngFigure[] = [],
  opts?: { blinded?: boolean }
): Uint8Array {
  const blinded = Boolean(opts?.blinded);
  const pngByFigId = new Map<string, { rId: string; fileName: string; item: RenderedPngFigure }>();
  const mediaEntries: ZipEntry[] = [];
  const relEntries: string[] = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
  ];

  pngFigures.forEach((item, idx) => {
    const rId = `rId${idx + 2}`;
    const fileName = `media/figure${item.fig.number}.png`;
    pngByFigId.set(item.fig.id, { rId, fileName, item });
    mediaEntries.push({ name: `word/${fileName}`, data: item.bytes });
    relEntries.push(
      `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${fileName}"/>`
    );
  });

  const redactForDoubleBlind = (raw: string): string => {
    if (!blinded || !raw) return raw;
    let out = raw;
    for (const token of [doc.authors, doc.school]) {
      const clean = (token || '').trim();
      if (clean.length >= 4) {
        const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        out = out.replace(new RegExp(escaped, 'gi'), '[Anonymized for Peer Review]');
      }
    }
    return out;
  };

  const bodyBlocks: string[] = [
    xmlParagraph(doc.title, 'Title'),
    xmlParagraph(
      blinded
        ? ['[Anonymized for Double-Blind Peer Review]', `Checklist: ${doc.checklistName}`].join('  |  ')
        : [doc.authors || 'Author(s)', doc.school, doc.track, `Checklist: ${doc.checklistName}`, doc.doi ? `DOI: ${doc.doi}` : '']
            .filter(Boolean)
            .join('  |  '),
      'Normal',
      { italic: true, sizeHalfPt: 20 }
    ),
    xmlParagraph(''),
  ];

  const orderedSections =
    doc.sectionOrder && doc.sectionOrder.length > 0 ? doc.sectionOrder : SECTION_ORDER;

  let docPrCounter = 10;
  for (const key of orderedSections) {
    bodyBlocks.push(xmlParagraph(getSectionLabel(doc, key), 'Heading1'));
    const rawText = redactForDoubleBlind((doc.sections[key] || '').trim());
    const paragraphs = rawText ? rawText.split(/\n+/).filter(Boolean) : ['[Draft pending]'];
    for (const para of paragraphs) {
      bodyBlocks.push(xmlParagraph(para, 'Normal'));
    }

    if (key === 'results') {
      for (const tbl of doc.tables || []) {
        bodyBlocks.push(xmlTable(tbl));
      }
      for (const fig of doc.figures || []) {
        const embedded = pngByFigId.get(fig.id);
        bodyBlocks.push(xmlParagraph(`Figure ${fig.number}. ${fig.title}`, 'Heading2'));
        if (embedded) {
          docPrCounter += 1;
          bodyBlocks.push(
            xmlImageDrawing(
              embedded.rId,
              docPrCounter,
              embedded.item.width,
              embedded.item.height,
              `Figure ${fig.number}`
            )
          );
        }
        bodyBlocks.push(xmlParagraph(fig.caption, 'Normal', { italic: true, sizeHalfPt: 20 }));
      }
    }
    bodyBlocks.push(xmlParagraph(''));
  }

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relEntries.join('\n  ')}
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:pPr><w:spacing w:after="160"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:sz w:val="34"/><w:color w:val="111827"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:pPr><w:spacing w:before="220" w:after="100"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:sz w:val="26"/><w:color w:val="0C2340"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:pPr><w:spacing w:before="160" w:after="80"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:b/><w:sz w:val="22"/><w:color w:val="1F2937"/></w:rPr>
  </w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyBlocks.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return buildZipArchive([
    { name: '[Content_Types].xml', data: utf8Bytes(contentTypes) },
    { name: '_rels/.rels', data: utf8Bytes(rootRels) },
    { name: 'word/_rels/document.xml.rels', data: utf8Bytes(docRels) },
    { name: 'word/styles.xml', data: utf8Bytes(stylesXml) },
    { name: 'word/document.xml', data: utf8Bytes(documentXml) },
    ...mediaEntries,
  ]);
}

function triggerBinaryDownload(filename: string, bytes: Uint8Array, mime: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFileBase(doc: NotebookDocument, fallback: string): string {
  const raw =
    doc.posterCode ||
    (doc.title && doc.title !== 'Untitled Research Manuscript' ? doc.title.slice(0, 48) : '') ||
    fallback;
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || fallback;
}

export function buildBlindedDocxBytes(doc: NotebookDocument, pngFigures: RenderedPngFigure[] = []): Uint8Array {
  return buildRealDocxBytes(doc, pngFigures, { blinded: true });
}

export async function downloadBlindedDocx(doc: NotebookDocument): Promise<void> {
  const pngs: RenderedPngFigure[] = [];
  for (const fig of doc.figures || []) {
    const rendered = await renderFigureToPngBytes(fig, 3);
    if (rendered) pngs.push(rendered);
  }
  const bytes = buildBlindedDocxBytes(doc, pngs);
  const base = safeFileBase(doc, 'conductscience-manuscript');
  triggerBinaryDownload(
    `${base}-blinded.docx`,
    bytes,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

function escLatex(text: string): string {
  // Preserve inline $...$ and $$...$$ math blocks intact while escaping plain text
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return parts
    .map((part) => {
      if (part.startsWith('$')) return part;
      return part
        .replace(/\\/g, '\\textbackslash{}')
        .replace(/([&%#_{}])/g, '\\$1')
        .replace(/~/g, '\\textasciitilde{}')
        .replace(/\^/g, '\\textasciicircum{}')
        .replace(/\[(\d+)\]/g, '\\cite{ref$1}');
    })
    .join('');
}

export function buildManuscriptLatex(doc: NotebookDocument): string {
  const ordered = doc.sectionOrder && doc.sectionOrder.length > 0 ? doc.sectionOrder : SECTION_ORDER;
  const lines: string[] = [
    '\\documentclass[11pt]{article}',
    '\\usepackage[margin=1in]{geometry}',
    '\\usepackage{amsmath,amssymb,graphicx,booktabs,hyperref}',
    `\\title{${escLatex(doc.title)}}`,
    `\\author{${escLatex(doc.authors || 'Authors')}${doc.school ? ` \\\\ \\small ${escLatex(doc.school)}` : ''}}`,
    '\\date{\\today}',
    '\\begin{document}',
    '\\maketitle',
  ];

  for (const sec of ordered) {
    if (sec === 'references') continue;
    const content = (doc.sections[sec] || '').trim();
    if (sec === 'abstract') {
      lines.push('\\begin{abstract}', escLatex(content || 'Abstract pending.'), '\\end{abstract}', '');
    } else {
      lines.push(`\\section{${escLatex(getSectionLabel(doc, sec))}}`, escLatex(content || 'Draft pending.'), '');
      if (sec === 'results') {
        for (const fig of doc.figures || []) {
          lines.push(
            '\\begin{figure}[htbp]',
            '\\centering',
            `\\includegraphics[width=0.92\\textwidth]{../figures/Figure_${fig.number}_600dpi.png}`,
            `\\caption{${escLatex(fig.caption)}}`,
            `\\label{fig:f${fig.number}}`,
            '\\end{figure}',
            ''
          );
        }
      }
    }
  }

  lines.push('\\bibliographystyle{unsrt}', '\\bibliography{references}', '\\end{document}', '');
  return lines.join('\n');
}

export function buildReferencesBibtex(doc: NotebookDocument): string {
  if (!doc.citations || doc.citations.length === 0) {
    return '% Add citations in ConductScience Lab Notebook to populate BibTeX entries.\n';
  }
  return doc.citations
    .map((c) => {
      const key = `ref${c.number}`;
      return [
        `@article{${key},`,
        `  title = {${c.title.replace(/[{}]/g, '')}},`,
        `  author = {${(c.authors || 'Unknown').replace(/[{}]/g, '')}},`,
        `  journal = {${(c.venue || 'Journal').replace(/[{}]/g, '')}},`,
        `  year = {${c.year || '2026'}},`,
        ...(c.doi ? [`  doi = {${c.doi}},`] : []),
        '}',
      ].join('\n');
    })
    .join('\n\n');
}

export function buildEquatorChecklistCsv(doc: NotebookDocument): string {
  const rows = [
    ['Checklist', 'Item_Number', 'Requirement', 'Completed'].join(','),
    ...doc.checklistItems.map((item, idx) =>
      [
        `"${doc.checklistName.replace(/"/g, '""')}"`,
        String(idx + 1),
        `"${item.text.replace(/"/g, '""')}"`,
        item.checked ? 'Yes' : 'Pending',
      ].join(',')
    ),
  ];
  return rows.join('\n');
}

export async function downloadRealDocx(doc: NotebookDocument): Promise<void> {
  const pngs: RenderedPngFigure[] = [];
  for (const fig of doc.figures || []) {
    const rendered = await renderFigureToPngBytes(fig, 3);
    if (rendered) pngs.push(rendered);
  }
  const bytes = buildRealDocxBytes(doc, pngs);
  const base = safeFileBase(doc, 'conductscience-manuscript');
  triggerBinaryDownload(
    `${base}.docx`,
    bytes,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

export async function downloadJournalSubmissionBundleZip(doc: NotebookDocument): Promise<void> {
  const pngs: RenderedPngFigure[] = [];
  for (const fig of doc.figures || []) {
    const rendered = await renderFigureToPngBytes(fig, 4);
    if (rendered) pngs.push(rendered);
  }
  const docxBytes = buildRealDocxBytes(doc, pngs);
  const blindedBytes = buildBlindedDocxBytes(doc, pngs);
  const entries: ZipEntry[] = [
    { name: 'manuscript.docx', data: docxBytes },
    { name: 'manuscript_full.docx', data: docxBytes },
    { name: 'manuscript_blinded.docx', data: blindedBytes },
    { name: 'manuscript.md', data: utf8Bytes(buildManuscriptMarkdown(doc)) },
    { name: 'latex/main.tex', data: utf8Bytes(buildManuscriptLatex(doc)) },
    { name: 'latex/references.bib', data: utf8Bytes(buildReferencesBibtex(doc)) },
    { name: 'equator_checklist.csv', data: utf8Bytes(buildEquatorChecklistCsv(doc)) },
  ];

  for (const fig of doc.figures || []) {
    entries.push({
      name: `figures/Figure_${fig.number}_${fig.kind}.svg`,
      data: utf8Bytes(renderFigureSvg(fig)),
    });
  }
  for (const png of pngs) {
    entries.push({
      name: `figures/Figure_${png.fig.number}_600dpi.png`,
      data: png.bytes,
    });
  }
  for (const tbl of doc.tables || []) {
    entries.push({
      name: `tables/Table_${tbl.number}.csv`,
      data: utf8Bytes(tableToCsv(tbl)),
    });
  }

  const checklistMd = [
    `# ${doc.checklistName} Reporting Checklist`,
    `Manuscript: ${doc.title}`,
    '',
    ...doc.checklistItems.map((c) => `- [${c.checked ? 'x' : ' '}] ${c.text}`),
  ].join('\n');
  entries.push({ name: 'reporting_checklist.md', data: utf8Bytes(checklistMd) });

  const zipBytes = buildZipArchive(entries);
  const base = safeFileBase(doc, 'conductscience-submission');
  triggerBinaryDownload(`${base}-journal-bundle.zip`, zipBytes, 'application/zip');
}
