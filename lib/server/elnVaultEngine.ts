/**
 * Self-Hosted Open-Source ConductScience Notebook Vault Engine (`elnVaultEngine.ts`).
 *
 * Implements the dual-layer canonical file + rebuildable SQLite FTS5 architecture from
 * `docs/OPEN_ELN_SPEC.md` (`1.1.0`):
 * - Canonical human-readable files on disk under `.notebook/`:
 *   - `projects/<project>/entries/<YYYY>/<MM>/<workDate>-<slug>-<id6>/entry.json`, `entry.md`, `blocks.json`, `state.json`
 *   - `projects/<project>/protocols/<slug>.protocol.json`
 *   - `registry/entities/<CODE>.json` & `registry/locations/<BOX>.json`
 *   - `blobs/<sha2>/<sha256>` (content-addressed deduplicated binary attachments)
 *   - `.research/lab-notebook/manifests/<id>/v<N>.json`, `chains/web.jsonl`, `timestamps/web.jsonl`
 * - Embedded SQLite FTS5 + relational index (`.research/index.sqlite` via built-in `node:sqlite`,
 *   with automatic in-memory fallback on older Node runtimes) and `reindexVaultFromDisk()`
 * - Zero-dependency local `crypto.scrypt` user accounts, HTTP-only signed session cookies,
 *   4 project roles (`admin | researcher | witness | viewer`), and OIDC config discovery
 * - Hard `409 ENTRY_VERSION_LOCKED` immutability on signed versions and two-person witnessing
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  STARTER_PROTOCOL_TEMPLATES,
  buildBenchEntryManifestFiles,
  buildDefaultRegistryEntities,
  buildDefaultStorageBoxes,
  buildEntryJsonContract,
  compileEntryMarkdownFile,
  generateUlid,
  type BenchEntry,
  type ProtocolTemplate,
  type RegistryEntity,
  type StorageBox,
} from '@/lib/labNotebook/elnDomain';
import { serializeTimestampRecordLine } from '@/lib/labNotebook/rfc3161';

export type ProjectRole = 'admin' | 'researcher' | 'witness' | 'viewer';

export interface LocalVaultUser {
  id: string;
  email: string;
  displayName: string;
  orcid?: string;
  role: ProjectRole;
  createdAt: string;
}

interface StoredUserRow extends LocalVaultUser {
  passwordSalt: string;
  passwordHash: string;
}

export class VaultEntryLockedError extends Error {
  readonly code = 'ENTRY_VERSION_LOCKED';
  constructor(message: string) {
    super(message);
    this.name = 'VaultEntryLockedError';
  }
}

export function resolveVaultRootDir(overrideDir?: string): string {
  if (overrideDir) return path.resolve(overrideDir);
  const configured = process.env.NOTEBOOK_DATA_DIR || process.env.LAB_NOTEBOOK_DATA_DIR;
  if (configured) return path.resolve(process.cwd(), configured);
  const legacy = path.resolve(process.cwd(), '.labnotebook');
  if (fs.existsSync(legacy) && !fs.existsSync(path.resolve(process.cwd(), '.notebook'))) {
    return legacy;
  }
  return path.resolve(process.cwd(), '.notebook');
}

function ensureVaultFolders(rootDir: string): void {
  const dirs = [
    path.join(rootDir, 'projects', 'general-lab', 'entries'),
    path.join(rootDir, 'projects', 'general-lab', 'protocols'),
    path.join(rootDir, 'documents'),
    path.join(rootDir, 'registry', 'entities'),
    path.join(rootDir, 'registry', 'locations'),
    path.join(rootDir, 'blobs'),
    path.join(rootDir, '.research', 'lab-notebook', 'manifests'),
    path.join(rootDir, '.research', 'lab-notebook', 'chains'),
    path.join(rootDir, '.research', 'lab-notebook', 'timestamps'),
  ];
  for (const d of dirs) fs.mkdirSync(d, { recursive: true });
}

interface SqliteDbLike {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...args: unknown[]): unknown;
    get(...args: unknown[]): Record<string, unknown> | undefined;
    all(...args: unknown[]): Array<Record<string, unknown>>;
  };
}

const sqliteCache = new Map<string, SqliteDbLike | null>();

function openVaultSqlite(rootDir: string): SqliteDbLike | null {
  ensureVaultFolders(rootDir);
  const dbPath = path.join(rootDir, '.research', 'index.sqlite');
  if (sqliteCache.has(dbPath)) return sqliteCache.get(dbPath) ?? null;

  try {
    const req = createRequire(import.meta.url);
    const mod = req('node:sqlite') as { DatabaseSync: new (p: string) => SqliteDbLike };
    const db = new mod.DatabaseSync(dbPath);
    db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        orcid TEXT,
        role TEXT NOT NULL DEFAULT 'researcher',
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS entries (
        id TEXT PRIMARY KEY,
        project_slug TEXT NOT NULL,
        slug TEXT NOT NULL,
        title TEXT NOT NULL,
        work_date TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_email TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL,
        current_version INTEGER NOT NULL,
        disk_dir TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS entry_versions (
        entry_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        manifest_sha256 TEXT NOT NULL,
        sign_seal_sha256 TEXT NOT NULL,
        witness_seal_sha256 TEXT,
        tsa_gen_time TEXT,
        signed_at TEXT NOT NULL,
        PRIMARY KEY (entry_id, version)
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(
        entry_id UNINDEXED,
        title,
        tags,
        body
      );
      CREATE TABLE IF NOT EXISTS registry_entities (
        code TEXT PRIMARY KEY,
        id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        name TEXT NOT NULL,
        box_code TEXT,
        slot_label TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS entity_lineage (
        parent_code TEXT NOT NULL,
        child_code TEXT NOT NULL,
        PRIMARY KEY (parent_code, child_code)
      );
      CREATE TABLE IF NOT EXISTS storage_slots (
        box_code TEXT NOT NULL,
        row_idx INTEGER NOT NULL,
        col_idx INTEGER NOT NULL,
        entity_code TEXT NOT NULL,
        PRIMARY KEY (box_code, row_idx, col_idx)
      );
      CREATE TABLE IF NOT EXISTS blobs (
        sha256 TEXT PRIMARY KEY,
        byte_size INTEGER NOT NULL,
        media_type TEXT NOT NULL,
        original_filename TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    sqliteCache.set(dbPath, db);
    return db;
  } catch {
    sqliteCache.set(dbPath, null);
    return null;
  }
}

function entryDiskFolder(rootDir: string, entry: Pick<BenchEntry, 'id' | 'projectSlug' | 'workDate' | 'slug'>): string {
  const proj = (entry.projectSlug || 'general-lab').replace(/[^a-zA-Z0-9._-]/g, '_');
  const ymMatch = /^(\d{4})-(\d{2})/.exec(entry.workDate || '');
  const yyyy = ymMatch ? ymMatch[1] : '2026';
  const mm = ymMatch ? ymMatch[2] : '12';
  const folderName = `${entry.workDate || '2026-12-21'}-${entry.slug || 'entry'}-${entry.id.slice(-6)}`;
  return path.join(rootDir, 'projects', proj, 'entries', yyyy, mm, folderName);
}

function walkEntryStateFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const found: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) found.push(...walkEntryStateFiles(full));
    else if (ent.isFile() && ent.name === 'state.json') found.push(full);
  }
  return found;
}

function indexEntryInSqlite(db: SqliteDbLike | null, entry: BenchEntry, folder: string): void {
  if (!db) return;
  db.prepare(
    `INSERT INTO entries (id, project_slug, slug, title, work_date, author_name, author_email, state, current_version, disk_dir, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       project_slug = excluded.project_slug,
       slug = excluded.slug,
       title = excluded.title,
       work_date = excluded.work_date,
       state = excluded.state,
       current_version = excluded.current_version,
       disk_dir = excluded.disk_dir,
       updated_at = excluded.updated_at`
  ).run(
    entry.id,
    entry.projectSlug || 'general-lab',
    entry.slug,
    entry.title,
    entry.workDate,
    entry.author.name,
    entry.author.account || '',
    entry.state,
    entry.currentVersion,
    folder,
    entry.updatedAt
  );

  db.prepare(`DELETE FROM entries_fts WHERE entry_id = ?`).run(entry.id);
  db.prepare(`INSERT INTO entries_fts (entry_id, title, tags, body) VALUES (?, ?, ?, ?)`).run(
    entry.id,
    entry.title,
    entry.tags.join(' '),
    compileEntryMarkdownFile(entry)
  );

  for (const ver of entry.versions) {
    db.prepare(
      `INSERT INTO entry_versions (entry_id, version, manifest_sha256, sign_seal_sha256, witness_seal_sha256, tsa_gen_time, signed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(entry_id, version) DO UPDATE SET
         witness_seal_sha256 = excluded.witness_seal_sha256,
         tsa_gen_time = excluded.tsa_gen_time`
    ).run(
      entry.id,
      ver.version,
      ver.manifestHash,
      ver.signEnvelope.sealHash,
      ver.witnessEnvelope?.sealHash ?? null,
      ver.timestampGenTimeIso ?? null,
      ver.signEnvelope.seal.signedAt
    );
  }
}

/**
 * Reconstructs `index.sqlite` purely from canonical files on disk under `.notebook/`.
 */
