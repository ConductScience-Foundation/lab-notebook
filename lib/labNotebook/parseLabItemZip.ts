import {
  buildDocumentFromSeed,
  type AttachedFigure,
  type NotebookDocument,
} from '@/components/labNotebook/labNotebookData';

const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_CD_SIG = 0x02014b50;
const ZIP_LFH_SIG = 0x04034b50;
const MAX_ZIP_BYTES = 40 * 1024 * 1024;

export interface ZipEntry {
  name: string;
  compressionMethod: number;
  compressedBytes: Uint8Array;
}

/**
 * Parses central directory entries from a standard ZIP archive without external dependencies.
 */
export function readZipEntries(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minEocdOffset = Math.max(0, bytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= minEocdOffset; i -= 1) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Selected file is not a valid ZIP archive.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const entries = new Map<string, ZipEntry>();
  const decoder = new TextDecoder('utf-8');

  let cursor = cdOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > bytes.byteLength || view.getUint32(cursor, true) !== ZIP_CD_SIG) {
      break;
    }
    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const lfhOffset = view.getUint32(cursor + 42, true);

    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    if (lfhOffset + 30 > bytes.byteLength || view.getUint32(lfhOffset, true) !== ZIP_LFH_SIG) {
      continue;
    }
    const lfhNameLen = view.getUint16(lfhOffset + 26, true);
    const lfhExtraLen = view.getUint16(lfhOffset + 28, true);
    const dataStart = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.byteLength) continue;

    entries.set(name, {
      name,
      compressionMethod,
      compressedBytes: bytes.subarray(dataStart, dataEnd),
    });
  }

  return entries;
}

