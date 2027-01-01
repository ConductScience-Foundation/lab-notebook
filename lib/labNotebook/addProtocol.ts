/**
 * Cross-app Add to Lab Notebook receiver protocol (`conductscience.lab-notebook.add/1` and `/2`).
 *
 * `/2` adds two optional fields to the item: `methods`, a Methods paragraph that goes in the entry's Methods section,
 * and `conductIds`, the records it came from. An item without them is filed the way `/1` always was.
 *
 * Ported from pub-ELN `src/lab-notebook/add/add-protocol.ts` into `conductscience.org/notebook`.
 * One of our web apps opens `https://conductscience.org/notebook/add` on a user click with
 * no query parameters. The window posts `lab-notebook:ready` to `window.opener` every second;
 * the opener responds once with `lab-notebook:add` carrying item metadata and 1 to 5 SHA-256
 * verified files (<= 20 MiB each). The user reviews the payload and confirms; the window saves
 * the draft into Lab Notebook Studio and answers `lab-notebook:added` or `lab-notebook:error`.
 */

import {
  buildDocumentFromSeed,
  loadStoredDocuments,
  saveStoredDocuments,
  type AttachedFigure,
  type NotebookDocument,
} from '@/components/labNotebook/labNotebookData';
import {
  extractFigureFromText,
  parseCsvToFigureRows,
  type NotebookFigure,
} from '@/components/labNotebook/figureEngine';
import { summarizeMatrixToTable1, type NotebookTable } from '@/components/labNotebook/tableEngine';
import {
  detectBehavioralCsvFormat,
  parseBehavioralCsv,
} from '@/lib/labNotebook/behavioralCsvImporter';
import { sha256Hex } from '@/lib/labNotebook/cryptoSeal';
import { splitDelimitedLine } from '@/lib/labNotebook/delimited';
import { formatByteSize } from '@/lib/labNotebook/formatByteSize';
import { bytesToBase64, notStoredReason, type StoreOutcome } from '@/lib/labNotebook/blobStore';
import { detectAttachmentPreviewKind } from '@/lib/labNotebook/blobPreviewEngine';
import type { BenchBlobAttachment } from '@/lib/labNotebook/elnDomain';

export { formatByteSize };

export const ADD_PROTOCOL = 'conductscience.lab-notebook.add/1' as const;
export const ADD_PROTOCOL_V2 = 'conductscience.lab-notebook.add/2' as const;
export const OPEN_ENTRY = 'open-entry' as const;
export const PENDING_ADD_HANDOFF_KEY = 'cs-lab-notebook-pending-add-handoff-v1' as const;

/** Allowed cross-app origins mapped to display names shown during review. */
export const ADD_PROTOCOL_SENDERS: ReadonlyMap<string, string> = new Map([
  ['https://conductscience.com', 'ConductScience'],
  ['https://www.conductscience.com', 'ConductScience'],
  ['https://vision.conductscience.com', 'ConductVision'],
  ['https://app.conductvision.ai', 'ConductVision'],
  ['https://app.conductsignal.com', 'ConductSignal'],
  ['https://conductscience.org', 'ConductScience'],
  ['https://library.conductscience.org', 'ConductScience Library'],
  ['https://os.conductscience.com', 'Conductor OS'],
  ['https://commons.conductscience.com', 'ConductCommons'],
  ['https://replicate.conductscience.com', 'ConductScience Replicate'],
  ['https://simulation.conductscience.com', 'ConductSimulation'],
  ['https://atlas.conductscience.com', 'ConductAtlas'],
  // The ConductX workspaces: one address per field. Its list is `FIELD_SLUGS` and `SUBDOMAINS` in ShuhanCS/conductx.
  ['https://core.conductscience.com', 'ConductX'],
  ['https://archaeology.conductscience.com', 'ConductArchaeology'],
  ['https://ecology.conductscience.com', 'ConductEcology'],
  ['https://paleo.conductscience.com', 'ConductPaleontology'],
  ['https://signal.conductscience.com', 'ConductSignal'],
  ['https://water.conductscience.com', 'ConductWater'],
  ['https://zoo.conductscience.com', 'ConductZoo'],
  ['https://art.conductscience.com', 'ConductArt'],
  ['https://cloud.conductscience.com', 'ConductCloud'],
]);