export function reindexVaultFromDisk(overrideDir?: string): {
  entriesIndexed: number;
  entitiesIndexed: number;
  boxesIndexed: number;
  sqliteEnabled: boolean;
} {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const db = openVaultSqlite(root);

  if (db) {
    db.exec(`
      DELETE FROM entries;
      DELETE FROM entry_versions;
      DELETE FROM entries_fts;
      DELETE FROM registry_entities;
      DELETE FROM entity_lineage;
      DELETE FROM storage_slots;
    `);
  }

  const stateFiles = walkEntryStateFiles(path.join(root, 'projects'));
  let entriesIndexed = 0;
  for (const sf of stateFiles) {
    try {
      const entry = JSON.parse(fs.readFileSync(sf, 'utf8')) as BenchEntry;
      if (entry && entry.id) {
        indexEntryInSqlite(db, entry, path.dirname(sf));
        entriesIndexed += 1;
      }
    } catch {
      // Skip malformed manually edited file
    }
  }

  const entities = listVaultRegistryEntities(root);
  if (db) {
    for (const ent of entities) {
      db.prepare(
        `INSERT OR REPLACE INTO registry_entities (code, id, entity_type, name, box_code, slot_label, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(ent.code, ent.id, ent.entityType, ent.name, ent.boxCode ?? null, ent.slotLabel ?? null, ent.updatedAt);
      for (const parent of ent.parentCodes || []) {
        db.prepare(`INSERT OR IGNORE INTO entity_lineage (parent_code, child_code) VALUES (?, ?)`).run(
          parent.toUpperCase(),
          ent.code.toUpperCase()
        );
      }
    }
  }

  const boxes = listVaultStorageBoxes(root);
  if (db) {
    for (const box of boxes) {
      for (const s of box.slots || []) {
        db.prepare(
          `INSERT OR REPLACE INTO storage_slots (box_code, row_idx, col_idx, entity_code) VALUES (?, ?, ?, ?)`
        ).run(box.code, s.rowIdx, s.colIdx, s.entityCode);
      }
    }
  }

  return {
    entriesIndexed,
    entitiesIndexed: entities.length,
    boxesIndexed: boxes.length,
    sqliteEnabled: Boolean(db),
  };
}

export function listVaultEntries(overrideDir?: string, searchQuery?: string): BenchEntry[] {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const db = openVaultSqlite(root);
  const q = (searchQuery || '').trim();

  if (db && q) {
    try {
      const safeFts = q.replace(/[^a-zA-Z0-9_-]+/g, ' ').trim();
      if (safeFts) {
        const rows = db
          .prepare(
            `SELECT e.disk_dir FROM entries_fts f
             JOIN entries e ON e.id = f.entry_id
             WHERE entries_fts MATCH ?
             ORDER BY e.work_date DESC, e.updated_at DESC LIMIT 100`
          )
          .all(`${safeFts}*`);
        const matched: BenchEntry[] = [];
        for (const r of rows) {
          const fp = path.join(String(r.disk_dir), 'state.json');
          if (fs.existsSync(fp)) {
            matched.push(JSON.parse(fs.readFileSync(fp, 'utf8')) as BenchEntry);
          }
        }
        return matched;
      }
    } catch {
      // Fall back to full scan below
    }
  }

  const stateFiles = walkEntryStateFiles(path.join(root, 'projects'));
  const entries: BenchEntry[] = [];
  for (const sf of stateFiles) {
    try {
      const parsed = JSON.parse(fs.readFileSync(sf, 'utf8')) as BenchEntry;
      if (parsed && parsed.id) {
        if (
          !q ||
          parsed.title.toLowerCase().includes(q.toLowerCase()) ||
          parsed.bodyMarkdown.toLowerCase().includes(q.toLowerCase()) ||
          parsed.tags.some((t) => t.toLowerCase().includes(q.toLowerCase()))
        ) {
          entries.push(parsed);
        }
      }
    } catch {
      // Ignore corrupt file
    }
  }
  return entries.sort((a, b) => {
    const d = b.workDate.localeCompare(a.workDate);
    return d !== 0 ? d : b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function getVaultEntryById(id: string, overrideDir?: string): BenchEntry | null {
  const root = resolveVaultRootDir(overrideDir);
  const db = openVaultSqlite(root);
  if (db) {
    const row = db.prepare(`SELECT disk_dir FROM entries WHERE id = ?`).get(id);
    if (row?.disk_dir) {
      const fp = path.join(String(row.disk_dir), 'state.json');
      if (fs.existsSync(fp)) {
        return JSON.parse(fs.readFileSync(fp, 'utf8')) as BenchEntry;
      }
    }
  }
  const all = listVaultEntries(root);
  return all.find((e) => e.id === id) ?? null;
}

export async function saveVaultEntry(
  entry: BenchEntry,
  options?: { overrideDir?: string; allowWitnessTransition?: boolean }
): Promise<BenchEntry> {
  const root = resolveVaultRootDir(options?.overrideDir);
  ensureVaultFolders(root);
  const db = openVaultSqlite(root);

  const existing = getVaultEntryById(entry.id, root);
  if (existing && existing.state !== 'draft') {
    const isValidAmend =
      entry.currentVersion > existing.currentVersion &&
      typeof entry.amendReason === 'string' &&
      entry.amendReason.trim().length >= 8;
    if (!options?.allowWitnessTransition && !isValidAmend) {
      throw new VaultEntryLockedError(
        `Entry ${entry.id} v${existing.currentVersion} is signed and locked. Use Amend to create v${existing.currentVersion + 1}.`
      );
    }
  }

  const nextEntry: BenchEntry = {
    ...entry,
    updatedAt: new Date().toISOString(),
  };

  const folder = entryDiskFolder(root, nextEntry);
  fs.mkdirSync(folder, { recursive: true });

  // Write canonical format-1 files on disk
  const { entryJsonText, entryMdText, blocksJsonText } = await buildBenchEntryManifestFiles(nextEntry);
  fs.writeFileSync(path.join(folder, 'entry.json'), entryJsonText, 'utf8');
  fs.writeFileSync(path.join(folder, 'entry.md'), entryMdText, 'utf8');
  fs.writeFileSync(path.join(folder, 'blocks.json'), blocksJsonText, 'utf8');
  fs.writeFileSync(path.join(folder, 'state.json'), `${JSON.stringify(nextEntry, null, 2)}\n`, 'utf8');

  // Persist cryptographic manifests, seal chain lines, and RFC 3161 timestamps
  const chainFile = path.join(root, '.research', 'lab-notebook', 'chains', 'web.jsonl');
  const existingChain = fs.existsSync(chainFile) ? fs.readFileSync(chainFile, 'utf8') : '';
  const tsFile = path.join(root, '.research', 'lab-notebook', 'timestamps', 'web.jsonl');
  const existingTs = fs.existsSync(tsFile) ? fs.readFileSync(tsFile, 'utf8') : '';

  for (const ver of nextEntry.versions) {
    const mDir = path.join(root, '.research', 'lab-notebook', 'manifests', nextEntry.id);
    fs.mkdirSync(mDir, { recursive: true });
    fs.writeFileSync(
      path.join(mDir, `v${ver.version}.json`),
      `${JSON.stringify(ver.manifest, null, 2)}\n`,
      'utf8'
    );
    if (!existingChain.includes(ver.signEnvelope.sealLine)) {
      fs.appendFileSync(chainFile, `${ver.signEnvelope.sealLine}\n`, 'utf8');
    }
    if (ver.witnessEnvelope && !existingChain.includes(ver.witnessEnvelope.sealLine)) {
      fs.appendFileSync(chainFile, `${ver.witnessEnvelope.sealLine}\n`, 'utf8');
    }
    if (ver.timestampRecord) {
      const tsLine = serializeTimestampRecordLine(ver.timestampRecord);
      if (!existingTs.includes(tsLine)) {
        fs.appendFileSync(tsFile, `${tsLine}\n`, 'utf8');
      }
    }
  }

  indexEntryInSqlite(db, nextEntry, folder);
  return nextEntry;
}

export function deleteVaultDraftEntry(id: string, overrideDir?: string): { deleted: boolean; locked: boolean } {
  const root = resolveVaultRootDir(overrideDir);
  const existing = getVaultEntryById(id, root);
  if (!existing) return { deleted: false, locked: false };
  if (existing.state !== 'draft') return { deleted: false, locked: true };

  const folder = entryDiskFolder(root, existing);
  if (fs.existsSync(folder)) {
    fs.rmSync(folder, { recursive: true, force: true });
  }
  const db = openVaultSqlite(root);
  if (db) {
    db.prepare(`DELETE FROM entries WHERE id = ?`).run(id);
    db.prepare(`DELETE FROM entries_fts WHERE entry_id = ?`).run(id);
  }
  return { deleted: true, locked: false };
}

export function putVaultBlob(
  bytes: Uint8Array,
  meta: { fileName: string; mediaType: string; expectedSha256?: string },
  overrideDir?: string
): { sha256: string; byteSize: number; fileName: string; mediaType: string } {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  if (meta.expectedSha256 && meta.expectedSha256.trim().toLowerCase() !== digest) {
    throw new Error(`Blob SHA-256 mismatch: expected ${meta.expectedSha256}, computed ${digest}.`);
  }
  const subDir = path.join(root, 'blobs', digest.slice(0, 2));
  fs.mkdirSync(subDir, { recursive: true });
  const target = path.join(subDir, digest);
  if (!fs.existsSync(target)) {
    const tmp = `${target}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, bytes);
    fs.renameSync(tmp, target);
  }

  const db = openVaultSqlite(root);
  if (db) {
    db.prepare(
      `INSERT OR IGNORE INTO blobs (sha256, byte_size, media_type, original_filename, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      digest,
      bytes.byteLength,
      meta.mediaType || 'application/octet-stream',
      meta.fileName || 'attachment.bin',
      new Date().toISOString()
    );
  }

  return {
    sha256: digest,
    byteSize: bytes.byteLength,
    fileName: meta.fileName || 'attachment.bin',
    mediaType: meta.mediaType || 'application/octet-stream',
  };
}

export function getVaultBlob(
  sha256: string,
  overrideDir?: string
): { bytes: Buffer; mediaType: string; fileName: string } | null {
  const clean = sha256.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) return null;
  const root = resolveVaultRootDir(overrideDir);
  const fp = path.join(root, 'blobs', clean.slice(0, 2), clean);
  if (!fs.existsSync(fp)) return null;
  const db = openVaultSqlite(root);
  const row = db?.prepare(`SELECT media_type, original_filename FROM blobs WHERE sha256 = ?`).get(clean);
  return {
    bytes: fs.readFileSync(fp),
    mediaType: String(row?.media_type || 'application/octet-stream'),
    fileName: String(row?.original_filename || clean),
  };
}

export function listVaultProtocols(overrideDir?: string): ProtocolTemplate[] {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const dir = path.join(root, 'projects', 'general-lab', 'protocols');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.protocol.json'));
  if (files.length === 0) {
    for (const p of STARTER_PROTOCOL_TEMPLATES) {
      fs.writeFileSync(path.join(dir, `${p.slug}.protocol.json`), `${JSON.stringify(p, null, 2)}\n`, 'utf8');
    }
    return [...STARTER_PROTOCOL_TEMPLATES];
  }
  const out: ProtocolTemplate[] = [];
  for (const f of files) {
    try {
      out.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as ProtocolTemplate);
    } catch {
      // Skip invalid
    }
  }
  return out;
}

export function saveVaultProtocol(protocol: ProtocolTemplate, overrideDir?: string): ProtocolTemplate {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const dir = path.join(root, 'projects', 'general-lab', 'protocols');
  const next = { ...protocol, updatedAt: new Date().toISOString() };
  const safeSlug = (next.slug || 'protocol').replace(/[^a-zA-Z0-9._-]/g, '_');
  fs.writeFileSync(path.join(dir, `${safeSlug}.protocol.json`), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}

export function listVaultRegistryEntities(overrideDir?: string): RegistryEntity[] {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const dir = path.join(root, 'registry', 'entities');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  if (files.length === 0) {
    const defaults = buildDefaultRegistryEntities();
    saveVaultRegistryEntities(defaults, root);
    return defaults;
  }
  const out: RegistryEntity[] = [];
  for (const f of files) {
    try {
      out.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as RegistryEntity);
    } catch {
      // Skip
    }
  }
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

export function saveVaultRegistryEntities(
  entities: ReadonlyArray<RegistryEntity>,
  overrideDir?: string
): RegistryEntity[] {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const dir = path.join(root, 'registry', 'entities');
  const db = openVaultSqlite(root);
  const saved: RegistryEntity[] = [];

  for (const ent of entities) {
    const code = ent.code.trim().toUpperCase();
    const next: RegistryEntity = { ...ent, code, updatedAt: new Date().toISOString() };
    fs.writeFileSync(path.join(dir, `${code}.json`), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    if (db) {
      db.prepare(
        `INSERT OR REPLACE INTO registry_entities (code, id, entity_type, name, box_code, slot_label, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(code, next.id, next.entityType, next.name, next.boxCode ?? null, next.slotLabel ?? null, next.updatedAt);
      db.prepare(`DELETE FROM entity_lineage WHERE child_code = ?`).run(code);
      for (const p of next.parentCodes || []) {
        db.prepare(`INSERT OR IGNORE INTO entity_lineage (parent_code, child_code) VALUES (?, ?)`).run(
          p.toUpperCase(),
          code
        );
      }
    }
    saved.push(next);
  }
  return saved;
}

export function listVaultStorageBoxes(overrideDir?: string): StorageBox[] {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const dir = path.join(root, 'registry', 'locations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  if (files.length === 0) {
    const defaults = buildDefaultStorageBoxes();
    for (const b of defaults) saveVaultStorageBox(b, root);
    return defaults;
  }
  const out: StorageBox[] = [];
  for (const f of files) {
    try {
      out.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as StorageBox);
    } catch {
      // Skip
    }
  }
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

export function saveVaultStorageBox(box: StorageBox, overrideDir?: string): StorageBox {
  const root = resolveVaultRootDir(overrideDir);
  ensureVaultFolders(root);
  const code = box.code.trim().toUpperCase();

  // Enforce unique slot occupancy
  const seen = new Set<string>();
  for (const s of box.slots || []) {
    const key = `${s.rowIdx}:${s.colIdx}`;
    if (seen.has(key)) {
      throw new Error(`Cryobox ${code} slot (${s.slotLabel}) is already occupied.`);
    }
    seen.add(key);
  }

  const next: StorageBox = { ...box, code, updatedAt: new Date().toISOString() };
  fs.writeFileSync(
    path.join(root, 'registry', 'locations', `${code}.json`),
    `${JSON.stringify(next, null, 2)}\n`,
    'utf8'
  );

  const db = openVaultSqlite(root);
  if (db) {
    db.prepare(`DELETE FROM storage_slots WHERE box_code = ?`).run(code);
    for (const s of next.slots || []) {
      db.prepare(
        `INSERT INTO storage_slots (box_code, row_idx, col_idx, entity_code) VALUES (?, ?, ?, ?)`
      ).run(code, s.rowIdx, s.colIdx, s.entityCode);
    }
  }
  return next;
}

// Local scrypt authentication + HTTP-only HMAC session token
function usersJsonPath(root: string): string {
  return path.join(root, '.research', 'users.json');
}

function readLocalUsers(root: string): StoredUserRow[] {
  const fp = usersJsonPath(root);
  if (!fs.existsSync(fp)) return [];
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf8')) as StoredUserRow[];
  } catch {
    return [];
  }
}

function writeLocalUsers(root: string, users: StoredUserRow[]): void {
  fs.writeFileSync(usersJsonPath(root), `${JSON.stringify(users, null, 2)}\n`, 'utf8');
}

function sessionSecret(root: string): string {
  if (process.env.NOTEBOOK_SESSION_SECRET) return process.env.NOTEBOOK_SESSION_SECRET;
  const secretFile = path.join(root, '.research', 'session.key');
  if (fs.existsSync(secretFile)) return fs.readFileSync(secretFile, 'utf8').trim();
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

export function registerLocalVaultUser(params: {
  email: string;
  displayName: string;
  password: string;
  orcid?: string;
  role?: ProjectRole;
  overrideDir?: string;
}): { user: LocalVaultUser; sessionToken: string } {
  const root = resolveVaultRootDir(params.overrideDir);
  ensureVaultFolders(root);
  const email = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (params.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  const users = readLocalUsers(root);
  if (users.some((u) => u.email === email)) {
    throw new Error('An account with that email already exists.');
  }
  const role: ProjectRole = users.length === 0 ? 'admin' : params.role || 'researcher';
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(params.password, salt, 64).toString('hex');
  const row: StoredUserRow = {
    id: generateUlid(),
    email,
    displayName: params.displayName.trim() || email.split('@')[0],
    orcid: params.orcid?.trim() || undefined,
    role,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };
  users.push(row);
  writeLocalUsers(root, users);

  const db = openVaultSqlite(root);
  if (db) {
    db.prepare(
      `INSERT OR REPLACE INTO users (id, email, display_name, orcid, role, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(row.id, row.email, row.displayName, row.orcid ?? null, row.role, row.passwordSalt, row.passwordHash, row.createdAt);
  }

  const user: LocalVaultUser = {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    orcid: row.orcid,
    role: row.role,
    createdAt: row.createdAt,
  };
  return { user, sessionToken: signSessionToken(user, root) };
}

export function loginLocalVaultUser(params: {
  email: string;
  password: string;
  overrideDir?: string;
}): { user: LocalVaultUser; sessionToken: string } {
  const root = resolveVaultRootDir(params.overrideDir);
  const email = params.email.trim().toLowerCase();
  const users = readLocalUsers(root);
  const found = users.find((u) => u.email === email);
  if (!found) throw new Error('Invalid email or password.');
  const candidate = crypto.scryptSync(params.password, found.passwordSalt, 64);
  const expected = Buffer.from(found.passwordHash, 'hex');
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    throw new Error('Invalid email or password.');
  }
  const user: LocalVaultUser = {
    id: found.id,
    email: found.email,
    displayName: found.displayName,
    orcid: found.orcid,
    role: found.role,
    createdAt: found.createdAt,
  };
  return { user, sessionToken: signSessionToken(user, root) };
}

function signSessionToken(user: LocalVaultUser, root: string): string {
  const payload = Buffer.from(
    JSON.stringify({ id: user.id, email: user.email, exp: Date.now() + 30 * 86400_000 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret(root)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyVaultSessionToken(token: string | undefined | null, overrideDir?: string): LocalVaultUser | null {
  if (!token || !token.includes('.')) return null;
  const root = resolveVaultRootDir(overrideDir);
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', sessionSecret(root)).update(payload).digest('base64url');
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      id: string;
      email: string;
      exp: number;
    };
    if (parsed.exp < Date.now()) return null;
    const found = readLocalUsers(root).find((u) => u.id === parsed.id);
    if (!found) return null;
    return {
      id: found.id,
      email: found.email,
      displayName: found.displayName,
      orcid: found.orcid,
      role: found.role,
      createdAt: found.createdAt,
    };
  } catch {
    return null;
  }
}

export function listLocalVaultUsers(overrideDir?: string): LocalVaultUser[] {
  const root = resolveVaultRootDir(overrideDir);
  return readLocalUsers(root).map((u) => ({
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    orcid: u.orcid,
    role: u.role,
    createdAt: u.createdAt,
  }));
}
