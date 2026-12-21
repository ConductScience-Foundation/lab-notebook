/**
 * ConductScience Notebook Open-Source ELN Core Domain Engine (`v1.0.0`).
 *
 * Implements the locked `contracts/lab-notebook/` format-1 records and bench workflows:
 * - Crockford Base32 26-char monotonic ULIDs (`^[0-9A-HJKMNP-TV-Z]{26}$`)
 * - Chronological Experiment Entries (`conductscience.lab-notebook.entry/1`)
 * - Runnable SOP / Protocol Templates (`conductscience.lab-notebook.protocol/1`) with reagent batch scaling
 * - Materials & Stock Deductions (`conductscience.lab-notebook.materials/1`)
 * - Multi-version Ed25519 + SHA-256 signing, two-person witnessing (`witness !== author`), and mandatory-reason amendments
 * - Workspace Sample / Plasmid / Animal / Reagent / Equipment Registry + Parent-to-Child Lineage DAG + Cryobox slot locks
 * - 1-click Entry-to-Paper Promotion carrying cryptographic `derivedFrom` hashes into Methods & Results
 */

import type { NotebookDocument } from '@/components/labNotebook/labNotebookData';
import {
  extractFigureFromText,
  type FigureDataRow,
  type FigureKind,
  type NotebookFigure,
} from '@/components/labNotebook/figureEngine';
import type { NotebookTable } from '@/components/labNotebook/tableEngine';
import {
  IMPORT_MEANING,
  MANIFEST_FORMAT,
  SEAL_FORMAT,
  SIGN_MEANING,
  WEB_CHAIN,
  WITNESS_MEANING,
  canonicalizeJson,
  encodeBase64Url,
  exportPublicKeyBase64Url,
  generateEd25519KeyPair,
  isEd25519Supported,
  sha256Hex,
  signSealEd25519,
  type CryptoManifestRecord,
  type CryptoSealEnvelope,
  type CryptoSealRecord,
  type ManifestAmends,
  type ManifestFileEntry,
  type SealAccount,
  type SealKind,
} from '@/lib/labNotebook/cryptoSeal';
import type { TimestampContractRecord } from '@/lib/labNotebook/rfc3161';

export const ENTRY_FORMAT = 'conductscience.lab-notebook.entry/1' as const;
export const MATERIALS_FORMAT = 'conductscience.lab-notebook.materials/1' as const;
export const PROTOCOL_FORMAT = 'conductscience.lab-notebook.protocol/1' as const;
export const REGISTRY_ENTITY_FORMAT = 'conductscience.lab-notebook.registry-entity/1' as const;
export const STORAGE_BOX_FORMAT = 'conductscience.lab-notebook.storage-box/1' as const;

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
let lastUlidTime = 0;
let lastUlidRand = new Uint8Array(10);

export function generateUlid(nowMs: number = Date.now()): string {
  const rand = new Uint8Array(10);
  if (nowMs === lastUlidTime) {
    rand.set(lastUlidRand);
    for (let i = 9; i >= 0; i -= 1) {
      if (rand[i] < 255) {
        rand[i] += 1;
        break;
      }
      rand[i] = 0;
    }
  } else {
    if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
      globalThis.crypto.getRandomValues(rand);
    } else {
      for (let i = 0; i < 10; i += 1) rand[i] = Math.floor(Math.random() * 256);
    }
    lastUlidTime = nowMs;
  }
  lastUlidRand = rand;

  let t = Math.max(0, Math.floor(nowMs));
  const timeChars = new Array<string>(10);
  for (let i = 9; i >= 0; i -= 1) {
    timeChars[i] = CROCKFORD[t % 32];
    t = Math.floor(t / 32);
  }

  // Encode 80 random bits into 16 Crockford base32 characters
  const randChars: string[] = [];
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < 10; i += 1) {
    acc = (acc << 8) | rand[i];
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      randChars.push(CROCKFORD[(acc >>> bits) & 31]);
    }
  }
  return `${timeChars.join('')}${randChars.slice(0, 16).join('')}`;
}

export function isValidUlid(value: string): boolean {
  return /^[0-9A-HJKMNP-TV-Z]{26}$/.test(value);
}

export function slugifyEntryTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 56) || 'bench-entry'
  );
}

export interface EntryImportedMetadata {
  id: string;
  author: string;
  system: string;
  created: string;
  modified: string;
  sha256: string;
}

export interface EntryJsonContract {
  format: typeof ENTRY_FORMAT;
  id: string;
  title: string;
  workDate: string;
  author: SealAccount & { orcid?: string };
  template: string;
  tags: string[];
  imported?: EntryImportedMetadata;
}

export interface MaterialLine {
  id: string;
  name: string;
  supplier?: string;
  catalog?: string;
  lot?: string;
  amount?: string;
  numericAmount?: number;
  unit?: string;
  rrid?: string;
  entityCode?: string;
  inventory?: {
    url: string;
    item: string;
  };
}

export interface ProtocolStepTemplate {
  stepNumber: number;
  instruction: string;
  durationSeconds?: number;
  warning?: string;
}

export interface ProtocolReagentTemplate {
  name: string;
  supplier?: string;
  catalog?: string;
  baseAmount: number;
  unit: string;
  scalable: boolean;
  entityCode?: string;
}

export interface ProtocolTemplate {
  format: typeof PROTOCOL_FORMAT;
  id: string;
  slug: string;
  title: string;
  category:
    | 'Electrophysiology & Neuroscience'
    | 'Molecular Biology'
    | 'Cell & Protein Assays'
    | 'Organic Synthesis'
    | 'Behavioral & In Vivo';
  version: number;
  summary: string;
  steps: ProtocolStepTemplate[];
  reagents: ProtocolReagentTemplate[];
  defaultAssayHeaders: string[];
  updatedAt: string;
}

export interface ProtocolStepRun {
  stepNumber: number;
  instruction: string;
  durationSeconds?: number;
  warning?: string;
  completed: boolean;
  completedAt?: string;
  elapsedSeconds: number;
  deviationNote: string;
}

export interface ProtocolRunBlock {
  protocolId: string;
  protocolSlug: string;
  protocolTitle: string;
  protocolVersion: number;
  scaleFactor: number;
  steps: ProtocolStepRun[];
}

export interface BenchAssayTable {
  id: string;
  code: string;
  title: string;
  headers: string[];
  units?: string[];
  rows: string[][];
}

export type AttachmentPreviewKind =
  | 'image'
  | 'tiff'
  | 'ab1'
  | 'sequence'
  | 'plate'
  | 'pdf'
  | 'csv'
  | 'chemical'
  | 'binary';

export interface BenchBlobAttachment {
  id: string;
  sha256: string;
  name: string;
  mediaType: string;
  byteSize: number;
  previewKind: AttachmentPreviewKind;
  uploadedAt: string;
  /** Optional inline text/dataURL for local zero-server preview or small files (< 1.5 MB). */
  inlineData?: string;
}

export interface BenchSequenceBlock {
  id: string;
  name: string;
  topology: 'circular' | 'linear';
  sequence: string;
  features: Array<{
    name: string;
    type: string;
    start: number;
    end: number;
    strand: 1 | -1;
    color?: string;
  }>;
  chromatogram?: {
    calledBases: string;
    qualityScores: number[];
    peakLocations: number[];
    traces: { G: number[]; A: number[]; T: number[]; C: number[] };
  };
}

