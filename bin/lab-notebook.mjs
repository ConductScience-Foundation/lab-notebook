#!/usr/bin/env node
/**
 * ConductScience Notebook CLI (`notebook` / `lab-notebook`) — Zero runtime dependencies.
 *
 * Commands:
 *   notebook init [vaultDir]
 *   notebook reindex [vaultDir]
 *   notebook entry new --title "..." [--date YYYY-MM-DD] [--author "..."] [--dir <vaultDir>]
 *   notebook entry list [--dir <vaultDir>]
 *   notebook entry sign <entryId> [--signer "..."] [--email "..."] [--tsa https://freetsa.org/tsr] [--dir <vaultDir>]
 *   notebook entry witness <entryId> --signer "..." [--email "..."] [--dir <vaultDir>]
 *   notebook export-eln [--dir <vaultDir>] [-o <out.eln>]
 *   notebook import-eln <archive.eln | benchling.zip> [--dir <vaultDir>]
 *   notebook verify <vaultDir | archive.eln | file.labitem.zip>
 *   notebook pack <sourceDir> [-o <out.labitem.zip>] [--title "..."] [--source "..."]
 *   notebook inspect <archive.labitem.zip>
 *   notebook contracts
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

// CRC-32 table for standard PKZIP archives
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

export function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function generateUlid(nowMs = Date.now()) {
  let t = Math.max(0, Math.floor(nowMs));
  const timeChars = new Array(10);
  for (let i = 9; i >= 0; i--) {
    timeChars[i] = CROCKFORD[t % 32];
    t = Math.floor(t / 32);
  }
  const rand = crypto.randomBytes(10);
  const randChars = [];
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < 10; i++) {
    acc = (acc << 8) | rand[i];
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      randChars.push(CROCKFORD[(acc >>> bits) & 31]);
    }
  }
  return `${timeChars.join('')}${randChars.slice(0, 16).join('')}`;
}

export function canonicalizeJson(value) {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new Error('RFC 8785 integer required.');
    return String(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalizeJson).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(value[k])}`).join(',')}}`;
  }
  throw new Error('Unsupported JSON type.');
}

export function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const compressed = zlib.deflateRawSync(raw);
    const useDeflate = compressed.length < raw.length;
    const payload = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, payload);
    centralParts.push(central);
    offset += local.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

export function readZipBuffer(zipBuf) {
  let eocdPos = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) throw new Error('Invalid ZIP archive: End of Central Directory not found.');

  const totalEntries = zipBuf.readUInt16LE(eocdPos + 10);
  const centralOffset = zipBuf.readUInt32LE(eocdPos + 16);
  const files = new Map();
  let ptr = centralOffset;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (zipBuf.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error('Corrupt Central Directory header in ZIP archive.');
    }
    const method = zipBuf.readUInt16LE(ptr + 10);
    const expectedCrc = zipBuf.readUInt32LE(ptr + 16);
    const compSize = zipBuf.readUInt32LE(ptr + 20);
    const uncompSize = zipBuf.readUInt32LE(ptr + 24);
    const nameLen = zipBuf.readUInt16LE(ptr + 28);
    const extraLen = zipBuf.readUInt16LE(ptr + 30);
    const commentLen = zipBuf.readUInt16LE(ptr + 32);
    const localOffset = zipBuf.readUInt32LE(ptr + 42);
    const name = zipBuf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    if (name.includes('..') || path.isAbsolute(name)) {
      throw new Error(`Unsafe path in ZIP archive: ${name}`);
    }

    if (zipBuf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`Missing local header for ${name}`);
    }
    const localNameLen = zipBuf.readUInt16LE(localOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = zipBuf.subarray(dataStart, dataStart + compSize);

    let data;
    if (method === 0) data = Buffer.from(rawSlice);
    else if (method === 8) data = zlib.inflateRawSync(rawSlice);
    else throw new Error(`Unsupported ZIP compression method ${method} on ${name}`);

    if (data.length !== uncompSize) {
      throw new Error(`Size mismatch on ${name}: expected ${uncompSize}, got ${data.length}`);
    }
    if (crc32(data) !== expectedCrc) {
      throw new Error(`CRC-32 mismatch on ${name}`);
    }
    files.set(name, data);
  }
  return files;
}

function collectDirectoryFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) results.push(...collectDirectoryFiles(full, base));
    else if (ent.isFile()) {
      results.push({
        rel: path.relative(base, full).split(path.sep).join('/'),
        abs: full,
      });
    }
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel));
}

export function packLabItemDirectory(sourceDir, options = {}) {
  const absDir = path.resolve(sourceDir);
  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
    throw new Error(`Source directory does not exist: ${absDir}`);
  }

  const rawFiles = collectDirectoryFiles(absDir).filter(
    (f) => f.rel !== 'item.json' && f.rel !== 'CHECKSUMS.sha256'
  );
  const existingItemPath = path.join(absDir, 'item.json');
  const existingItem = fs.existsSync(existingItemPath)
    ? JSON.parse(fs.readFileSync(existingItemPath, 'utf8'))
    : {};

  const attachments = [];
  const entries = [];

  for (const f of rawFiles) {
    const buf = fs.readFileSync(f.abs);
    const digest = sha256Hex(buf);
    const archivePath = f.rel.startsWith('files/') ? f.rel : `files/${f.rel}`;
    attachments.push({
      name: path.basename(f.rel),
      path: archivePath,
      bytes: buf.length,
      sha256: digest,
    });
    entries.push({ name: archivePath, data: buf });
  }

  const itemManifest = {
    format: 'conductscience.lab-notebook.item/1',
    id: existingItem.id || `item-${crypto.randomUUID()}`,
    title: options.title || existingItem.title || path.basename(absDir),
    source: options.source || existingItem.source || 'conductscience-notebook-cli',
    createdAt: existingItem.createdAt || new Date().toISOString(),
    summary: options.summary || existingItem.summary || `${attachments.length} attachment(s) packaged offline.`,
    files: attachments,
  };

  const itemBuf = Buffer.from(`${JSON.stringify(itemManifest, null, 2)}\n`, 'utf8');
  const checksumLines = [
    `${sha256Hex(itemBuf)}  item.json`,
    ...attachments.map((a) => `${a.sha256}  ${a.path}`),
  ];
  const checksumsBuf = Buffer.from(`${checksumLines.join('\n')}\n`, 'utf8');

  const allEntries = [
    { name: 'item.json', data: itemBuf },
    { name: 'CHECKSUMS.sha256', data: checksumsBuf },
    ...entries,
  ];
  const zipBuf = createZipBuffer(allEntries);
  return { zipBuf, itemManifest, archiveSha256: sha256Hex(zipBuf) };
}

export function verifyLabItemArchive(archivePath) {
  const abs = path.resolve(archivePath);
  const zipBuf = fs.readFileSync(abs);
  const archiveSha256 = sha256Hex(zipBuf);
  const files = readZipBuffer(zipBuf);

  const errors = [];
  if (!files.has('item.json')) {
    errors.push('Missing required item.json manifest at archive root.');
    return { valid: false, archiveSha256, errors, item: null, verifiedFileCount: 0 };
  }

  let item = null;
  try {
    item = JSON.parse(files.get('item.json').toString('utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in item.json: ${err.message}`);
    return { valid: false, archiveSha256, errors, item: null, verifiedFileCount: 0 };
  }

  if (!item.format || !String(item.format).startsWith('conductscience.lab-notebook.')) {
    errors.push(`Unrecognized item.json format "${item.format || ''}" (expected conductscience.lab-notebook.item/1).`);
  }
  if (!item.title || typeof item.title !== 'string') {
    errors.push('item.json is missing a non-empty string "title".');
  }

  let verifiedCount = 0;
  const declaredFiles = Array.isArray(item.files) ? item.files : [];
  for (const f of declaredFiles) {
    const p = f.path || `files/${f.name}`;
    if (!files.has(p)) {
      errors.push(`Declared attachment missing from archive: ${p}`);
      continue;
    }
    const actualSha = sha256Hex(files.get(p));
    if (f.sha256 && f.sha256.toLowerCase() !== actualSha) {
      errors.push(`SHA-256 mismatch for ${p}: declared ${f.sha256}, actual ${actualSha}`);
      continue;
    }
    verifiedCount++;
  }

  if (files.has('CHECKSUMS.sha256')) {
    const lines = files
      .get('CHECKSUMS.sha256')
      .toString('utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      const m = /^([a-fA-F0-9]{64})\s+\*?(.+)$/.exec(line);
      if (!m) continue;
      const [, expected, relPath] = m;
      if (!files.has(relPath)) {
        errors.push(`CHECKSUMS.sha256 entry missing from archive: ${relPath}`);
      } else if (sha256Hex(files.get(relPath)) !== expected.toLowerCase()) {
        errors.push(`CHECKSUMS.sha256 digest mismatch on ${relPath}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    kind: 'labitem.zip',
    archiveSha256,
    totalEntries: files.size,
    verifiedFileCount: verifiedCount,
    item,
    errors,
  };
}

// ---------- Vault, Ed25519 Seal, RFC 3161 TSA & .eln RO-Crate Operations ----------

export function resolveCliVaultDir(overrideDir) {
  if (overrideDir) return path.resolve(overrideDir);
  if (process.env.NOTEBOOK_DATA_DIR) return path.resolve(process.env.NOTEBOOK_DATA_DIR);
  if (process.env.NOTEBOOK_DIR) return path.resolve(process.env.NOTEBOOK_DIR);
  if (process.env.LAB_NOTEBOOK_DATA_DIR) return path.resolve(process.env.LAB_NOTEBOOK_DATA_DIR);
  if (fs.existsSync(path.resolve('.labnotebook')) && !fs.existsSync(path.resolve('.notebook'))) {
    return path.resolve('.labnotebook');
  }
  return path.resolve('.notebook');
}

export function initVaultDir(vaultDir) {
  const root = resolveCliVaultDir(vaultDir);
  const dirs = [
    path.join(root, 'projects', 'general-lab', 'entries'),
    path.join(root, 'projects', 'general-lab', 'protocols'),
    path.join(root, 'documents'),
    path.join(root, 'registry', 'entities'),
    path.join(root, 'registry', 'locations'),
    path.join(root, 'blobs'),
    path.join(root, '.research', 'lab-notebook', 'manifests'),
    path.join(root, '.research', 'lab-notebook', 'chains'),
    path.join(root, '.research', 'lab-notebook', 'timestamps'),
  ];
  for (const d of dirs) fs.mkdirSync(d, { recursive: true });
  return root;
}

export function listCliEntries(vaultDir) {
  const root = resolveCliVaultDir(vaultDir);
  const files = collectDirectoryFiles(path.join(root, 'projects')).filter((f) =>
    f.rel.endsWith('/state.json')
  );
  const out = [];
  for (const f of files) {
    try {
      const parsed = JSON.parse(fs.readFileSync(f.abs, 'utf8'));
      if (parsed && parsed.id) out.push({ entry: parsed, folder: path.dirname(f.abs) });
    } catch {
      // Skip
    }
  }
  return out.sort((a, b) => String(b.entry.workDate || '').localeCompare(String(a.entry.workDate || '')));
}

export function reindexCliVault(vaultDir) {
  const root = initVaultDir(vaultDir);
  const entries = listCliEntries(root);
  const entDir = path.join(root, 'registry', 'entities');
  const entities = fs.existsSync(entDir)
    ? fs.readdirSync(entDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(entDir, f), 'utf8')))
    : [];

  let sqliteRebuilt = false;
  try {
    const req = createRequire(import.meta.url);
    const { DatabaseSync } = req('node:sqlite');
    const db = new DatabaseSync(path.join(root, '.research', 'index.sqlite'));
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS entries (
          id TEXT PRIMARY KEY, project_slug TEXT, slug TEXT, title TEXT, work_date TEXT,
          author_name TEXT, author_email TEXT, state TEXT, current_version INTEGER, disk_dir TEXT, updated_at TEXT
        );
        CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(entry_id UNINDEXED, title, tags, body);
        DELETE FROM entries;
        DELETE FROM entries_fts;
      `);
      for (const { entry, folder } of entries) {
        db.prepare(`INSERT INTO entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
          entry.id,
          entry.projectSlug || 'general-lab',
          entry.slug || 'entry',
          entry.title,
          entry.workDate,
          entry.author?.name || '',
          entry.author?.account || '',
          entry.state || 'draft',
          entry.currentVersion || 1,
          folder,
          entry.updatedAt || ''
        );
        db.prepare(`INSERT INTO entries_fts VALUES (?, ?, ?, ?)`).run(
          entry.id,
          entry.title,
          (entry.tags || []).join(' '),
          entry.bodyMarkdown || ''
        );
      }
      sqliteRebuilt = true;
    } finally {
      db.close();
    }
  } catch {
    sqliteRebuilt = false;
  }

  return {
    ok: true,
    vaultDir: root,
    entriesIndexed: entries.length,
    entitiesIndexed: entities.length,
    sqliteRebuilt,
  };
}

export function createCliDraftEntry({
  vaultDir,
  title,
  workDate,
  authorName = 'Local Researcher',
  authorEmail = '',
}) {
  const root = initVaultDir(vaultDir);
  const id = generateUlid();
  const date = workDate || new Date().toISOString().slice(0, 10);
  const cleanTitle = title || 'Untitled Bench Entry';
  const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'entry';
  const [yyyy, mm] = date.split('-');
  const folder = path.join(root, 'projects', 'general-lab', 'entries', yyyy || '2026', mm || '12', `${date}-${slug}-${id.slice(-6)}`);
  fs.mkdirSync(folder, { recursive: true });

  const entryJson = {
    format: 'conductscience.lab-notebook.entry/1',
    id,
    title: cleanTitle,
    workDate: date,
    author: { account: authorEmail || null, name: authorName || 'Local Researcher' },
    template: 'experiment',
    tags: [],
  };
  const bodyMd = `# ${cleanTitle}\n\nRecorded on ${date}.\n`;
  const blocksJson = { protocolRun: null, assayTables: [], sequences: [], reactions: [], figures: [] };
  const stateObj = {
    ...entryJson,
    projectSlug: 'general-lab',
    slug,
    state: 'draft',
    currentVersion: 1,
    bodyMarkdown: bodyMd,
    materials: [],
    assayTables: [],
    attachments: [],
    sequences: [],
    reactions: [],
    figures: [],
    versions: [],
    updatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(folder, 'entry.json'), `${JSON.stringify(entryJson, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(folder, 'entry.md'), bodyMd, 'utf8');
  fs.writeFileSync(path.join(folder, 'blocks.json'), `${JSON.stringify(blocksJson, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(folder, 'state.json'), `${JSON.stringify(stateObj, null, 2)}\n`, 'utf8');
  reindexCliVault(root);
  return { entry: stateObj, folder };
}

function loadOrCreateCliEd25519Key(keyPath) {
  const target = keyPath
    ? path.resolve(keyPath)
    : path.join(os.homedir(), '.notebook', 'ed25519-keypair.json');
  if (fs.existsSync(target)) {
    const j = JSON.parse(fs.readFileSync(target, 'utf8'));
    return {
      privateKey: crypto.createPrivateKey({ key: j.privateJwk, format: 'jwk' }),
      publicKey: crypto.createPublicKey({ key: j.publicJwk, format: 'jwk' }),
      publicKeyRawB64u: j.publicKeyRawB64u,
    };
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicJwk = publicKey.export({ format: 'jwk' });
  const privateJwk = privateKey.export({ format: 'jwk' });
  fs.writeFileSync(
    target,
    `${JSON.stringify({ publicJwk, privateJwk, publicKeyRawB64u: publicJwk.x }, null, 2)}\n`,
    { encoding: 'utf8', mode: 0o600 }
  );
  return { privateKey, publicKey, publicKeyRawB64u: publicJwk.x };
}

function derLen(n) {
  if (n < 0x80) return Buffer.from([n]);
  const b = [];
  let x = n;
  while (x > 0) {
    b.unshift(x & 0xff);
    x = Math.floor(x / 256);
  }
  return Buffer.from([0x80 | b.length, ...b]);
}
function derTlv(tag, body) {
  return Buffer.concat([Buffer.from([tag]), derLen(body.length), body]);
}

async function queryRfc3161Cli(sealHashHex, seq, tsaUrl = 'https://freetsa.org/tsr') {
  const OID_SHA256 = Buffer.from([0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01]);
  const hashBuf = Buffer.from(sealHashHex, 'hex');
  const nonce = crypto.randomBytes(8);
  nonce[0] &= 0x7f;
  if (nonce.every((b) => b === 0)) nonce[7] = 1;
  const algId = derTlv(0x30, Buffer.concat([derTlv(0x06, OID_SHA256), Buffer.from([0x05, 0x00])]));
  const imprint = derTlv(0x30, Buffer.concat([algId, derTlv(0x04, hashBuf)]));
  const reqDer = derTlv(
    0x30,
    Buffer.concat([derTlv(0x02, Buffer.from([1])), imprint, derTlv(0x02, nonce), derTlv(0x01, Buffer.from([0xff]))])
  );
  try {
    const res = await fetch(tsaUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/timestamp-query', Accept: 'application/timestamp-reply' },
      body: reqDer,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const respBuf = Buffer.from(await res.arrayBuffer());
    return {
      record: {
        format: 'conductscience.lab-notebook.timestamp/1',
        chain: 'web',
        seq,
        seal: sealHashHex,
        token: respBuf.toString('base64url'),
      },
      authority: 'external-rfc3161',
    };
  } catch {
    return null;
  }
}

export async function signOrWitnessCliEntry({
  vaultDir,
  entryId,
  kind,
  signerName = 'Local Researcher',
  signerEmail = '',
  keyPath = '',
  tsaUrl = 'https://freetsa.org/tsr',
}) {
  const root = initVaultDir(vaultDir);
  const all = listCliEntries(root);
  const found = all.find((x) => x.entry.id === entryId || x.entry.slug === entryId);
  if (!found) throw new Error(`Entry not found: ${entryId}`);
  const { entry, folder } = found;

  const chainFile = path.join(root, '.research', 'lab-notebook', 'chains', 'web.jsonl');
  const chainLines = fs.existsSync(chainFile)
    ? fs.readFileSync(chainFile, 'utf8').split(/\r?\n/).filter(Boolean)
    : [];
  const prevSealHash = chainLines.length > 0 ? sha256Hex(Buffer.from(chainLines[chainLines.length - 1], 'utf8')) : null;
  const seq = chainLines.length + 1;

  const keys = loadOrCreateCliEd25519Key(keyPath);
  const signer = { account: signerEmail || null, name: signerName || 'Local Researcher' };

  if (kind === 'witness') {
    if (entry.state === 'draft' || !entry.versions?.length) {
      throw new Error('Entry must be signed before witnessing.');
    }
    const ver = entry.versions[entry.versions.length - 1];
    const authorAcct = (ver.signEnvelope.seal.signer.account || '').toLowerCase();
    const witAcct = (signer.account || '').toLowerCase();
    if (
      (authorAcct && witAcct && authorAcct === witAcct) ||
      (!authorAcct && !witAcct && ver.signEnvelope.seal.signer.name.toLowerCase() === signer.name.toLowerCase())
    ) {
      throw new Error('Two-person witnessing requires an independent colleague (author cannot witness own entry).');
    }
    const seal = {
      format: 'conductscience.lab-notebook.seal/1',
      chain: 'web',
      seq,
      prev: prevSealHash,
      kind: 'witness',
      entry: entry.id,
      version: ver.version,
      manifest: ver.manifestHash,
      signer,
      meaning: 'I have read and understood this entry.',
      signedAt: new Date().toISOString(),
    };
    const sealLine = canonicalizeJson(seal);
    const sealHash = sha256Hex(Buffer.from(sealLine, 'utf8'));
    const sig = crypto.sign(null, Buffer.from(sealLine, 'utf8'), keys.privateKey).toString('base64url');
    ver.witnessEnvelope = {
      seal,
      sealLine,
      sealHash,
      manifest: ver.manifest,
      manifestHash: ver.manifestHash,
      signature: sig,
      publicKey: keys.publicKeyRawB64u,
      signatureAlg: 'Ed25519',
    };
    entry.state = 'witnessed';
    entry.updatedAt = seal.signedAt;
    fs.appendFileSync(chainFile, `${sealLine}\n`, 'utf8');
    fs.writeFileSync(path.join(folder, 'state.json'), `${JSON.stringify(entry, null, 2)}\n`, 'utf8');
    reindexCliVault(root);
    return { ok: true, entryId: entry.id, state: entry.state, sealHash };
  }

  if (entry.state !== 'draft') {
    throw new Error(`Entry ${entry.id} v${entry.currentVersion} is already signed.`);
  }
  const entryJsonBuf = fs.readFileSync(path.join(folder, 'entry.json'));
  const entryMdBuf = fs.readFileSync(path.join(folder, 'entry.md'));
  const blocksBuf = fs.readFileSync(path.join(folder, 'blocks.json'));
  const manifest = {
    format: 'conductscience.lab-notebook.manifest/1',
    notebook: entry.projectSlug || 'general-lab',
    entry: entry.id,
    version: entry.currentVersion || 1,
    author: signer,
    workDate: entry.workDate,
    files: [
      { path: 'blocks.json', sha256: sha256Hex(blocksBuf), size: blocksBuf.length },
      { path: 'entry.json', sha256: sha256Hex(entryJsonBuf), size: entryJsonBuf.length },
      { path: 'entry.md', sha256: sha256Hex(entryMdBuf), size: entryMdBuf.length },
    ],
    amends: entry.amends ?? null,
    reason: entry.amendReason ?? null,
  };
  const manifestHash = sha256Hex(Buffer.from(canonicalizeJson(manifest), 'utf8'));
  const seal = {
    format: 'conductscience.lab-notebook.seal/1',
    chain: 'web',
    seq,
    prev: prevSealHash,
    kind: 'sign',
    entry: entry.id,
    version: manifest.version,
    manifest: manifestHash,
    signer,
    meaning: 'I did this work, and this entry is an accurate record of it.',
    signedAt: new Date().toISOString(),
  };
  const sealLine = canonicalizeJson(seal);
  const sealHash = sha256Hex(Buffer.from(sealLine, 'utf8'));
  const sig = crypto.sign(null, Buffer.from(sealLine, 'utf8'), keys.privateKey).toString('base64url');

  const mDir = path.join(root, '.research', 'lab-notebook', 'manifests', entry.id);
  fs.mkdirSync(mDir, { recursive: true });
  fs.writeFileSync(path.join(mDir, `v${manifest.version}.json`), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.appendFileSync(chainFile, `${sealLine}\n`, 'utf8');

  const tsa = await queryRfc3161Cli(sealHash, seq, tsaUrl);
  if (tsa) {
    fs.appendFileSync(
      path.join(root, '.research', 'lab-notebook', 'timestamps', 'web.jsonl'),
      `${canonicalizeJson(tsa.record)}\n`,
      'utf8'
    );
  }

  entry.state = 'signed';
  entry.versions = [
    ...(entry.versions || []),
    {
      version: manifest.version,
      manifest,
      manifestHash,
      signEnvelope: {
        seal,
        sealLine,
        sealHash,
        manifest,
        manifestHash,
        signature: sig,
        publicKey: keys.publicKeyRawB64u,
        signatureAlg: 'Ed25519',
      },
      timestampRecord: tsa?.record,
      timestampAuthority: tsa?.authority,
      snapshot: { title: entry.title, workDate: entry.workDate, tags: entry.tags, bodyMarkdown: entry.bodyMarkdown, materials: entry.materials || [], assayTables: entry.assayTables || [], attachments: entry.attachments || [], sequences: entry.sequences || [], reactions: entry.reactions || [], figures: entry.figures || [] },
    },
  ];
  entry.updatedAt = seal.signedAt;
  fs.writeFileSync(path.join(folder, 'state.json'), `${JSON.stringify(entry, null, 2)}\n`, 'utf8');
  reindexCliVault(root);
  return { ok: true, entryId: entry.id, version: manifest.version, manifestHash, sealHash, timestamped: Boolean(tsa) };
}

export function verifyAnyTarget(targetPath) {
  const abs = path.resolve(targetPath);
  if (!fs.existsSync(abs)) throw new Error(`Target does not exist: ${abs}`);

  if (fs.statSync(abs).isDirectory()) {
    const chainFile = path.join(abs, '.research', 'lab-notebook', 'chains', 'web.jsonl');
    const lines = fs.existsSync(chainFile)
      ? fs.readFileSync(chainFile, 'utf8').split(/\r?\n/).filter(Boolean)
      : [];
    const errors = [];
    let prevHash = null;
    lines.forEach((line, idx) => {
      try {
        const seal = JSON.parse(line);
        if (seal.seq !== idx + 1) errors.push(`Seal #${idx + 1} has seq ${seal.seq}`);
        if ((seal.prev ?? null) !== prevHash) errors.push(`Seal #${idx + 1} prev hash link broken`);
        prevHash = sha256Hex(Buffer.from(line, 'utf8'));
      } catch (e) {
        errors.push(`Corrupt seal line ${idx + 1}: ${e.message}`);
      }
    });
    const entries = listCliEntries(abs);
    return {
      valid: errors.length === 0,
      kind: 'vault-directory',
      vaultDir: abs,
      entriesCount: entries.length,
      sealsVerified: lines.length,
      headSealHash: prevHash,
      errors,
    };
  }

  const zipBuf = fs.readFileSync(abs);
  const files = readZipBuffer(zipBuf);
  const roKey = Array.from(files.keys()).find((k) => /(?:^|\/)ro-crate-metadata\.json$/i.test(k));
  if (roKey) {
    const errors = [];
    const ro = JSON.parse(files.get(roKey).toString('utf8'));
    const rootPrefix = roKey.slice(0, roKey.length - 'ro-crate-metadata.json'.length);
    const graph = Array.isArray(ro['@graph']) ? ro['@graph'] : [];
    let verifiedFiles = 0;
    for (const node of graph) {
      if (node['@type'] === 'File' && typeof node['@id'] === 'string' && typeof node.sha256 === 'string') {
        const rel = `${rootPrefix}${node['@id'].replace(/^\.\//, '')}`;
        if (!files.has(rel)) {
          errors.push(`RO-Crate File missing from .eln archive: ${rel}`);
        } else if (sha256Hex(files.get(rel)) !== node.sha256.toLowerCase()) {
          errors.push(`SHA-256 mismatch on ${rel}`);
        } else {
          verifiedFiles++;
        }
      }
    }
    return {
      valid: errors.length === 0,
      kind: 'eln-ro-crate',
      archiveSha256: sha256Hex(zipBuf),
      totalEntries: files.size,
      verifiedFileCount: verifiedFiles,
      errors,
    };
  }

  return verifyLabItemArchive(abs);
}

export function exportCliElnArchive(vaultDir, outPath) {
  const root = resolveCliVaultDir(vaultDir);
  const entries = listCliEntries(root);
  const rootPrefix = 'conductscience-notebook/';
  const zipEntries = [];
  const graph = [
    {
      '@id': 'ro-crate-metadata.json',
      '@type': 'CreativeWork',
      conformsTo: { '@id': 'https://w3id.org/ro/crate/1.1' },
      about: { '@id': './' },
    },
  ];
  const hasPart = [];

  for (const { entry, folder } of entries) {
    const relDir = `entries/${entry.workDate}-${entry.slug || 'entry'}-${entry.id.slice(-6)}/`;
    hasPart.push({ '@id': `./${relDir}` });
    const entryParts = [];
    for (const fname of ['entry.json', 'entry.md', 'blocks.json']) {
      const fp = path.join(folder, fname);
      if (!fs.existsSync(fp)) continue;
      const buf = fs.readFileSync(fp);
      zipEntries.push({ name: `${rootPrefix}${relDir}${fname}`, data: buf });
      entryParts.push({ '@id': `./${relDir}${fname}` });
      graph.push({
        '@id': `./${relDir}${fname}`,
        '@type': 'File',
        name: fname,
        contentSize: String(buf.length),
        sha256: sha256Hex(buf),
      });
    }
    graph.push({
      '@id': `./${relDir}`,
      '@type': 'Dataset',
      identifier: entry.id,
      name: entry.title,
      dateCreated: entry.workDate,
      hasPart: entryParts,
    });
  }

  graph.splice(1, 0, {
    '@id': './',
    '@type': 'Dataset',
    name: 'ConductScience Notebook Vault Export',
    datePublished: new Date().toISOString(),
    hasPart,
  });

  const roBuf = Buffer.from(`${JSON.stringify({ '@context': 'https://w3id.org/ro/crate/1.1/context', '@graph': graph }, null, 2)}\n`, 'utf8');
  zipEntries.unshift({ name: `${rootPrefix}ro-crate-metadata.json`, data: roBuf });

  const zipBuf = createZipBuffer(zipEntries);
  const absOut = path.resolve(outPath || 'notebook-export.eln');
  fs.writeFileSync(absOut, zipBuf);
  return { ok: true, output: absOut, bytes: zipBuf.length, sha256: sha256Hex(zipBuf), entriesExported: entries.length };
}

export function importCliElnArchive(archivePath, vaultDir) {
  const root = initVaultDir(vaultDir);
  const zipBuf = fs.readFileSync(path.resolve(archivePath));
  const files = readZipBuffer(zipBuf);
  const roKey = Array.from(files.keys()).find((k) => /(?:^|\/)ro-crate-metadata\.json$/i.test(k));
  let importedCount = 0;

  if (roKey) {
    const rootPrefix = roKey.slice(0, roKey.length - 'ro-crate-metadata.json'.length);
    const ro = JSON.parse(files.get(roKey).toString('utf8'));
    const graph = Array.isArray(ro['@graph']) ? ro['@graph'] : [];
    for (const node of graph) {
      if (node['@type'] === 'Dataset' && node['@id'] !== './') {
        const rel = String(node['@id'] || '').replace(/^\.\//, '');
        const mdKey = `${rootPrefix}${rel}${rel.endsWith('/') ? '' : '/'}entry.md`;
        const htmlKey = Array.from(files.keys()).find(
          (k) => k.startsWith(`${rootPrefix}${rel}`) && (k.endsWith('.html') || k.endsWith('.md'))
        );
        const rawText = files.has(mdKey)
          ? files.get(mdKey).toString('utf8')
          : htmlKey
            ? files.get(htmlKey).toString('utf8').replace(/<[^>]+>/g, '')
            : '';
        const created = createCliDraftEntry({
          vaultDir: root,
          title: String(node.name || 'Imported Entry'),
          workDate: /^\d{4}-\d{2}-\d{2}/.test(String(node.dateCreated || ''))
            ? String(node.dateCreated).slice(0, 10)
            : new Date().toISOString().slice(0, 10),
        });
        if (rawText) {
          fs.writeFileSync(path.join(created.folder, 'entry.md'), rawText, 'utf8');
          created.entry.bodyMarkdown = rawText;
          created.entry.imported = {
            id: String(node.identifier || node['@id']),
            author: 'Imported Author',
            system: 'RO-Crate .eln',
            created: String(node.dateCreated || ''),
            modified: String(node.dateModified || node.dateCreated || ''),
            sha256: sha256Hex(Buffer.from(rawText, 'utf8')),
          };
          fs.writeFileSync(path.join(created.folder, 'state.json'), `${JSON.stringify(created.entry, null, 2)}\n`, 'utf8');
        }
        importedCount++;
      }
    }
  }
  reindexCliVault(root);
  return { ok: true, vaultDir: root, entriesImported: importedCount };
}

function getFlag(argv, flag) {
  const idx = argv.indexOf(flag);
  return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : undefined;
}

function printHelp() {
  console.log(`ConductScience Notebook CLI (Apache-2.0)

Usage:
  notebook init [vaultDir]
  notebook reindex [vaultDir]
  notebook entry new --title "..." [--date YYYY-MM-DD] [--author "..."] [--dir <vaultDir>]
  notebook entry list [--dir <vaultDir>]
  notebook entry sign <entryId> [--signer "..."] [--email "..."] [--tsa https://freetsa.org/tsr] [--dir <vaultDir>]
  notebook entry witness <entryId> --signer "..." [--email "..."] [--dir <vaultDir>]
  notebook export-eln [--dir <vaultDir>] [-o <output.eln>]
  notebook import-eln <archive.eln> [--dir <vaultDir>]
  notebook verify <vaultDir | archive.eln | file.labitem.zip>
  notebook pack <folder> [-o <output.labitem.zip>] [--title "..."] [--source "..."]
  notebook inspect <file.labitem.zip>
  notebook contracts

Canonical hosted workspace: https://conductscience.org/notebook`);
}

async function runCli(argv) {
  const cmd = argv[2];
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printHelp();
    return;
  }

  if (cmd === 'contracts') {
    const cDir = path.join(REPO_ROOT, 'contracts', 'lab-notebook');
    const schemas = fs.existsSync(cDir) ? fs.readdirSync(cDir).filter((f) => f.endsWith('.json')).sort() : [];
    console.log(JSON.stringify({ contractsDir: cDir, schemas }, null, 2));
    return;
  }

  if (cmd === 'init') {
    const root = initVaultDir(argv[3]);
    const stats = reindexCliVault(root);
    console.log(JSON.stringify(stats, null, 2));
    return;
  }

  if (cmd === 'reindex') {
    console.log(JSON.stringify(reindexCliVault(argv[3]), null, 2));
    return;
  }

  if (cmd === 'entry') {
    const sub = argv[3];
    const vaultDir = getFlag(argv, '--dir');
    if (sub === 'list') {
      const list = listCliEntries(vaultDir).map(({ entry }) => ({
        id: entry.id,
        workDate: entry.workDate,
        title: entry.title,
        state: entry.state,
        version: entry.currentVersion,
      }));
      console.log(JSON.stringify({ entries: list }, null, 2));
      return;
    }
    if (sub === 'new') {
      const res = createCliDraftEntry({
        vaultDir,
        title: getFlag(argv, '--title') || 'Bench Run',
        workDate: getFlag(argv, '--date'),
        authorName: getFlag(argv, '--author'),
        authorEmail: getFlag(argv, '--email'),
      });
      console.log(JSON.stringify({ ok: true, id: res.entry.id, folder: res.folder }, null, 2));
      return;
    }
    if (sub === 'sign' || sub === 'witness') {
      const entryId = argv[4];
      if (!entryId) throw new Error(`Usage: notebook entry ${sub} <entryId>`);
      const res = await signOrWitnessCliEntry({
        vaultDir,
        entryId,
        kind: sub,
        signerName: getFlag(argv, '--signer'),
        signerEmail: getFlag(argv, '--email'),
        keyPath: getFlag(argv, '--key'),
        tsaUrl: getFlag(argv, '--tsa'),
      });
      console.log(JSON.stringify(res, null, 2));
      return;
    }
    throw new Error(`Unknown entry subcommand: ${sub}`);
  }

  if (cmd === 'export-eln') {
    const vaultDir = getFlag(argv, '--dir');
    const outPath = getFlag(argv, '-o') || getFlag(argv, '--out') || 'notebook-export.eln';
    console.log(JSON.stringify(exportCliElnArchive(vaultDir, outPath), null, 2));
    return;
  }

  if (cmd === 'import-eln') {
    const target = argv[3];
    if (!target) throw new Error('Usage: notebook import-eln <archive.eln> [--dir <vaultDir>]');
    console.log(JSON.stringify(importCliElnArchive(target, getFlag(argv, '--dir')), null, 2));
    return;
  }

  if (cmd === 'pack') {
    const src = argv[3];
    if (!src) {
      console.error('Usage: notebook pack <folder> [-o <output.labitem.zip>]');
      process.exit(1);
    }
    let outPath = `${path.basename(path.resolve(src))}.labitem.zip`;
    let title;
    let source;
    for (let i = 4; i < argv.length; i++) {
      if ((argv[i] === '-o' || argv[i] === '--output') && argv[i + 1]) outPath = argv[++i];
      else if (argv[i] === '--title' && argv[i + 1]) title = argv[++i];
      else if (argv[i] === '--source' && argv[i + 1]) source = argv[++i];
    }
    const { zipBuf, itemManifest, archiveSha256 } = packLabItemDirectory(src, { title, source });
    const absOut = path.resolve(outPath);
    fs.writeFileSync(absOut, zipBuf);
    console.log(
      JSON.stringify(
        {
          ok: true,
          output: absOut,
          bytes: zipBuf.length,
          sha256: archiveSha256,
          title: itemManifest.title,
          attachments: itemManifest.files.length,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'verify' || cmd === 'inspect') {
    const target = argv[3];
    if (!target) {
      console.error(`Usage: notebook ${cmd} <vaultDir | archive.eln | file.labitem.zip>`);
      process.exit(1);
    }
    const report = verifyAnyTarget(target);
    console.log(JSON.stringify(report, null, 2));
    if (cmd === 'verify' && !report.valid) process.exit(1);
    return;
  }

  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli(process.argv).catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