const LOCAL_ORIGIN = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TITLE = 200;
const MAX_SUMMARY = 2000;
const MAX_MARKDOWN = 20_000;
const MAX_METHODS = 8_000;
const MAX_IDS = 12;
/** Images up to this size are drawn in the entry. Every other file is kept as an attachment. */
const MAX_DRAWN_IMAGE_BYTES = 3 * 1024 * 1024;
/** What a signed-out browser can hold for one entry. */
const MAX_INLINE_BYTES = 1_500_000;
const CONDUCT_ID = /^cid:(?:sub|grp|mat|dev|loc|def|run|obj|p|blind|pub):[0-9a-hjkmnp-tv-z]{26}$/;

export const ALLOWED_ADD_TYPES: Readonly<Record<string, readonly string[]>> = {
  'text/html': ['.html', '.htm'],
  'application/json': ['.json'],
  'text/yaml': ['.yaml', '.yml'],
  'application/x-yaml': ['.yaml', '.yml'],
  'text/csv': ['.csv'],
  'text/tab-separated-values': ['.tsv'],
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'application/zip': ['.zip'],
};

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;
const SHA256_RE = /^[0-9a-f]{64}$/;

export interface AddedFile {
  name: string;
  type: string;
  size: number;
  sha256: string;
  bytes: ArrayBuffer;
}

export interface AddItem {
  title: string;
  kind: string;
  summary: string;
  markdown?: string;
  /** `/2`: the Methods paragraph, as plain text. */
  methods?: string;
  /** `/2`: the ConductIDs of the study, run, instruments and so on, each with the word a reader knows it by. */
  conductIds?: { label: string; cid: string }[];
  sourceUrl: string;
  createdAt: string;
  instrumentPassport?: Record<string, unknown>;
}

export interface CheckedAdd {
  sender: string;
  origin: string;
  item: AddItem;
  files: AddedFile[];
}

export type AddAnswer =
  | { type: 'lab-notebook:added'; protocol: typeof ADD_PROTOCOL; entryUrl: string }
  | { type: 'lab-notebook:error'; protocol: typeof ADD_PROTOCOL; reason: string };

export const READY = { type: 'lab-notebook:ready', protocol: ADD_PROTOCOL } as const;

export interface PendingAddHandoff {
  document: NotebookDocument;
  sender: string;
  banner: string;
  createdAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function takesLocalApps(): boolean {
  if (typeof process !== 'undefined' && (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test')) {
    return true;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return LOCAL_ORIGIN.test(window.location.origin);
  }
  return false;
}

/**
 * Returns the trusted sender display name for `origin`, or `null` if untrusted.
 */
export function senderName(origin: string, local = takesLocalApps()): string | null {
  return (
    ADD_PROTOCOL_SENDERS.get(origin) ??
    (local && LOCAL_ORIGIN.test(origin) ? 'Local ConductScience app' : null)
  );
}

/** Whether `data` is a `lab-notebook:add` message envelope. */
export function isAddMessage(data: unknown): boolean {
  return isRecord(data) && data.type === 'lab-notebook:add';
}

const charCount = (value: string) => [...value].length;

const checkedText = (value: unknown, max: number): string | null =>
  typeof value === 'string' && charCount(value) <= max ? value : null;

function checkedSourceUrl(value: unknown, local: boolean): string | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') return value;
    if (local && parsed.protocol === 'http:' && LOCAL_ORIGIN.test(parsed.origin)) return value;
    return null;
  } catch {
    return null;
  }
}

function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

function isUsableFilename(name: string): boolean {
  return (
    charCount(name) <= MAX_TITLE &&
    !name.startsWith('.') &&
    !/[/\\]/.test(name) &&
    !/[\u0000-\u001f\u007f]/.test(name) &&
    name.trim() === name
  );
}