export type ReactionRole =
  | 'limiting_reactant'
  | 'reactant'
  | 'reagent'
  | 'solvent'
  | 'product';

export interface ReactionComponentRow {
  id: string;
  role: ReactionRole;
  name: string;
  formula: string;
  smiles?: string;
  molfile?: string;
  mw: number;
  equiv: number;
  massMg: number;
  densityGPerMl?: number;
  molarityM?: number;
  actualMassMg?: number;
  entityCode?: string;
}

export interface BenchReactionBlock {
  id: string;
  title: string;
  conditions: string;
  temperatureC?: string;
  durationHours?: string;
  components: ReactionComponentRow[];
}

export interface BenchEntryContentSnapshot {
  title: string;
  workDate: string;
  tags: string[];
  bodyMarkdown: string;
  protocolRun?: ProtocolRunBlock;
  materials: MaterialLine[];
  assayTables: BenchAssayTable[];
  attachments: BenchBlobAttachment[];
  sequences: BenchSequenceBlock[];
  reactions: BenchReactionBlock[];
  figures: NotebookFigure[];
}

export interface BenchEntryVersionRecord {
  version: number;
  manifest: CryptoManifestRecord;
  manifestHash: string;
  signEnvelope: CryptoSealEnvelope;
  witnessEnvelope?: CryptoSealEnvelope;
  timestampRecord?: TimestampContractRecord;
  timestampGenTimeIso?: string;
  timestampAuthority?: 'external-rfc3161' | 'local-fallback';
  amendReason?: string;
  snapshot: BenchEntryContentSnapshot;
}

export type BenchEntryState = 'draft' | 'signed' | 'witnessed';

export interface BenchEntry {
  format: typeof ENTRY_FORMAT;
  id: string;
  projectSlug: string;
  slug: string;
  title: string;
  workDate: string;
  author: SealAccount & { orcid?: string };
  template: string;
  tags: string[];
  state: BenchEntryState;
  currentVersion: number;
  amends?: ManifestAmends | null;
  amendReason?: string | null;
  imported?: EntryImportedMetadata;
  bodyMarkdown: string;
  protocolRun?: ProtocolRunBlock;
  materials: MaterialLine[];
  assayTables: BenchAssayTable[];
  attachments: BenchBlobAttachment[];
  sequences: BenchSequenceBlock[];
  reactions: BenchReactionBlock[];
  figures: NotebookFigure[];
  versions: BenchEntryVersionRecord[];
  requestedWitnessEmail?: string;
  updatedAt: string;
}

export type RegistryEntityType =
  | 'sample'
  | 'plasmid'
  | 'cell_line'
  | 'animal'
  | 'antibody'
  | 'chemical'
  | 'equipment';

export const ENTITY_TYPE_PREFIX: Record<RegistryEntityType, string> = {
  sample: 'SAMP',
  plasmid: 'PLAS',
  cell_line: 'CELL',
  animal: 'MICE',
  antibody: 'ANTB',
  chemical: 'CHEM',
  equipment: 'EQUP',
};

export const ENTITY_TYPE_LABELS: Record<RegistryEntityType, string> = {
  sample: 'Sample',
  plasmid: 'Plasmid',
  cell_line: 'Cell line',
  animal: 'Animal',
  antibody: 'Antibody',
  chemical: 'Chemical / reagent',
  equipment: 'Equipment',
};

export interface StockDeductionEvent {
  entryId: string;
  entryTitle: string;
  version: number;
  delta: number;
  remaining: number;
  unit: string;
  recordedAt: string;
}

