#!/usr/bin/env node
/**
 * ConductScience Lab Notebook CLI (`lab-notebook`) — Zero runtime dependencies.
 *
 * Commands:
 *   lab-notebook pack <sourceDir> [-o <out.labitem.zip>] [--title "..."] [--source "..."]
 *   lab-notebook verify <archive.labitem.zip>
 *   lab-notebook inspect <archive.labitem.zip>
 *   lab-notebook contracts
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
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
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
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
    source: options.source || existingItem.source || 'conductscience-lab-notebook-cli',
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
    archiveSha256,
    totalEntries: files.size,
    verifiedFileCount: verifiedCount,
    item,
    errors,
  };
}

function printHelp() {
  console.log(`ConductScience Lab Notebook CLI (Apache-2.0)

Usage:
  lab-notebook pack <folder> [-o <output.labitem.zip>] [--title "..."] [--source "..."]
  lab-notebook verify <file.labitem.zip>
  lab-notebook inspect <file.labitem.zip>
  lab-notebook contracts

Hosted workspace & cloud sync: https://conductscience.org/notebook`);
}

function runCli(argv) {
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

  if (cmd === 'pack') {
    const src = argv[3];
    if (!src) {
      console.error('Usage: lab-notebook pack <folder> [-o <output.labitem.zip>]');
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
      console.error(`Usage: lab-notebook ${cmd} <file.labitem.zip>`);
      process.exit(1);
    }
    const report = verifyLabItemArchive(target);
    console.log(JSON.stringify(report, null, 2));
    if (cmd === 'verify' && !report.valid) process.exit(1);
    return;
  }

  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli(process.argv);
}