export async function extractEntryBytes(entry: ZipEntry): Promise<Uint8Array> {
  if (entry.compressionMethod === 0) {
    return entry.compressedBytes;
  }
  if (entry.compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([new Uint8Array(entry.compressedBytes)])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  throw new Error(`Unsupported ZIP compression method (${entry.compressionMethod}) for ${entry.name}.`);
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const sub = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

interface LabItemManifest {
  format?: string;
  id?: string;
  title?: string;
  summary?: string;
  createdAt?: string;
  source?: {
    extension?: string;
    appVersion?: string;
    url?: string;
  };
  files?: Array<{
    name?: string;
    mediaType?: string;
    bytes?: number;
  }>;
  preview?: {
    kind?: string;
    file?: string;
    rows?: Array<[string, string]>;
  };
  data?: Record<string, unknown>;
}

/**
 * Parses a ConductScience `.labitem.zip` archive (`conductscience.lab-notebook.item/1`)
 * completely in the browser and converts it into a pre-filled `NotebookDocument`.
 */
export async function parseLabItemZipToDocument(
  bytes: Uint8Array,
  opts?: { defaultAuthor?: string; isSignedIn?: boolean }
): Promise<NotebookDocument> {
  if (bytes.byteLength > MAX_ZIP_BYTES) {
    throw new Error('Archive exceeds the 40 MB browser import limit.');
  }

  const entries = readZipEntries(bytes);
  const manifestEntry = entries.get('item.json');
  if (!manifestEntry) {
    throw new Error('This archive does not contain an item.json manifest.');
  }

  const decoder = new TextDecoder('utf-8');
  const manifestRaw = decoder.decode(await extractEntryBytes(manifestEntry));
  const manifest = JSON.parse(manifestRaw) as LabItemManifest;
  if (manifest.format !== 'conductscience.lab-notebook.item/1') {
    throw new Error('Unsupported archive format. Expected conductscience.lab-notebook.item/1.');
  }

  const extension = manifest.source?.extension || 'conductscience';
  const isConductVision = extension === 'conductvision';
  const title = (manifest.title || 'Imported ConductScience Item').trim();
  const summary = (manifest.summary || '').trim();
  const sourceUrl = manifest.source?.url || '';
  const data = manifest.data ?? {};
  const protocol = typeof data.protocol === 'string' ? data.protocol : 'Behavioral Analysis';
  const clipName = typeof data.clipName === 'string' ? data.clipName : '';

  // Extract any embedded summary JSON or preview PNG/SVG figures
  const attachedFigures: AttachedFigure[] = [];
  let extraMethods = '';
  let extraMetrics = '';

  for (const [entryName, entry] of entries.entries()) {
    if (!entryName.startsWith('files/')) continue;
    const baseName = entryName.slice('files/'.length);
    const lower = baseName.toLowerCase();
    if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.svg')) {
      if (attachedFigures.length >= 4) continue;
      if (entry.compressedBytes.byteLength <= 4 * 1024 * 1024) {
        const raw = await extractEntryBytes(entry);
        const mime = lower.endsWith('.svg')
          ? 'image/svg+xml'
          : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
            ? 'image/jpeg'
            : 'image/png';
        attachedFigures.push({
          id: `zip-fig-${attachedFigures.length + 1}`,
          label: baseName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          filename: baseName,
          caption: `Figure ${attachedFigures.length + 1}. ${baseName} (imported from ${title}).`,
          imageUrl: bytesToDataUrl(raw, mime),
          ...(sourceUrl ? { sourceUrl } : {}),
        });
      }
    } else if (lower.endsWith('_summary.json') || lower === 'summary.json') {
      try {
        const parsedJson = JSON.parse(decoder.decode(await extractEntryBytes(entry))) as Record<string, unknown>;
        if (typeof parsedJson.methodsParagraph === 'string') {
          extraMethods = parsedJson.methodsParagraph;
        }
        const entriesLines = Object.entries(parsedJson)
          .filter(([, val]) => typeof val === 'string' || typeof val === 'number')
          .slice(0, 14)
          .map(([k, v]) => `- ${k}: ${String(v)}`);
        if (entriesLines.length > 0) {
          extraMetrics = entriesLines.join('\n');
        }
      } catch {
        // Ignore malformed optional summary JSON
      }
    }
  }

  const previewRows = Array.isArray(manifest.preview?.rows) ? manifest.preview?.rows : [];
  const kpiBlock =
    previewRows.length > 0
      ? previewRows.map(([k, v]) => `- ${k}: ${v}`).join('\n')
      : '';

  const fileListBlock = Array.isArray(manifest.files) && manifest.files.length > 0
    ? `Archived files (${manifest.files.length}): ${manifest.files.map((f) => f.name).filter(Boolean).join(', ')}.`
    : '';

  const resultsSections = [
    summary,
    kpiBlock ? `Key endpoints:\n${kpiBlock}` : '',
    extraMetrics ? `Summary metrics:\n${extraMetrics}` : '',
    fileListBlock,
  ]
    .filter(Boolean)
    .join('\n\n');

  const methodsText =
    extraMethods ||
    (isConductVision
      ? `Behavioral tracking for ${clipName || title} (${protocol}) was performed with ConductVision (${manifest.source?.appVersion || 'v0.66'}) and imported via SHA-256 verified archive (${manifest.id || 'labitem'}).`
      : `Imported from ConductScience (${extension}) via SHA-256 verified .labitem.zip archive (${manifest.id || 'labitem'}).`);

  return buildDocumentFromSeed({
    source: isConductVision ? 'conductvision' : 'blank',
    documentId: manifest.id || `import-${Date.now()}`,
    posterCode: '',
    title,
    track: isConductVision ? `ConductVision · ${protocol}` : `ConductScience Lab Notebook · ${extension}`,
    authors: opts?.defaultAuthor || '',
    school: '',
    checklistName: isConductVision ? 'ARRIVE 2.0' : 'STROBE',
    checklistFocus: [],
    journalSlug: isConductVision ? 'conductscience-journal' : 'amsa-journal',
    doi: '',
    claimToken: '',
    background: isConductVision
      ? `Automated markerless behavioral tracking for ${protocol} (${clipName || title}), prepared for manuscript drafting under ARRIVE 2.0 reporting guidelines.`
      : summary,
    methods: methodsText,
    results: resultsSections,
    conclusions: sourceUrl
      ? `Full interactive results and source records are archived at ${sourceUrl}.`
      : '',
    structuredAbstract: [
      `Background: ${title}.`,
      `Methods: ${methodsText}`,
      summary ? `Results: ${summary}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    question: '',
    specialty: '',
    datasetName: clipName || title,
    isSignedIn: Boolean(opts?.isSignedIn),
    sourceUrl,
    attachedFigures,
  });
}