export interface RegistryEntity {
  format: typeof REGISTRY_ENTITY_FORMAT;
  id: string;
  code: string;
  entityType: RegistryEntityType;
  name: string;
  supplier?: string;
  catalogSku?: string;
  lotNumber?: string;
  rrid?: string;
  casNumber?: string;
  expiresOn?: string;
  quantityValue: number;
  quantityUnit: string;
  parentCodes: string[];
  boxCode?: string;
  slotLabel?: string;
  notes?: string;
  stockHistory: StockDeductionEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface StorageSlotOccupancy {
  rowIdx: number;
  colIdx: number;
  slotLabel: string;
  entityCode: string;
  tubeLabel: string;
  placedBy: string;
  placedAt: string;
}

export interface StorageBox {
  format: typeof STORAGE_BOX_FORMAT;
  id: string;
  code: string;
  title: string;
  facility: string;
  freezerName: string;
  shelfRack: string;
  temperatureC: number;
  rows: number;
  cols: number;
  slots: StorageSlotOccupancy[];
  updatedAt: string;
}

export interface EntryDerivationProvenance {
  entryId: string;
  entryTitle: string;
  workDate: string;
  version: number;
  manifestSha256: string;
  sealSha256: string;
  timestampGenTimeIso?: string;
}

export function nextEntityCode(
  entityType: RegistryEntityType,
  existing: ReadonlyArray<Pick<RegistryEntity, 'code'>>
): string {
  const prefix = ENTITY_TYPE_PREFIX[entityType];
  let maxNum = 0;
  for (const item of existing) {
    const m = new RegExp(`^${prefix}-(\\d+)$`, 'i').exec(item.code.trim());
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function formatSlotCoord(rowIdx: number, colIdx: number): string {
  const rowChar = String.fromCharCode(65 + Math.max(0, Math.min(25, rowIdx)));
  return `${rowChar}${colIdx + 1}`;
}

export function parseSlotCoord(label: string): { rowIdx: number; colIdx: number } | null {
  const m = /^([A-Z])(\d{1,2})$/i.exec(label.trim());
  if (!m) return null;
  const rowIdx = m[1].toUpperCase().charCodeAt(0) - 65;
  const colIdx = parseInt(m[2], 10) - 1;
  if (rowIdx < 0 || colIdx < 0) return null;
  return { rowIdx, colIdx };
}

/**
 * Places an entity into a specific cryobox slot while enforcing unique slot occupancy.
 */
export function placeEntityInCryoboxSlot(params: {
  box: StorageBox;
  entity: RegistryEntity;
  rowIdx: number;
  colIdx: number;
  placedBy: string;
  placedAt?: string;
}): { box: StorageBox; entity: RegistryEntity } {
  const { box, entity, rowIdx, colIdx } = params;
  if (rowIdx < 0 || rowIdx >= box.rows || colIdx < 0 || colIdx >= box.cols) {
    throw new Error(`Slot (${rowIdx}, ${colIdx}) is outside box ${box.code} (${box.rows}x${box.cols}).`);
  }
  const existing = box.slots.find(
    (s) => s.rowIdx === rowIdx && s.colIdx === colIdx && s.entityCode !== entity.code
  );
  const slotLabel = formatSlotCoord(rowIdx, colIdx);
  if (existing) {
    throw new Error(
      `Slot ${box.code} ${slotLabel} is already occupied by ${existing.entityCode}. Choose an empty well.`
    );
  }

  const now = params.placedAt || new Date().toISOString();
  const filteredSlots = box.slots.filter((s) => s.entityCode !== entity.code);
  const nextSlots: StorageSlotOccupancy[] = [
    ...filteredSlots,
    {
      rowIdx,
      colIdx,
      slotLabel,
      entityCode: entity.code,
      tubeLabel: `${entity.code} (${entity.name.slice(0, 18)})`,
      placedBy: params.placedBy,
      placedAt: now,
    },
  ];

  return {
    box: { ...box, slots: nextSlots, updatedAt: now },
    entity: {
      ...entity,
      boxCode: box.code,
      slotLabel,
      updatedAt: now,
    },
  };
}

export function extractMentionCodes(text: string): string[] {
  const set = new Set<string>();
  const re = /@([A-Z]{4}-\d{3,6})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    set.add(m[1].toUpperCase());
  }
  return Array.from(set);
}

export function getEntityLineageGraph(params: {
  code: string;
  entities: ReadonlyArray<RegistryEntity>;
  entries: ReadonlyArray<BenchEntry>;
}): {
  entity: RegistryEntity | null;
  parents: RegistryEntity[];
  children: RegistryEntity[];
  referencedEntries: BenchEntry[];
} {
  const targetCode = params.code.trim().toUpperCase();
  const byCode = new Map(params.entities.map((e) => [e.code.toUpperCase(), e]));
  const entity = byCode.get(targetCode) ?? null;
  if (!entity) {
    return { entity: null, parents: [], children: [], referencedEntries: [] };
  }

  const parents = entity.parentCodes
    .map((c) => byCode.get(c.toUpperCase()))
    .filter((e): e is RegistryEntity => Boolean(e));

  const children = params.entities.filter((e) =>
    e.parentCodes.some((p) => p.toUpperCase() === targetCode)
  );

  const referencedEntries = params.entries.filter((entry) => {
    const mentions = extractMentionCodes(entry.bodyMarkdown);
    if (mentions.includes(targetCode)) return true;
    if (entry.materials.some((m) => m.entityCode?.toUpperCase() === targetCode)) return true;
    if (entry.reactions.some((r) => r.components.some((c) => c.entityCode?.toUpperCase() === targetCode))) {
      return true;
    }
    return false;
  });

  return { entity, parents, children, referencedEntries };
}

export function buildEntryJsonContract(entry: BenchEntry): EntryJsonContract {
  const base: EntryJsonContract = {
    format: ENTRY_FORMAT,
    id: entry.id,
    title: entry.title,
    workDate: entry.workDate,
    author: {
      account: entry.author.account,
      name: entry.author.name,
      ...(entry.author.orcid ? { orcid: entry.author.orcid } : {}),
    },
    template: entry.template,
    tags: [...entry.tags],
  };
  if (entry.imported) {
    base.imported = { ...entry.imported };
  }
  return base;
}

export function serializeMaterialsContractBlock(materials: ReadonlyArray<MaterialLine>): string {
  const lines = materials
    .filter((m) => m.name.trim().length > 0)
    .map((m) => {
      const obj: Record<string, unknown> = { name: m.name.trim() };
      if (m.supplier?.trim()) obj.supplier = m.supplier.trim();
      if (m.catalog?.trim()) obj.catalog = m.catalog.trim();
      if (m.lot?.trim()) obj.lot = m.lot.trim();
      const amt =
        m.amount?.trim() ||
        (m.numericAmount !== undefined && m.unit ? `${m.numericAmount} ${m.unit}` : '');
      if (amt) obj.amount = amt;
      if (m.inventory) obj.inventory = m.inventory;
      if (m.entityCode) obj.entityCode = m.entityCode;
      if (m.rrid) obj.rrid = m.rrid;
      return obj;
    });
  return JSON.stringify({ format: MATERIALS_FORMAT, lines }, null, 2);
}

/**
 * Compiles the full markdown representation (`entry.md`) including fenced `lab-notebook-materials`,
 * protocol steps, and structured assay tables for disk storage and `.eln` export.
 */
export function compileEntryMarkdownFile(entry: BenchEntry): string {
  const parts: string[] = [];
  if (entry.bodyMarkdown.trim()) {
    parts.push(entry.bodyMarkdown.trim());
  }

  if (entry.protocolRun) {
    const stepLines = entry.protocolRun.steps.map((s) => {
      const box = s.completed ? '[x]' : '[ ]';
      const dur = s.elapsedSeconds > 0 ? ` (${Math.floor(s.elapsedSeconds / 60)}m ${s.elapsedSeconds % 60}s)` : '';
      const dev = s.deviationNote.trim() ? `\n    - Deviation: ${s.deviationNote.trim()}` : '';
      return `- ${box} **Step ${s.stepNumber}:** ${s.instruction}${dur}${dev}`;
    });
    parts.push(
      `### Protocol Run: ${entry.protocolRun.protocolTitle} (v${entry.protocolRun.protocolVersion}, ${entry.protocolRun.scaleFactor}x scale)\n\n${stepLines.join('\n')}`
    );
  }

  if (entry.materials.some((m) => m.name.trim().length > 0)) {
    parts.push(`\`\`\`lab-notebook-materials\n${serializeMaterialsContractBlock(entry.materials)}\n\`\`\``);
  }

  for (const tbl of entry.assayTables) {
    if (tbl.headers.length === 0) continue;
    const head = `| ${tbl.headers.join(' | ')} |`;
    const sep = `| ${tbl.headers.map(() => '---').join(' | ')} |`;
    const body = tbl.rows.map((r) => `| ${tbl.headers.map((_, idx) => r[idx] ?? '').join(' | ')} |`).join('\n');
    parts.push(`### ${tbl.title} (${tbl.code})\n\n${head}\n${sep}\n${body}`);
  }

  return `${parts.join('\n\n')}\n`;
}

function makeSnapshot(entry: BenchEntry): BenchEntryContentSnapshot {
  return JSON.parse(
    JSON.stringify({
      title: entry.title,
      workDate: entry.workDate,
      tags: entry.tags,
      bodyMarkdown: entry.bodyMarkdown,
      protocolRun: entry.protocolRun,
      materials: entry.materials,
      assayTables: entry.assayTables,
      attachments: entry.attachments.map((a) => ({
        ...a,
        inlineData: undefined, // Keep snapshot lightweight; raw bytes live in blobs/<sha256>
      })),
      sequences: entry.sequences,
      reactions: entry.reactions,
      figures: entry.figures,
    })
  ) as BenchEntryContentSnapshot;
}

/**
 * Computes deterministic `ManifestFileEntry[]` over `entry.json`, `entry.md`, structured blocks,
 * and every attached binary blob's verified `sha256` and `byteSize`.
 */
export async function buildBenchEntryManifestFiles(entry: BenchEntry): Promise<{
  entryJsonText: string;
  entryMdText: string;
  blocksJsonText: string;
  files: ManifestFileEntry[];
}> {
  const encoder = new TextEncoder();
  const entryJsonText = `${JSON.stringify(buildEntryJsonContract(entry), null, 2)}\n`;
  const entryMdText = compileEntryMarkdownFile(entry);
  const blocksJsonText = `${JSON.stringify(
    {
      protocolRun: entry.protocolRun ?? null,
      assayTables: entry.assayTables,
      sequences: entry.sequences,
      reactions: entry.reactions,
      figures: entry.figures,
    },
    null,
    2
  )}\n`;

  const entryJsonBytes = encoder.encode(entryJsonText);
  const entryMdBytes = encoder.encode(entryMdText);
  const blocksJsonBytes = encoder.encode(blocksJsonText);

  const files: ManifestFileEntry[] = [
    {
      path: 'entry.json',
      sha256: await sha256Hex(entryJsonBytes),
      size: entryJsonBytes.byteLength,
    },
    {
      path: 'entry.md',
      sha256: await sha256Hex(entryMdBytes),
      size: entryMdBytes.byteLength,
    },
    {
      path: 'blocks.json',
      sha256: await sha256Hex(blocksJsonBytes),
      size: blocksJsonBytes.byteLength,
    },
  ];

  for (const att of entry.attachments) {
    files.push({
      path: `attachments/${att.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
      sha256: att.sha256.toLowerCase(),
      size: att.byteSize,
    });
  }

  files.sort((a, b) => a.path.localeCompare(b.path));
  return { entryJsonText, entryMdText, blocksJsonText, files };
}

async function createEntrySealEnvelope(params: {
  manifest: CryptoManifestRecord;
  signer: SealAccount;
  kind: SealKind;
  chain?: string;
  seq: number;
  prevSealHash: string | null;
  signedAt?: string;
  keyPair?: CryptoKeyPair | null;
}): Promise<CryptoSealEnvelope> {
  const encoder = new TextEncoder();
  const manifestCanonical = canonicalizeJson(params.manifest);
  const manifestHash = await sha256Hex(manifestCanonical);
  const meaning =
    params.kind === 'sign'
      ? SIGN_MEANING
      : params.kind === 'witness'
        ? WITNESS_MEANING
        : IMPORT_MEANING;

  const seal: CryptoSealRecord = {
    format: SEAL_FORMAT,
    chain: params.chain ?? WEB_CHAIN,
    seq: params.seq,
    prev: params.prevSealHash,
    kind: params.kind,
    entry: params.manifest.entry,
    version: params.manifest.version,
    manifest: manifestHash,
    signer: params.signer,
    meaning,
    signedAt: params.signedAt ?? new Date().toISOString(),
  };

  const sealLine = canonicalizeJson(seal);
  const sealHash = await sha256Hex(sealLine);

  let signature: string | null = null;
  let publicKey: string | null = null;
  let signatureAlg: 'Ed25519' | 'sha256-chain-only' = 'sha256-chain-only';

  if (params.keyPair && typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const sigBuf = await globalThis.crypto.subtle.sign(
      { name: 'Ed25519' },
      params.keyPair.privateKey,
      encoder.encode(sealLine)
    );
    signature = encodeBase64Url(new Uint8Array(sigBuf));
    publicKey = await exportPublicKeyBase64Url(params.keyPair.publicKey);
    signatureAlg = 'Ed25519';
  } else if (await isEd25519Supported()) {
    const generated = await generateEd25519KeyPair();
    signature = await signSealEd25519(sealLine, generated.privateKey);
    publicKey = generated.publicKeyBase64Url;
    signatureAlg = 'Ed25519';
  }

  return {
    seal,
    sealLine,
    sealHash,
    manifest: params.manifest,
    manifestHash,
    signature,
    publicKey,
    signatureAlg,
  };
}

/**
 * Signs the active draft version of a `BenchEntry`, locking it against silent edits (`409`).
 */
export async function signBenchEntry(params: {
  entry: BenchEntry;
  signer: SealAccount;
  kind?: 'sign' | 'import';
  chain?: string;
  prevChainSeq?: number;
  prevChainSealHash?: string | null;
  signedAt?: string;
  keyPair?: CryptoKeyPair | null;
}): Promise<{ entry: BenchEntry; versionRecord: BenchEntryVersionRecord }> {
  const { entry } = params;
  if (entry.state !== 'draft') {
    throw new Error(`Entry ${entry.id} v${entry.currentVersion} is already signed and locked.`);
  }

  const { files } = await buildBenchEntryManifestFiles(entry);
  const manifest: CryptoManifestRecord = {
    format: MANIFEST_FORMAT,
    notebook: entry.projectSlug || 'default',
    entry: entry.id,
    version: entry.currentVersion,
    author: params.signer,
    workDate: entry.workDate,
    files,
    amends: entry.amends ?? null,
    reason: entry.amendReason ?? null,
  };

  const lastSealInEntry =
    entry.versions.length > 0
      ? entry.versions[entry.versions.length - 1].witnessEnvelope ||
        entry.versions[entry.versions.length - 1].signEnvelope
      : null;

  const seq =
    params.prevChainSeq !== undefined
      ? params.prevChainSeq + 1
      : lastSealInEntry
        ? lastSealInEntry.seal.seq + 1
        : 1;
  const prevSealHash =
    params.prevChainSealHash !== undefined
      ? params.prevChainSealHash
      : lastSealInEntry
        ? lastSealInEntry.sealHash
        : null;

  const signEnvelope = await createEntrySealEnvelope({
    manifest,
    signer: params.signer,
    kind: params.kind ?? 'sign',
    chain: params.chain,
    seq,
    prevSealHash,
    signedAt: params.signedAt,
    keyPair: params.keyPair,
  });

  const versionRecord: BenchEntryVersionRecord = {
    version: entry.currentVersion,
    manifest,
    manifestHash: signEnvelope.manifestHash,
    signEnvelope,
    amendReason: entry.amendReason ?? undefined,
    snapshot: makeSnapshot(entry),
  };

  const nextEntry: BenchEntry = {
    ...entry,
    state: 'signed',
    versions: [...entry.versions, versionRecord],
    updatedAt: signEnvelope.seal.signedAt,
  };

  return { entry: nextEntry, versionRecord };
}

/**
 * Appends a two-person `witness` countersignature over a signed entry version,
 * strictly rejecting self-witnessing (`witness !== author`).
 */
export async function witnessBenchEntry(params: {
  entry: BenchEntry;
  witness: SealAccount;
  chain?: string;
  prevChainSeq?: number;
  prevChainSealHash?: string | null;
  witnessedAt?: string;
  keyPair?: CryptoKeyPair | null;
}): Promise<{ entry: BenchEntry; witnessEnvelope: CryptoSealEnvelope }> {
  const { entry, witness } = params;
  if (entry.state === 'draft' || entry.versions.length === 0) {
    throw new Error('Entry must be signed by its author before it can be witnessed.');
  }
  const latestIdx = entry.versions.length - 1;
  const latestVersion = entry.versions[latestIdx];
  if (latestVersion.witnessEnvelope) {
    throw new Error(`Entry v${latestVersion.version} has already been witnessed.`);
  }

  const authorAcct = (latestVersion.signEnvelope.seal.signer.account || '').trim().toLowerCase();
  const witnessAcct = (witness.account || '').trim().toLowerCase();
  const authorName = latestVersion.signEnvelope.seal.signer.name.trim().toLowerCase();
  const witnessName = witness.name.trim().toLowerCase();

  if ((authorAcct && witnessAcct && authorAcct === witnessAcct) || (!authorAcct && !witnessAcct && authorName === witnessName)) {
    throw new Error('Two-person witnessing requires an independent colleague (author cannot witness their own entry).');
  }

  const seq =
    params.prevChainSeq !== undefined
      ? params.prevChainSeq + 1
      : latestVersion.signEnvelope.seal.seq + 1;
  const prevSealHash =
    params.prevChainSealHash !== undefined
      ? params.prevChainSealHash
      : latestVersion.signEnvelope.sealHash;

  const witnessEnvelope = await createEntrySealEnvelope({
    manifest: latestVersion.manifest,
    signer: witness,
    kind: 'witness',
    chain: params.chain ?? latestVersion.signEnvelope.seal.chain,
    seq,
    prevSealHash,
    signedAt: params.witnessedAt,
    keyPair: params.keyPair,
  });

  const updatedVersion: BenchEntryVersionRecord = {
    ...latestVersion,
    witnessEnvelope,
  };
  const nextVersions = [...entry.versions];
  nextVersions[latestIdx] = updatedVersion;

  return {
    entry: {
      ...entry,
      state: 'witnessed',
      versions: nextVersions,
      updatedAt: witnessEnvelope.seal.signedAt,
    },
    witnessEnvelope,
  };
}

/**
 * Branches a signed or witnessed entry into an editable `v(N+1)` draft with a mandatory
 * amendment reason and cryptographic `amends` pointer to version `N`'s manifest hash.
 */
export function amendBenchEntry(entry: BenchEntry, reason: string): BenchEntry {
  if (entry.state === 'draft' || entry.versions.length === 0) {
    throw new Error('Only a signed or witnessed entry can be amended.');
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 8) {
    throw new Error('Amendment reason must be at least 8 characters explaining what changed.');
  }
  const prevVersion = entry.versions[entry.versions.length - 1];
  return {
    ...entry,
    state: 'draft',
    currentVersion: prevVersion.version + 1,
    amends: {
      version: prevVersion.version,
      manifest: prevVersion.manifestHash,
    },
    amendReason: cleanReason,
    requestedWitnessEmail: undefined,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Deducts consumed reagent/sample quantities from matching workspace `RegistryEntity` records
 * when an entry version is signed.
 */
export function applySignedEntryStockDeductions(
  entry: BenchEntry,
  version: number,
  entities: ReadonlyArray<RegistryEntity>
): RegistryEntity[] {
  const deductions = new Map<string, number>();
  for (const mat of entry.materials) {
    if (!mat.entityCode) continue;
    let delta = mat.numericAmount;
    if (delta === undefined && mat.amount) {
      const m = /^([0-9]+(?:\.[0-9]+)?)/.exec(mat.amount.trim());
      if (m) delta = parseFloat(m[1]);
    }
    if (delta !== undefined && Number.isFinite(delta) && delta > 0) {
      const key = mat.entityCode.toUpperCase();
      deductions.set(key, (deductions.get(key) ?? 0) + delta);
    }
  }
  if (deductions.size === 0) return [...entities];

  const now = new Date().toISOString();
  return entities.map((entity) => {
    const delta = deductions.get(entity.code.toUpperCase());
    if (!delta) return entity;
    const remaining = Math.max(0, Number((entity.quantityValue - delta).toFixed(4)));
    const ev: StockDeductionEvent = {
      entryId: entry.id,
      entryTitle: entry.title,
      version,
      delta,
      remaining,
      unit: entity.quantityUnit,
      recordedAt: now,
    };
    return {
      ...entity,
      quantityValue: remaining,
      stockHistory: [ev, ...entity.stockHistory],
      updatedAt: now,
    };
  });
}

/**
 * Instantiates a `ProtocolTemplate` at `scaleFactor` (e.g. `8.8x`) into a new dated `BenchEntry`.
 */
export function instantiateProtocolToEntry(params: {
  protocol: ProtocolTemplate;
  scaleFactor?: number;
  author: SealAccount & { orcid?: string };
  projectSlug?: string;
  workDate?: string;
  customTitle?: string;
}): BenchEntry {
  const scale = params.scaleFactor && params.scaleFactor > 0 ? Number(params.scaleFactor.toFixed(3)) : 1;
  const workDate = params.workDate || new Date().toISOString().slice(0, 10);
  const title = params.customTitle?.trim() || `${params.protocol.title} (${workDate})`;

  const materials: MaterialLine[] = params.protocol.reagents.map((r, idx) => {
    const scaledAmt = r.scalable ? Number((r.baseAmount * scale).toFixed(3)) : r.baseAmount;
    return {
      id: `mat-${idx + 1}`,
      name: r.name,
      supplier: r.supplier,
      catalog: r.catalog,
      numericAmount: scaledAmt,
      unit: r.unit,
      amount: `${scaledAmt} ${r.unit}`,
      entityCode: r.entityCode,
    };
  });

  const assayTables: BenchAssayTable[] =
    params.protocol.defaultAssayHeaders.length > 0
      ? [
          {
            id: `tbl-${Date.now()}`,
            code: 'ASSAY-1',
            title: `${params.protocol.title} Measurements`,
            headers: [...params.protocol.defaultAssayHeaders],
            rows: [
              params.protocol.defaultAssayHeaders.map((_, i) => (i === 0 ? 'Sample 1' : '')),
              params.protocol.defaultAssayHeaders.map((_, i) => (i === 0 ? 'Sample 2' : '')),
            ],
          },
        ]
      : [];

  return {
    format: ENTRY_FORMAT,
    id: generateUlid(),
    projectSlug: params.projectSlug || 'general-lab',
    slug: slugifyEntryTitle(title),
    title,
    workDate,
    author: params.author,
    template: params.protocol.slug,
    tags: [params.protocol.slug],
    state: 'draft',
    currentVersion: 1,
    bodyMarkdown: `Objective: Execute ${params.protocol.title} at ${scale}x batch scale.\n`,
    protocolRun: {
      protocolId: params.protocol.id,
      protocolSlug: params.protocol.slug,
      protocolTitle: params.protocol.title,
      protocolVersion: params.protocol.version,
      scaleFactor: scale,
      steps: params.protocol.steps.map((s) => ({
        stepNumber: s.stepNumber,
        instruction: s.instruction,
        durationSeconds: s.durationSeconds,
        warning: s.warning,
        completed: false,
        elapsedSeconds: 0,
        deviationNote: '',
      })),
    },
    materials,
    assayTables,
    attachments: [],
    sequences: [],
    reactions: [],
    figures: [],
    versions: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Promotes selected bench entries into a `NotebookDocument` manuscript, transferring
 * protocol methods, reagent lot numbers/RRIDs, structured tables, and figures while recording
 * exact cryptographic `derivedFrom` manifest & seal hashes.
 */
export function promoteEntriesToManuscript(params: {
  entries: ReadonlyArray<BenchEntry>;
  manuscript: NotebookDocument;
}): {
  manuscript: NotebookDocument;
  provenance: EntryDerivationProvenance[];
  summaryBanner: string;
} {
  const { entries, manuscript } = params;
  const methodsAdditions: string[] = [];
  const resultsAdditions: string[] = [];
  const nextTables: NotebookTable[] = [...(manuscript.tables || [])];
  const nextFigures: NotebookFigure[] = [...(manuscript.figures || [])];
  const provenance: EntryDerivationProvenance[] = [];

  for (const entry of entries) {
    const latestVer = entry.versions[entry.versions.length - 1];
    const verLabel = latestVer ? `v${latestVer.version}` : 'draft';
    const hashTag = latestVer
      ? `manifest SHA-256 ${latestVer.manifestHash.slice(0, 12)}`
      : 'unsealed draft';

    if (latestVer) {
      provenance.push({
        entryId: entry.id,
        entryTitle: entry.title,
        workDate: entry.workDate,
        version: latestVer.version,
        manifestSha256: latestVer.manifestHash,
        sealSha256: latestVer.signEnvelope.sealHash,
        timestampGenTimeIso: latestVer.timestampGenTimeIso,
      });
    }

    const methodLines: string[] = [];
    if (entry.protocolRun) {
      const stepsSummary = entry.protocolRun.steps
        .map((s) => {
          const dev = s.deviationNote.trim() ? ` (deviation: ${s.deviationNote.trim()})` : '';
          return `${s.instruction}${dev}`;
        })
        .join(' ');
      methodLines.push(
        `### ${entry.title} (${entry.workDate}, ${verLabel}, ${hashTag})\n${stepsSummary}`
      );
    } else if (entry.bodyMarkdown.trim()) {
      methodLines.push(
        `### ${entry.title} (${entry.workDate}, ${verLabel}, ${hashTag})\n${entry.bodyMarkdown.trim()}`
      );
    }

    if (entry.materials.some((m) => m.name.trim())) {
      const matItems = entry.materials
        .filter((m) => m.name.trim())
        .map((m) => {
          const meta = [
            m.supplier,
            m.catalog ? `Cat# ${m.catalog}` : '',
            m.lot ? `Lot ${m.lot}` : '',
            m.rrid ? `RRID:${m.rrid}` : '',
            m.amount,
          ]
            .filter(Boolean)
            .join(', ');
          return meta ? `${m.name} (${meta})` : m.name;
        });
      methodLines.push(`Materials and reagents: ${matItems.join('; ')}.`);
    }

    if (methodLines.length > 0) {
      methodsAdditions.push(methodLines.join('\n\n'));
    }

    for (const tbl of entry.assayTables) {
      if (tbl.headers.length === 0 || tbl.rows.length === 0) continue;
      const tableNum = nextTables.length + 1;
      nextTables.push({
        id: `eln-tbl-${entry.id.slice(-6)}-${tableNum}`,
        number: tableNum,
        title: `Table ${tableNum}. ${tbl.title} (${entry.workDate})`,
        caption: `Measurements recorded in ${entry.title} (${entry.workDate}).`,
        columns: [...tbl.headers],
        rows: tbl.rows.map((r) => [...r]),
        footnote: `Derived from Notebook entry ${entry.id} (${verLabel}, ${hashTag}).`,
        updatedAt: new Date().toISOString(),
      });

      // Also build a figure if numeric columns exist
      const figRows: FigureDataRow[] = [];
      for (let rIdx = 0; rIdx < tbl.rows.length; rIdx += 1) {
        const r = tbl.rows[rIdx];
        const label = String(r[0] ?? '').trim();
        const val = parseFloat(String(r[1] ?? ''));
        if (label && Number.isFinite(val)) {
          const sd = r[2] !== undefined ? parseFloat(String(r[2])) : NaN;
          figRows.push({
            id: `eln-row-${rIdx + 1}`,
            label,
            value: val,
            ...(Number.isFinite(sd)
              ? { low: Number((val - sd).toFixed(4)), high: Number((val + sd).toFixed(4)) }
              : {}),
          });
        }
      }
      if (figRows.length >= 2) {
        const figNum = nextFigures.length + 1;
        const baseFig = extractFigureFromText({
          title: tbl.title,
          abstractText: '',
          resultsText: '',
          checklistName: manuscript.checklistName || 'ARRIVE',
          preferredKind: ('bar' as FigureKind),
          figureNumber: figNum,
        });
        nextFigures.push({
          ...baseFig,
          id: `eln-fig-${entry.id.slice(-6)}-${figNum}`,
          number: figNum,
          title: tbl.title,
          caption: `${tbl.title}. Source: signed entry ${entry.id} (${verLabel}, ${hashTag}).`,
          rows: figRows,
        });
      }
    }

    for (const fig of entry.figures) {
      const figNum = nextFigures.length + 1;
      nextFigures.push({
        ...fig,
        id: `eln-fig-${entry.id.slice(-6)}-${figNum}`,
        number: figNum,
        caption: `${fig.caption || fig.title} (Derived from entry ${entry.id} ${verLabel}, ${hashTag}).`,
      });
    }

    resultsAdditions.push(
      `From ${entry.title} (${entry.workDate}, entry ${entry.id} ${verLabel}, ${hashTag}): recorded ${entry.assayTables.length} structured table(s) and ${entry.attachments.length} verified attachment(s).`
    );
  }

  const nextSections = {
    ...manuscript.sections,
    methods: [manuscript.sections.methods.trim(), ...methodsAdditions].filter(Boolean).join('\n\n'),
    results: [manuscript.sections.results.trim(), ...resultsAdditions].filter(Boolean).join('\n\n'),
  };

  return {
    manuscript: {
      ...manuscript,
      sections: nextSections,
      tables: nextTables,
      figures: nextFigures,
      updatedAt: new Date().toISOString(),
    },
    provenance,
    summaryBanner: `Added ${entries.length} bench ${entries.length === 1 ? 'entry' : 'entries'} into Methods and Results & Figures with manifest SHA-256 provenance.`,
  };
}

export const STARTER_PROTOCOL_TEMPLATES: ReadonlyArray<ProtocolTemplate> = [
  {
    format: PROTOCOL_FORMAT,
    id: '01JFM000000000000000000001',
    slug: 'hippocampal-patch-clamp-v2',
    title: 'Whole-Cell Hippocampal Slice Patch-Clamp',
    category: 'Electrophysiology & Neuroscience',
    version: 2,
    summary: 'Acute 300 um mouse brain slice preparation in ice-cold oxygenated ACSF and whole-cell AMPA/NMDA EPSC recording.',
    steps: [
      {
        stepNumber: 1,
        instruction: 'Bubble 1x cutting ACSF with 95% O2 / 5% CO2 on ice for 20 min and verify osmolarity (300 to 305 mOsm).',
        durationSeconds: 1200,
        warning: 'Confirm pH 7.35 to 7.40 before tissue slicing.',
      },
      {
        stepNumber: 2,
        instruction: 'Cut 300 um coronal hippocampal slices on vibratome (0.08 mm/s advance, 1.0 mm amplitude) and recover at 34 C.',
        durationSeconds: 1800,
      },
      {
        stepNumber: 3,
        instruction: 'Pull borosilicate patch pipettes (3.5 to 5.0 MOhm), fill with Cs-methanesulfonate internal solution, and form > 1 GOhm seal.',
        durationSeconds: 600,
      },
      {
        stepNumber: 4,
        instruction: 'Break in at -70 mV holding potential, verify series resistance Rs < 20 MOhm (< 20% drift), and record evoked EPSCs.',
        durationSeconds: 1500,
      },
    ],
    reagents: [
      { name: 'Artificial CSF (ACSF) 1x', supplier: 'Lab Prep', catalog: 'ACSF-300', baseAmount: 250, unit: 'mL', scalable: true, entityCode: 'CHEM-0001' },
      { name: 'Cs-Methanesulfonate Internal', supplier: 'Sigma-Aldrich', catalog: 'C1426', baseAmount: 1.5, unit: 'mL', scalable: true, entityCode: 'CHEM-0002' },
      { name: 'Picrotoxin (100 mM stock)', supplier: 'Tocris', catalog: '1128', baseAmount: 250, unit: 'uL', scalable: true },
    ],
    defaultAssayHeaders: ['Cell ID', 'Peak EPSC (pA)', 'SD (pA)', 'Rs (MOhm)', 'Included'],
    updatedAt: '2026-12-21T00:00:00.000Z',
  },
  {
    format: PROTOCOL_FORMAT,
    id: '01JFM000000000000000000002',
    slug: 'q5-pcr-cloning-v1',
    title: 'Q5 High-Fidelity PCR & Agarose Verification',
    category: 'Molecular Biology',
    version: 1,
    summary: '25 uL master-mix PCR amplification with primer Tm check and 1.0% TAE agarose gel band confirmation.',
    steps: [
      {
        stepNumber: 1,
        instruction: 'Thaw 5X Q5 Reaction Buffer, 10 mM dNTPs, and 10 uM forward/reverse primers on ice; vortex briefly.',
        durationSeconds: 300,
      },
      {
        stepNumber: 2,
        instruction: 'Assemble master mix on ice, add Q5 High-Fidelity DNA Polymerase last, and aliquot into PCR strip tubes.',
        durationSeconds: 600,
      },
      {
        stepNumber: 3,
        instruction: 'Run thermocycler: 98 C 30s; 30 cycles of (98 C 10s, 62 C 20s, 72 C 30s/kb); final extension 72 C 2 min; hold 4 C.',
        durationSeconds: 3600,
      },
      {
        stepNumber: 4,
        instruction: 'Load 5 uL amplicon + 1 uL 6X loading dye onto 1.0% agarose-TAE gel alongside 1 kb ladder; run at 110 V for 35 min and image.',
        durationSeconds: 2100,
      },
    ],
    reagents: [
      { name: '5X Q5 Reaction Buffer', supplier: 'New England Biolabs', catalog: 'M0491S', baseAmount: 5, unit: 'uL', scalable: true },
      { name: 'dNTP Mix (10 mM)', supplier: 'New England Biolabs', catalog: 'N0447S', baseAmount: 0.5, unit: 'uL', scalable: true },
      { name: 'Forward Primer (10 uM)', supplier: 'IDT', catalog: 'OLIGO-F1', baseAmount: 1.25, unit: 'uL', scalable: true },
      { name: 'Reverse Primer (10 uM)', supplier: 'IDT', catalog: 'OLIGO-R1', baseAmount: 1.25, unit: 'uL', scalable: true },
      { name: 'Q5 High-Fidelity Polymerase', supplier: 'New England Biolabs', catalog: 'M0491S', baseAmount: 0.25, unit: 'uL', scalable: true },
    ],
    defaultAssayHeaders: ['Reaction', 'Expected Size (bp)', 'Observed Band (bp)', 'Yield (ng/uL)'],
    updatedAt: '2026-12-21T00:00:00.000Z',
  },
  {
    format: PROTOCOL_FORMAT,
    id: '01JFM000000000000000000003',
    slug: 'amide-coupling-hatu-v1',
    title: 'HATU-Mediated Amide Coupling & Flash Chromatography',
    category: 'Organic Synthesis',
    version: 1,
    summary: 'Anhydrous DMF amide coupling under N2 with DIPEA base, EtOAc/brine workup, and silica column purification.',
    steps: [
      {
        stepNumber: 1,
        instruction: 'Flame-dry 25 mL round-bottom flask with stir bar under N2; dissolve carboxylic acid (1.00 equiv) and HATU (1.15 equiv) in anhydrous DMF.',
        durationSeconds: 900,
        warning: 'Keep under positive dry N2 pressure; HATU is a sensitizer (handle inside fume hood).',
      },
      {
        stepNumber: 2,
        instruction: 'Add DIPEA (2.50 equiv) dropwise at 0 C, stir 10 min, then add amine (1.10 equiv) and warm to 22 C for 4 h.',
        durationSeconds: 14400,
      },
      {
        stepNumber: 3,
        instruction: 'Monitor conversion by TLC (5% MeOH/DCM, UV 254 nm); dilute with EtOAc and wash 3x with saturated LiCl / brine.',
        durationSeconds: 1800,
      },
      {
        stepNumber: 4,
        instruction: 'Dry organic layer over Na2SO4, concentrate under reduced pressure, purify on Biotage 10g silica column, and record 1H NMR / LC-MS.',
        durationSeconds: 2700,
      },
    ],
    reagents: [
      { name: 'HATU Coupling Reagent', supplier: 'Oakwood Chemical', catalog: '023926', baseAmount: 190, unit: 'mg', scalable: true },
      { name: 'DIPEA (Hunig base)', supplier: 'Sigma-Aldrich', catalog: '387649', baseAmount: 192, unit: 'uL', scalable: true },
      { name: 'Anhydrous DMF', supplier: 'Sigma-Aldrich', catalog: '227056', baseAmount: 4, unit: 'mL', scalable: true },
    ],
    defaultAssayHeaders: ['Fraction', 'Rf (5% MeOH/DCM)', 'Isolated Mass (mg)', 'LC-MS Purity (%)'],
    updatedAt: '2026-12-21T00:00:00.000Z',
  },
  {
    format: PROTOCOL_FORMAT,
    id: '01JFM000000000000000000004',
    slug: 'elevated-plus-maze-arrive-v1',
    title: 'Mouse Elevated Plus Maze (ARRIVE 2.0 Blinded Run)',
    category: 'Behavioral & In Vivo',
    version: 1,
    summary: '5-minute overhead 30 fps behavioral anxiety assay with lux calibration, 70% ethanol cleaning between subjects, and blinded cohort codes.',
    steps: [
      {
        stepNumber: 1,
        instruction: 'Habituate cages in testing room at 85 lux indirect lighting and 22 C for 60 min prior to Session 1.',
        durationSeconds: 3600,
      },
      {
        stepNumber: 2,
        instruction: 'Verify ConductScience Mouse Elevated Plus Maze geometry (350 x 50 mm open/closed arms, 500 mm elevation) and camera frame rate (30 fps).',
        durationSeconds: 300,
      },
      {
        stepNumber: 3,
        instruction: 'Place subject at center junction facing open arm, step behind curtain, and record 300 s trial in ConductVision / EthoVision.',
        durationSeconds: 300,
      },
      {
        stepNumber: 4,
        instruction: 'Return mouse to holding cage, wipe all maze arms with 70% EtOH, and air-dry 120 s before next randomized subject.',
        durationSeconds: 180,
      },
    ],
    reagents: [
      { name: 'ConductScience Mouse Elevated Plus Maze', supplier: 'ConductScience', catalog: 'CS-EPM-M01', baseAmount: 1, unit: 'unit', scalable: false, entityCode: 'EQUP-0001' },
      { name: '70% Ethanol Cleaning Solution', supplier: 'Fisher Scientific', catalog: 'BP2818', baseAmount: 15, unit: 'mL', scalable: true },
    ],
    defaultAssayHeaders: ['Subject ID', 'Open Arm Time (s)', 'Closed Arm Time (s)', 'Distance (cm)'],
    updatedAt: '2026-12-21T00:00:00.000Z',
  },
];

export function buildDefaultStorageBoxes(): StorageBox[] {
  return [
    {
      format: STORAGE_BOX_FORMAT,
      id: '01JFMBOX000000000000000001',
      code: 'BOX-F1-A1',
      title: 'Plasmids & Viral Vectors Box A1',
      facility: 'Main Lab Room 412',
      freezerName: 'Freezer 1 (-80 C)',
      shelfRack: 'Shelf 2 · Rack A',
      temperatureC: -80,
      rows: 9,
      cols: 9,
      slots: [
        {
          rowIdx: 0,
          colIdx: 0,
          slotLabel: 'A1',
          entityCode: 'PLAS-0001',
          tubeLabel: 'PLAS-0001 (pAAV-CaMKIIa-EGFP)',
          placedBy: 'Lab Inventory',
          placedAt: '2026-12-20T14:00:00.000Z',
        },
        {
          rowIdx: 0,
          colIdx: 1,
          slotLabel: 'A2',
          entityCode: 'SAMP-0001',
          tubeLabel: 'SAMP-0001 (CA1 Slice Lysate)',
          placedBy: 'Lab Inventory',
          placedAt: '2026-12-20T15:30:00.000Z',
        },
      ],
      updatedAt: '2026-12-20T15:30:00.000Z',
    },
    {
      format: STORAGE_BOX_FORMAT,
      id: '01JFMBOX000000000000000002',
      code: 'BOX-F2-B1',
      title: 'Antibodies & Enzymes Box B1',
      facility: 'Main Lab Room 412',
      freezerName: 'Freezer 2 (-20 C)',
      shelfRack: 'Top Shelf · Rack B',
      temperatureC: -20,
      rows: 9,
      cols: 9,
      slots: [
        {
          rowIdx: 1,
          colIdx: 2,
          slotLabel: 'B3',
          entityCode: 'ANTB-0001',
          tubeLabel: 'ANTB-0001 (Anti-GluA1)',
          placedBy: 'Lab Inventory',
          placedAt: '2026-12-19T10:00:00.000Z',
        },
      ],
      updatedAt: '2026-12-19T10:00:00.000Z',
    },
  ];
}

export function buildDefaultRegistryEntities(): RegistryEntity[] {
  return [
    {
      format: REGISTRY_ENTITY_FORMAT,
      id: '01JFMENT000000000000000001',
      code: 'PLAS-0001',
      entityType: 'plasmid',
      name: 'pAAV-CaMKIIa-EGFP',
      supplier: 'Addgene',
      catalogSku: '50469',
      lotNumber: 'AG-2026-114',
      rrid: 'Addgene_50469',
      quantityValue: 85,
      quantityUnit: 'uL',
      parentCodes: [],
      boxCode: 'BOX-F1-A1',
      slotLabel: 'A1',
      notes: '1.1 ug/uL endotoxin-free maxiprep in TE pH 8.0.',
      stockHistory: [],
      createdAt: '2026-12-18T12:00:00.000Z',
      updatedAt: '2026-12-20T14:00:00.000Z',
    },
    {
      format: REGISTRY_ENTITY_FORMAT,
      id: '01JFMENT000000000000000002',
      code: 'MICE-0001',
      entityType: 'animal',
      name: 'C57BL/6J Cohort Mouse #14 (Male, P56)',
      supplier: 'Jackson Laboratory',
      catalogSku: '000664',
      rrid: 'IMSR_JAX:000664',
      quantityValue: 1,
      quantityUnit: 'subject',
      parentCodes: [],
      notes: 'Group-housed 12h light/dark cycle, IACUC Protocol #2026-041.',
      stockHistory: [],
      createdAt: '2026-12-18T12:00:00.000Z',
      updatedAt: '2026-12-18T12:00:00.000Z',
    },
    {
      format: REGISTRY_ENTITY_FORMAT,
      id: '01JFMENT000000000000000003',
      code: 'SAMP-0001',
      entityType: 'sample',
      name: 'Right Dorsal CA1 Hippocampal Slice Prep',
      lotNumber: 'PREP-20261220',
      quantityValue: 4,
      quantityUnit: 'slices',
      parentCodes: ['MICE-0001', 'PLAS-0001'],
      boxCode: 'BOX-F1-A1',
      slotLabel: 'A2',
      notes: 'Derived from @MICE-0001 21 days post @PLAS-0001 stereotaxic injection.',
      stockHistory: [],
      createdAt: '2026-12-20T15:30:00.000Z',
      updatedAt: '2026-12-20T15:30:00.000Z',
    },
    {
      format: REGISTRY_ENTITY_FORMAT,
      id: '01JFMENT000000000000000004',
      code: 'ANTB-0001',
      entityType: 'antibody',
      name: 'Rabbit Anti-GluA1 Monoclonal Antibody',
      supplier: 'Abcam',
      catalogSku: 'ab109450',
      lotNumber: 'GR342991-4',
      rrid: 'AB_10860361',
      expiresOn: '2027-09-30',
      quantityValue: 90,
      quantityUnit: 'uL',
      parentCodes: [],
      boxCode: 'BOX-F2-B1',
      slotLabel: 'B3',
      stockHistory: [],
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: '2026-12-19T10:00:00.000Z',
    },
    {
      format: REGISTRY_ENTITY_FORMAT,
      id: '01JFMENT000000000000000005',
      code: 'CHEM-0001',
      entityType: 'chemical',
      name: 'Artificial CSF (ACSF) 1x Oxygenated Stock',
      supplier: 'Lab Prep',
      catalogSku: 'ACSF-300',
      lotNumber: 'LOT-20261221',
      expiresOn: '2026-12-28',
      quantityValue: 2000,
      quantityUnit: 'mL',
      parentCodes: [],
      stockHistory: [],
      createdAt: '2026-12-21T08:00:00.000Z',
      updatedAt: '2026-12-21T08:00:00.000Z',
    },
    {
      format: REGISTRY_ENTITY_FORMAT,
      id: '01JFMENT000000000000000006',
      code: 'EQUP-0001',
      entityType: 'equipment',
      name: 'ConductScience Mouse Elevated Plus Maze',
      supplier: 'ConductScience',
      catalogSku: 'CS-EPM-M01',
      quantityValue: 1,
      quantityUnit: 'unit',
      parentCodes: [],
      notes: '350 x 50 mm arms, 150 mm closed walls, 500 mm matte non-reflective stand.',
      stockHistory: [],
      createdAt: '2026-12-15T09:00:00.000Z',
      updatedAt: '2026-12-15T09:00:00.000Z',
    },
  ];
}
