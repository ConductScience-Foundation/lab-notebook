/**
 * Client-side Source PDF / Text Library extractor for ConductScience Lab Notebook.
 * Reads uploaded .pdf, .txt, .md, or .csv literature files without external
 * runtime dependencies and surfaces clean text excerpts for grounded AI Chat
 * and 1-click outcome extraction into Figure Studio.
 */

export interface NotebookPdfSource {
  id: string;
  name: string;
  sizeBytes: number;
  addedAt: string;
  excerpt: string;
  wordCount: number;
}

export const FREE_PDF_SOURCE_LIMIT = 2;

/**
 * Extracts readable ASCII/UTF-8 text runs from PDF content streams (parenthesized
 * PDF text strings and uncompressed text objects) or returns raw text for .txt/.md.
 */
export async function extractTextFromUploadedSource(file: File): Promise<NotebookPdfSource> {
  const name = file.name || 'source-paper.pdf';
  const lower = name.toLowerCase();
  let extracted = '';

  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    extracted = await file.text();
  } else {
    const buf = await file.arrayBuffer();
    const raw = new TextDecoder('latin1').decode(new Uint8Array(buf));

    // Extract PDF text operator strings like "(Some clinical sentence) Tj" or "[(Text) -20 (more)] TJ"
    const chunks: string[] = [];
    const tjRegex = /\(([^()\\]{3,240}(?:\\.[^()\\]{0,240})*)\)\s*(?:Tj|'|")/g;
    let m: RegExpExecArray | null = tjRegex.exec(raw);
    while (m !== null && chunks.length < 1200) {
      const cleaned = m[1]
        .replace(/\\n|\\r|\\t/g, ' ')
        .replace(/\\([()\\])/g, '$1')
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length >= 3 && /[A-Za-z0-9]/.test(cleaned)) {
        chunks.push(cleaned);
      }
      m = tjRegex.exec(raw);
    }

    if (chunks.length >= 6) {
      extracted = chunks.join(' ');
    } else {
      // Fallback: extract printable sentence-like spans for Flate-compressed or hybrid PDFs
      const spans = raw.match(/[A-Za-z][A-Za-z0-9,.;:%()\-/ ]{24,260}/g) ?? [];
      const filtered = spans.filter(
        (s) => !/^(?:endobj|endstream|obj|xref|trailer|FlateDecode|FontDescriptor|MediaBox|Type\s*\/)/i.test(s.trim())
      );
      extracted = filtered.slice(0, 120).join(' ');
    }

    if (extracted.trim().length < 40) {
      extracted = `Uploaded PDF "${name}" (${Math.round(file.size / 1024)} KB). Compressed PDF text streams detected; paste key Results paragraphs or abstract into the source notes below for direct AI grounding and figure extraction.`;
    }
  }

  const normalized = extracted.replace(/\s+/g, ' ').trim();
  const excerpt = normalized.slice(0, 4500);
  const wordCount = excerpt ? excerpt.split(/\s+/).length : 0;

  return {
    id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    sizeBytes: file.size,
    addedAt: new Date().toISOString(),
    excerpt,
    wordCount,
  };
}