async function checkFile(value: unknown): Promise<AddedFile | string> {
  if (!isRecord(value)) return 'A file payload is malformed.';
  const name = typeof value.name === 'string' ? value.name : '';
  if (!name || !isUsableFilename(name)) {
    return 'A file has a name the notebook cannot store.';
  }
  const type = typeof value.type === 'string' ? value.type : '';
  const endings = Object.prototype.hasOwnProperty.call(ALLOWED_ADD_TYPES, type)
    ? ALLOWED_ADD_TYPES[type]
    : undefined;
  if (!endings?.some((ending) => name.toLowerCase().endsWith(ending))) {
    return `"${name}" is not a supported file type. Allowed types: HTML, JSON, YAML, CSV, TSV, PDF, PNG, or ZIP.`;
  }
  const { bytes, size, sha256 } = value;
  if (!isArrayBuffer(bytes) || size !== bytes.byteLength) {
    return `"${name}" did not arrive intact.`;
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return `"${name}" is ${formatByteSize(bytes.byteLength)}, exceeding the 20 MB per-file limit.`;
  }
  if (
    typeof sha256 !== 'string' ||
    !SHA256_RE.test(sha256) ||
    (await sha256Hex(new Uint8Array(bytes))) !== sha256
  ) {
    return `"${name}" failed SHA-256 verification.`;
  }
  return { name, type, size: bytes.byteLength, sha256, bytes };
}

/**
 * Validates an incoming `conductscience.lab-notebook.add/1` message from `origin`,
 * checking origin allowlist, protocol string, item fields, 1 to 5 files, <= 20 MiB/file,
 * and exact SHA-256 digest matches.
 */
export async function checkAdd(
  data: unknown,
  origin: string,
  local = takesLocalApps()
): Promise<{ add: CheckedAdd } | { refused: string }> {
  const sender = senderName(origin, local);
  if (sender === null) {
    return { refused: 'This app origin is not allowed to add to your Lab Notebook.' };
  }
  if (
    !isRecord(data) ||
    data.type !== 'lab-notebook:add' ||
    (data.protocol !== ADD_PROTOCOL && data.protocol !== ADD_PROTOCOL_V2)
  ) {
    return { refused: 'Unsupported Add to Lab Notebook protocol version.' };
  }
  const item = isRecord(data.item) ? data.item : null;
  const title = checkedText(item?.title, MAX_TITLE)?.trim();
  if (!title) return { refused: 'The item requires a title of 1 to 200 characters.' };

  const kind = checkedText(item?.kind, MAX_TITLE)?.trim();
  if (!kind) return { refused: 'The item must specify its record kind.' };

  const summary = checkedText(item?.summary, MAX_SUMMARY);
  if (summary === null) return { refused: 'The item summary exceeds 2,000 characters.' };

  let markdown: string | undefined;
  if (item?.markdown !== undefined) {
    const checkedMd = checkedText(item.markdown, MAX_MARKDOWN);
    if (checkedMd === null) return { refused: 'The item notes exceed 20,000 characters.' };
    const normalized = checkedMd.replace(/\r\n?/g, '\n').trim();
    if (normalized) markdown = normalized;
  }

  let methods: string | undefined;
  if (item?.methods !== undefined) {
    const checkedMethods = checkedText(item.methods, MAX_METHODS);
    if (checkedMethods === null) return { refused: 'The Methods text exceeds 8,000 characters.' };
    methods = checkedMethods.replace(/\r\n?/g, '\n').trim() || undefined;
  }

  const conductIds: { label: string; cid: string }[] = [];
  if (item?.conductIds !== undefined) {
    if (!Array.isArray(item.conductIds) || item.conductIds.length > MAX_IDS) {
      return { refused: 'The item lists its ConductIDs in a form the notebook cannot read.' };
    }
    for (const entry of item.conductIds) {
      const label = isRecord(entry) ? checkedText(entry.label, 60)?.trim() : '';
      const cid = isRecord(entry) && typeof entry.cid === 'string' ? entry.cid : '';
      if (!label || !CONDUCT_ID.test(cid)) return { refused: 'The item carries a ConductID that is not valid.' };
      conductIds.push({ label, cid });
    }
  }

  const sourceUrl = checkedSourceUrl(item?.sourceUrl, local);
  if (sourceUrl === null) return { refused: 'The item source URL must use HTTPS.' };

  const createdAt =
    typeof item?.createdAt === 'string' &&
    ISO_TIME.test(item.createdAt) &&
    Number.isFinite(Date.parse(item.createdAt))
      ? item.createdAt
      : null;
  if (createdAt === null) return { refused: 'The item timestamp is not a valid ISO-8601 date.' };

  const rawFiles = Array.isArray(data.files) ? data.files : [];
  if (rawFiles.length < 1 || rawFiles.length > MAX_FILES) {
    return { refused: 'An item must include 1 to 5 files.' };
  }

  const files: AddedFile[] = [];
  for (const rawFile of rawFiles) {
    const checked = await checkFile(rawFile);
    if (typeof checked === 'string') return { refused: checked };
    if (files.some((f) => f.name.toLowerCase() === checked.name.toLowerCase())) {
      return { refused: `Duplicate filename "${checked.name}" in attachment list.` };
    }
    files.push(checked);
  }

  const instrumentPassport = isRecord(item?.instrumentPassport)
    ? item.instrumentPassport
    : undefined;

  return {
    add: {
      sender,
      origin,
      item: {
        title,
        kind,
        summary: summary.replace(/\r\n?/g, '\n'),
        ...(markdown !== undefined ? { markdown } : {}),
        ...(methods ? { methods } : {}),
        ...(conductIds.length ? { conductIds } : {}),
        ...(instrumentPassport ? { instrumentPassport } : {}),
        sourceUrl,
        createdAt,
      },
      files,
    },
  };
}

function arrayBufferToDataUrl(buffer: ArrayBuffer, mime: string): string {
  return `data:${mime};base64,${bytesToBase64(new Uint8Array(buffer))}`;
}

/** Whether the entry draws this file as a figure, so the file itself is already in it. */
export const isDrawnInEntry = (file: AddedFile) =>
  file.type === 'image/png' && file.size <= MAX_DRAWN_IMAGE_BYTES;

export interface KeptFiles {
  attachments: BenchBlobAttachment[];
  notKept: { name: string; reason: string }[];
}

/** A table wider or longer than this stays a file, where it can be read in full. */
const MAX_SENT_COLUMNS = 8;
const MAX_SENT_ROWS = 40;

/** A finished table, shown as it was sent. Null when it is too big to read in an entry. */
function tableAsSent(fileName: string, text: string, delimiter: string, number: number): NotebookTable | null {
  const [columns, ...body] = text
    .split(/\r\n?|\n/)
    .filter((line) => line.trim())
    .map((line) => splitDelimitedLine(line, delimiter).map((cell) => cell.trim()));
  if (!columns || body.length === 0 || columns.length > MAX_SENT_COLUMNS || body.length > MAX_SENT_ROWS) return null;
  let rounded = false;
  const rows = body.map((row) =>
    row.map((cell) => {
      if (!/^-?\d+\.\d+(?:e-?\d+)?$/i.test(cell)) return cell;
      const short = String(Number(Number(cell).toPrecision(4)));
      if (Number(short) !== Number(cell)) rounded = true;
      return short;
    })
  );
  return {
    id: `tbl-${Date.now()}-${number}`,
    number,
    title: `Table ${number}. ${fileName}`,
    caption: '',
    columns,
    rows,
    footnote: rounded ? 'Numbers are rounded to four significant digits. The file has them in full.' : '',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Keeps every file the entry does not draw. Signed in, files go to the account. Signed out, small ones stay inside the
 * entry in this browser. A file that could not be kept is named, with the reason.
 */
export async function keepFiles(
  files: readonly AddedFile[],
  signedIn: boolean,
  store: (file: { bytes: Uint8Array; sha256: string; name: string; mediaType: string }) => Promise<StoreOutcome>
): Promise<KeptFiles> {
  const attachments: BenchBlobAttachment[] = [];
  const notKept: KeptFiles['notKept'] = [];
  let room = MAX_INLINE_BYTES;
  for (const file of files) {
    if (isDrawnInEntry(file)) continue;
    const outcome = signedIn
      ? await store({ bytes: new Uint8Array(file.bytes), sha256: file.sha256, name: file.name, mediaType: file.type })
      : 'signed-out';
    const inline = outcome !== 'stored' && file.size <= room;
    if (outcome !== 'stored' && !inline) {
      notKept.push({ name: file.name, reason: notStoredReason(outcome) });
      continue;
    }
    if (inline) room -= file.size;
    attachments.push({
      id: `att-${file.sha256.slice(0, 10)}-${attachments.length + 1}`,
      sha256: file.sha256,
      name: file.name,
      mediaType: file.type,
      byteSize: file.size,
      previewKind: detectAttachmentPreviewKind(file.name, file.type),
      uploadedAt: new Date().toISOString(),
      ...(inline ? { inlineData: arrayBufferToDataUrl(file.bytes, file.type) } : {}),
    });
  }
  return { attachments, notKept };
}

/**
 * Converts a verified `CheckedAdd` payload into a `NotebookDocument` ready for `LabNotebookStudio`.
 */
export function buildNotebookDocumentFromCheckedAdd(
  checked: CheckedAdd,
  opts?: { defaultAuthor?: string; isSignedIn?: boolean; notebookOrigin?: string; kept?: KeptFiles }
): { doc: NotebookDocument; entryUrl: string } {
  const entryId = `add-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const decoder = new TextDecoder('utf-8');

  const tables: NotebookTable[] = [];
  const figures: NotebookFigure[] = [];
  const attachedFigures: AttachedFigure[] = [];
  const fileManifestLines: string[] = [];

  for (const file of checked.files) {
    fileManifestLines.push(
      `- ${file.name} (${file.type}, ${formatByteSize(file.size)}, SHA-256: ${file.sha256})`
    );

    if (isDrawnInEntry(file) && typeof btoa === 'function') {
      attachedFigures.push({
        id: `add-fig-${attachedFigures.length + 1}`,
        label: `Figure ${attachedFigures.length + 1}: ${file.name}`,
        filename: file.name,
        caption: `Imported from ${checked.sender} (${checked.item.title}). SHA-256: ${file.sha256.slice(0, 16)}.`,
        imageUrl: arrayBufferToDataUrl(file.bytes, 'image/png'),
        sourceUrl: checked.item.sourceUrl,
      });
    } else if (file.type === 'text/csv' || file.type === 'text/tab-separated-values') {
      const delim = file.type === 'text/tab-separated-values' ? '\t' : ',';
      const csvText = decoder.decode(new Uint8Array(file.bytes));
      // Results that come with their Methods are finished. Describing them again would average averages, and a chart
      // guessed from them could show a group's size as its value.
      if (checked.item.methods) {
        const table = tableAsSent(file.name, csvText, delim, tables.length + 1);
        if (table) tables.push(table);
        continue;
      }
      const behavioralFormat = detectBehavioralCsvFormat(csvText);
      if (behavioralFormat !== 'unknown') {
        try {
          const parsed = parseBehavioralCsv(csvText, file.name);
          tables.push({ ...parsed.table, number: tables.length + 1 });
          figures.push({ ...parsed.figure, number: figures.length + 1 });
        } catch {
          // Fall back to generic CSV/TSV table below.
        }
      }
      if (tables.length === 0) {
        const lines = csvText
          .replace(/\r\n?/g, '\n')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length >= 2) {
          const matrix = lines.slice(0, 300).map((l) => splitDelimitedLine(l, delim).map((c) => c.trim()));
          const tbl = summarizeMatrixToTable1(matrix[0], matrix.slice(1), checked.item.title, tables.length + 1);
          tbl.title = `Table ${tables.length + 1}. ${file.name}`;
          tables.push(tbl);
          const figRows = parseCsvToFigureRows(csvText);
          if (figRows.length >= 2) {
            figures.push({
              ...extractFigureFromText({
                title: checked.item.title,
                abstractText: checked.item.summary,
                resultsText: '',
                checklistName: 'STROBE',
                preferredKind: 'bar',
                figureNumber: figures.length + 1,
              }),
              title: `Figure ${figures.length + 1}. ${file.name}`,
              rows: figRows,
            });
          }
        }
      }
    }
  }

  const passportLines: string[] = [];
  const rawPassport = checked.item.instrumentPassport;
  if (rawPassport && Array.isArray(rawPassport.apparatus)) {
    passportLines.push('', 'CS-STD-006 Instrument Acquisition Passport:');
    for (const entry of rawPassport.apparatus) {
      if (isRecord(entry) && typeof entry.name === 'string') {
        const sku = typeof entry.sku === 'string' && entry.sku ? ` (SKU ${entry.sku})` : '';
        const url =
          typeof entry.canonicalProductUrl === 'string' && entry.canonicalProductUrl
            ? ` · ${entry.canonicalProductUrl}`
            : '';
        passportLines.push(`- Apparatus: ${entry.name}${sku}${url}`);
      }
    }
  }

  // Written out, not linked: the ID of a private record opens a "No public record" page.
  const idLines = (checked.item.conductIds ?? []).map(({ label, cid }) => `${label}: ${cid}`);
  const importRecord = [
    `Imported via ConductScience Add to Lab Notebook (${ADD_PROTOCOL_V2}) from ${checked.sender}.`,
    `Record kind: ${checked.item.kind}. Source: ${checked.item.sourceUrl}. Recorded at: ${checked.item.createdAt}.`,
    ...passportLines,
    '',
    'Files received, each matched to its SHA-256:',
    ...fileManifestLines,
  ].join('\n');

  // A Methods paragraph stands on its own. Where the entry came from is in its source link and its list of files.
  const methodsNotes = checked.item.methods
    ? [checked.item.methods, ...(idLines.length ? ['', 'Record identifiers', ...idLines] : []), ...passportLines].join('\n')
    : [importRecord, ...(idLines.length ? ['', ...idLines] : [])].join('\n');

  const resultsNotes = [checked.item.summary, checked.item.markdown || ''].filter(Boolean).join('\n\n');

  const doc = buildDocumentFromSeed({
    source: checked.sender === 'ConductVision' ? 'conductvision' : 'blank',
    documentId: entryId,
    posterCode: '',
    title: checked.item.title,
    track: `${checked.sender} · ${checked.item.kind}`,
    authors: opts?.defaultAuthor || '',
    school: '',
    checklistName: checked.sender === 'ConductVision' ? 'ARRIVE 2.0' : 'STROBE',
    checklistFocus: [],
    journalSlug: 'conductscience-journal',
    doi: '',
    claimToken: '',
    background: '',
    methods: methodsNotes,
    results: resultsNotes,
    conclusions: '',
    structuredAbstract: checked.item.summary,
    question: '',
    specialty: '',
    datasetName: checked.files[0]?.name || checked.item.kind,
    isSignedIn: Boolean(opts?.isSignedIn),
    sourceUrl: checked.item.sourceUrl,
    attachedFigures,
  });

  doc.id = entryId;
  doc.tables = tables;
  doc.figures = figures;
  doc.format = 'brief-report';
  if (opts?.kept?.attachments.length) doc.attachments = opts.kept.attachments;

  const baseOrigin = (
    opts?.notebookOrigin ||
    (typeof window !== 'undefined' && window.location?.origin) ||
    'https://conductscience.org'
  ).replace(/\/+$/, '');
  const entryUrl = `${baseOrigin}/notebook?${OPEN_ENTRY}=${encodeURIComponent(entryId)}&doc=${encodeURIComponent(entryId)}`;

  return { doc, entryUrl };
}

/**
 * Persists a newly received document into Lab Notebook local storage AND sessionStorage handoff
 * so `LabNotebookStudio` opens it immediately whether navigated in-window or in a new tab.
 *
 * Returns whether the entry is now in this browser's storage. A full browser drops it without an error, so the
 * answer comes from reading it back.
 */
export function persistPendingNotebookHandoff(handoff: PendingAddHandoff): boolean {
  if (typeof window === 'undefined') return false;
  let kept = false;
  try {
    const existing = loadStoredDocuments();
    const deduped = [handoff.document, ...existing.filter((d) => d.id !== handoff.document.id)];
    saveStoredDocuments(deduped);
    kept = loadStoredDocuments().some((d) => d.id === handoff.document.id);
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
  try {
    window.sessionStorage.setItem(PENDING_ADD_HANDOFF_KEY, JSON.stringify(handoff));
  } catch {
    // Ignore sessionStorage restrictions.
  }
  return kept;
}

/**
 * Reads and clears any pending `add/1` or `/notebook/migrate` handoff from sessionStorage.
 */
export function consumePendingNotebookHandoff(): PendingAddHandoff | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_ADD_HANDOFF_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_ADD_HANDOFF_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingAddHandoff>;
    if (!parsed.document || typeof parsed.document.id !== 'string' || !parsed.document.sections) {
      return null;
    }
    return {
      document: parsed.document,
      sender: typeof parsed.sender === 'string' ? parsed.sender : 'ConductScience',
      banner: typeof parsed.banner === 'string' ? parsed.banner : `Imported "${parsed.document.title}".`,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
