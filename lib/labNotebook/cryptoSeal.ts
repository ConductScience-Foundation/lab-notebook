/**
 * ConductScience Lab Notebook Cryptographic Entry Signing & Hash-Chained Seal Verification.
 *
 * Pure TypeScript Web Crypto implementation compatible with Lab Notebook format-1 records
 * (`conductscience.lab-notebook.manifest/1` and `conductscience.lab-notebook.seal/1`):
 * - RFC 8785 JSON Canonicalization Scheme (JCS) over safe integers and UTF-16 sorted keys
 * - SHA-256 content manifest over manuscript sections and title
 * - Append-only `prev`-hash-linked seal chain (`sign` | `witness` | `import`)
 * - Ed25519 keypair generation, signing, and verification via `crypto.subtle`
 *   with automatic fallback detection when Ed25519 is unavailable in older runtimes
 * - Offline `verifySealChain()` auditor for tamper detection
 */

import { SECTION_ORDER, type SectionKey } from '@/components/labNotebook/labNotebookData';

export const MANIFEST_FORMAT = 'conductscience.lab-notebook.manifest/1' as const;
export const SEAL_FORMAT = 'conductscience.lab-notebook.seal/1' as const;
export const WEB_CHAIN = 'web' as const;

export const SIGN_MEANING = 'I did this work, and this entry is an accurate record of it.' as const;
export const WITNESS_MEANING = 'I have read and understood this entry.' as const;
export const IMPORT_MEANING =
  'I imported this record from another system. Its authors and dates come from that system.' as const;
export const HARDWARE_ATTEST_MEANING =
  'Captured and signed automatically by the paired laboratory acquisition system before post-capture editing.' as const;

export type SealKind = 'sign' | 'witness' | 'import' | 'hardware_attest';

export interface SealAccount {
  account: string | null;
  name: string;
}

export interface ManifestFileEntry {
  path: string;
  sha256: string;
  size: number;
}

export interface ManifestAmends {
  version: number;
  manifest: string;
}

export interface CryptoManifestRecord {
  format: typeof MANIFEST_FORMAT;
  notebook: string;
  entry: string;
  version: number;
  author: SealAccount;
  workDate: string;
  files: ManifestFileEntry[];
  amends: ManifestAmends | null;
  reason: string | null;
}

export interface CryptoSealRecord {
  format: typeof SEAL_FORMAT;
  chain: string;
  seq: number;
  prev: string | null;
  kind: SealKind;
  entry: string;
  version: number;
  manifest: string;
  signer: SealAccount;
  meaning: string;
  signedAt: string;
}

export interface CryptoSealEnvelope {
  seal: CryptoSealRecord;
  sealLine: string;
  sealHash: string;
  manifest: CryptoManifestRecord;
  manifestHash: string;
  signature: string | null;
  publicKey: string | null;
  signatureAlg: 'Ed25519' | 'sha256-chain-only';
}

export type CanonicalJsonErrorCode =
  | 'fraction'
  | 'unsafe-integer'
  | 'lone-surrogate'
  | 'unsupported-type'
  | 'too-deep'
  | 'bad-json'
  | 'not-canonical';

export class CanonicalJsonError extends Error {
  constructor(
    readonly code: CanonicalJsonErrorCode,
    options?: ErrorOptions
  ) {
    super(code, options);
    this.name = 'CanonicalJsonError';
  }
}

export class Base64UrlError extends Error {
  constructor(readonly code: 'character' | 'length' | 'trailing-bits') {
    super(code);
    this.name = 'Base64UrlError';
  }
}

const MAX_DEPTH = 64;
const NUMBER_CHARACTER = /[-+.\deE]/;
const CANONICAL_INTEGER = /^-?(?:0|[1-9]\d*)$/;
const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const ED25519 = { name: 'Ed25519' } as const;

function isWellFormedString(text: string): boolean {
  const maybeNative = (text as string & { isWellFormed?: () => boolean }).isWellFormed;
  if (typeof maybeNative === 'function') {
    return maybeNative.call(text);
  }
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i += 1;
      } else {
        return false;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false;
    }
  }
  return true;
}

function writeString(text: string): string {
  if (!isWellFormedString(text)) throw new CanonicalJsonError('lone-surrogate');
  return JSON.stringify(text);
}

function writeNumber(value: number): string {
  if (Number.isSafeInteger(value)) return String(value);
  if (Number.isInteger(value)) throw new CanonicalJsonError('unsafe-integer');
  throw new CanonicalJsonError(Number.isFinite(value) ? 'fraction' : 'unsupported-type');
}

function writeCanonical(value: unknown, open: Set<object>): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return writeNumber(value);
  if (typeof value === 'string') return writeString(value);
  if (typeof value !== 'object') throw new CanonicalJsonError('unsupported-type');

  const isArray = Array.isArray(value);
  if (!isArray) {
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new CanonicalJsonError('unsupported-type');
    }
  }
  if (open.has(value)) throw new CanonicalJsonError('unsupported-type');
  if (open.size === MAX_DEPTH) throw new CanonicalJsonError('too-deep');

  open.add(value);
  let output: string;
  if (isArray) {
    output = `[${Array.from(value, (item: unknown) => writeCanonical(item, open)).join(',')}]`;
  } else {
    const record = value as Record<string, unknown>;
    const members = Object.keys(record)
      .sort()
      .map((key) => `${writeString(key)}:${writeCanonical(record[key], open)}`);
    output = `{${members.join(',')}}`;
  }
  open.delete(value);
  return output;
}

function stringEnd(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length && text[index] !== '"') {
    index += text[index] === '\\' ? 2 : 1;
  }
  return index + 1;
}

function changesMeaning(text: string): boolean {
  let found = false;
  const open: Array<Set<string> | null> = [];
  let atKey = false;
  let index = 0;

  while (index < text.length) {
    const ch = text[index];
    if (ch === '"') {
      const end = stringEnd(text, index);
      const token = text.slice(index, end);
      const content = token.includes('\\') ? (JSON.parse(token) as string) : token.slice(1, -1);
      if (!isWellFormedString(token) || !isWellFormedString(content)) {
        throw new CanonicalJsonError('bad-json');
      }
      const keys = open[open.length - 1];
      if (atKey && keys) {
        if (keys.has(content)) found = true;
        keys.add(content);
        atKey = false;
      }
      index = end;
    } else if (ch === '-' || (ch >= '0' && ch <= '9')) {
      let end = index + 1;
      while (end < text.length && NUMBER_CHARACTER.test(text[end])) end += 1;
      const token = text.slice(index, end);
      if (token === '-0' || !CANONICAL_INTEGER.test(token) || !Number.isSafeInteger(Number(token))) {
        found = true;
      }
      index = end;
    } else {
      if (ch === '{' || ch === '[') {
        if (open.length === MAX_DEPTH) throw new CanonicalJsonError('bad-json');
        open.push(ch === '{' ? new Set() : null);
        atKey = ch === '{';
      } else if (ch === '}' || ch === ']') {
        open.pop();
        atKey = false;
      } else if (ch === ',') {
        atKey = open[open.length - 1] instanceof Set;
      }
      index += 1;
    }
  }
  return found;
}

/**
 * Serializes `value` as RFC 8785 canonical JSON over safe integers, strings, booleans, null, arrays, and plain objects.
 */
export function canonicalJson(value: unknown): string {
  return writeCanonical(value, new Set());
}

/**
 * Parses raw JSON text and returns its canonical RFC 8785 representation.
 */
export function canonicalFromText(json: string): string {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    throw new CanonicalJsonError('bad-json', { cause: error });
  }
  if (changesMeaning(json)) throw new CanonicalJsonError('not-canonical');
  return canonicalJson(value);
}

/**
 * Returns true if `line` is already exact RFC 8785 canonical JSON. Never throws.
 */
export function isCanonicalLine(line: string): boolean {
  try {
    return canonicalFromText(line) === line;
  } catch {
    return false;
  }
}

/** Unpadded RFC 4648 section 5 base64url encoder. */
export function toBase64Url(bytes: Uint8Array): string {
  let text = '';
  let value = 0;
  let bits = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 6) {
      bits -= 6;
      text += BASE64URL_ALPHABET[(value >> bits) & 63];
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) text += BASE64URL_ALPHABET[value << (6 - bits)];
  return text;
}

/** Strict unpadded RFC 4648 section 5 base64url decoder. */
export function fromBase64Url(text: string): Uint8Array {
  if (text.length % 4 === 1) throw new Base64UrlError('length');
  const bytes = new Uint8Array(Math.floor((text.length * 3) / 4));
  let value = 0;
  let bits = 0;
  let index = 0;
  for (let i = 0; i < text.length; i += 1) {
    const digit = BASE64URL_ALPHABET.indexOf(text[i]);
    if (digit < 0) throw new Base64UrlError('character');
    value = (value << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[index] = value >> bits;
      index += 1;
    }
    value &= (1 << bits) - 1;
  }
  if (value !== 0) throw new Base64UrlError('trailing-bits');
  return bytes;
}

export const canonicalizeJson = canonicalJson;
export const encodeBase64Url = toBase64Url;
export const decodeBase64Url = fromBase64Url;

export async function exportPublicKeyBase64Url(publicKey: CryptoKey): Promise<string> {
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
  return toBase64Url(rawPub);
}

/**
 * Computes lowercase hex SHA-256 over raw bytes or UTF-8 string using Web Crypto.
 */
export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const raw = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function groupedFingerprint(hex: string): string {
  return hex.match(/.{1,8}/g)?.join(' ') ?? '';
}

export function shortFingerprint(hex: string): string {
  if (hex.length <= 10) return hex;
  return `${hex.slice(0, 4)}...${hex.slice(-4)}`;
}

/**
 * Canonical JSON line for a format-1 seal record (only seal fields).
 */
export function sealText(seal: CryptoSealRecord): string {
  const { format, chain, seq, prev, kind, entry, version, manifest, signer, meaning, signedAt } = seal;
  const normalized: CryptoSealRecord = {
    format,
    chain,
    seq,
    prev,
    kind,
    entry,
    version,
    manifest,
    signer: { account: signer.account, name: signer.name },
    meaning,
    signedAt,
  };
  return canonicalJson(normalized);
}

/**
 * SHA-256 hash of a raw seal line without trailing newline.
 */
export function sealHash(lineText: string): Promise<string> {
  return sha256Hex(lineText);
}

let cachedEd25519Support: Promise<boolean> | null = null;

/**
 * Safely checks whether the current Web Crypto runtime supports Ed25519 sign/verify.
 */
export function isEd25519Supported(): Promise<boolean> {
  if (!cachedEd25519Support) {
    cachedEd25519Support = (async () => {
      try {
        if (typeof crypto === 'undefined' || !crypto.subtle) return false;
        const pair = (await crypto.subtle.generateKey(ED25519, true, [
          'sign',
          'verify',
        ])) as CryptoKeyPair;
        const sample = new TextEncoder().encode('conductscience-ed25519-probe');
        const sig = await crypto.subtle.sign(ED25519, pair.privateKey, sample);
        const ok = await crypto.subtle.verify(ED25519, pair.publicKey, sig, sample);
        return Boolean(ok);
      } catch {
        return false;
      }
    })();
  }
  return cachedEd25519Support;
}

export interface Ed25519KeyMaterial {
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  publicKeyBase64Url: string;
}

export async function generateEd25519KeyPair(): Promise<Ed25519KeyMaterial> {
  const pair = (await crypto.subtle.generateKey(ED25519, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return {
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
    publicKeyBase64Url: toBase64Url(rawPub),
  };
}

export async function signSealEd25519(sealLine: string, privateKey: CryptoKey): Promise<string> {
  const bytes = new TextEncoder().encode(sealLine);
  const sig = await crypto.subtle.sign(ED25519, privateKey, bytes);
  return toBase64Url(new Uint8Array(sig));
}

export async function verifySealEd25519(
  sealLine: string,
  signatureBase64Url: string,
  publicKeyBase64Url: string
): Promise<boolean> {
  try {
    const rawPub = fromBase64Url(publicKeyBase64Url);
    const pubCopy = new Uint8Array(rawPub.byteLength);
    pubCopy.set(rawPub);
    const publicKey = await crypto.subtle.importKey('raw', pubCopy.buffer, ED25519, false, [
      'verify',
    ]);
    const rawSig = fromBase64Url(signatureBase64Url);
    const sigCopy = new Uint8Array(rawSig.byteLength);
    sigCopy.set(rawSig);
    const message = new TextEncoder().encode(sealLine);
    return await crypto.subtle.verify(ED25519, publicKey, sigCopy.buffer, message);
  } catch (error) {
    if (error instanceof Base64UrlError) return false;
    if (error instanceof DOMException && error.name === 'DataError') return false;
    return false;
  }
}

/**
 * Formats an ISO UTC timestamp to the second (`YYYY-MM-DDTHH:mm:ssZ`) matching format-1 records.
 */
export function formatUtcSealTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Builds a deterministic format-1 content manifest over manuscript title and sections.
 */
export async function buildManuscriptManifest(params: {
  notebookId: string;
  entryId: string;
  version: number;
  author: SealAccount;
  title: string;
  sections: Record<string, string>;
  workDate?: string;
  amends?: ManifestAmends | null;
  reason?: string | null;
}): Promise<{
  manifest: CryptoManifestRecord;
  manifestJson: string;
  manifestHash: string;
}> {
  const encoder = new TextEncoder();
  const sectionKeys = Array.from(
    new Set<string>([...SECTION_ORDER, ...Object.keys(params.sections)])
  ).sort();

  const fileEntries: ManifestFileEntry[] = [];
  const titleBytes = encoder.encode((params.title || '').replace(/\r\n?/g, '\n'));
  fileEntries.push({
    path: 'title.txt',
    sha256: await sha256Hex(titleBytes),
    size: titleBytes.byteLength,
  });

  for (const key of sectionKeys) {
    const content = (params.sections[key as SectionKey] ?? '').replace(/\r\n?/g, '\n');
    const bytes = encoder.encode(content);
    fileEntries.push({
      path: `sections/${key}.md`,
      sha256: await sha256Hex(bytes),
      size: bytes.byteLength,
    });
  }

  fileEntries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const workDate = params.workDate || new Date().toISOString().slice(0, 10);
  const manifest: CryptoManifestRecord = {
    format: MANIFEST_FORMAT,
    notebook: params.notebookId,
    entry: params.entryId,
    version: params.version,
    author: { account: params.author.account, name: params.author.name },
    workDate,
    files: fileEntries,
    amends: params.amends ?? null,
    reason: params.reason ?? null,
  };
  const manifestJson = canonicalJson(manifest);
  const manifestHash = await sha256Hex(manifestJson);
  return { manifest, manifestJson, manifestHash };
}

export function meaningForSealKind(kind: SealKind): string {
  if (kind === 'witness') return WITNESS_MEANING;
  if (kind === 'import') return IMPORT_MEANING;
  if (kind === 'hardware_attest') return HARDWARE_ATTEST_MEANING;
  return SIGN_MEANING;
}

/**
 * Creates a new append-only hash-chained seal linked to `previous` (or seq 1 when null).
 * Signs the canonical seal line with Ed25519 via Web Crypto when supported.
 */
export async function createChainedSeal(params: {
  previous: CryptoSealEnvelope | null;
  notebookId?: string;
  entryId: string;
  title: string;
  sections: Record<string, string>;
  signer: SealAccount;
  kind?: SealKind;
  reason?: string | null;
  signedAt?: string;
  chain?: string;
  keyPair?: Ed25519KeyMaterial | null;
}): Promise<CryptoSealEnvelope> {
  const kind: SealKind = params.kind ?? 'sign';
  const seq = params.previous ? params.previous.seal.seq + 1 : 1;
  const prev = params.previous ? params.previous.sealHash : null;
  const version = params.previous ? params.previous.manifest.version + 1 : 1;
  const signedAt = params.signedAt || formatUtcSealTimestamp();
  const workDate = signedAt.slice(0, 10);

  const { manifest, manifestHash } = await buildManuscriptManifest({
    notebookId: params.notebookId || 'conductscience-lab-notebook',
    entryId: params.entryId,
    version,
    author: params.signer,
    title: params.title,
    sections: params.sections,
    workDate,
    amends: params.previous
      ? { version: params.previous.manifest.version, manifest: params.previous.manifestHash }
      : null,
    reason: params.reason ?? null,
  });

  const seal: CryptoSealRecord = {
    format: SEAL_FORMAT,
    chain: params.chain || WEB_CHAIN,
    seq,
    prev,
    kind,
    entry: params.entryId,
    version,
    manifest: manifestHash,
    signer: { account: params.signer.account, name: params.signer.name },
    meaning: meaningForSealKind(kind),
    signedAt,
  };

  const sealLine = sealText(seal);
  const hash = await sealHash(sealLine);

  let signature: string | null = null;
  let publicKey: string | null = null;
  let signatureAlg: 'Ed25519' | 'sha256-chain-only' = 'sha256-chain-only';

  if (params.keyPair) {
    signature = await signSealEd25519(sealLine, params.keyPair.privateKey);
    publicKey = params.keyPair.publicKeyBase64Url;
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
    sealHash: hash,
    manifest,
    manifestHash,
    signature,
    publicKey,
    signatureAlg,
  };
}

export interface SealChainIssue {
  seq: number;
  code:
    | 'not-canonical'
    | 'wrong-format'
    | 'seal-hash-mismatch'
    | 'seq-gap'
    | 'broken-link'
    | 'manifest-hash-mismatch'
    | 'content-tampered'
    | 'bad-signature';
  detail: string;
}

export interface PerSealVerification {
  seq: number;
  sealHash: string;
  valid: boolean;
  signatureValid: boolean | null;
  issues: SealChainIssue[];
}

export interface SealChainVerificationResult {
  valid: boolean;
  verifiedCount: number;
  totalCount: number;
  ed25519Available: boolean;
  signatureMode: 'ed25519' | 'hash-chain' | 'mixed';
  issues: SealChainIssue[];
  perSeal: PerSealVerification[];
}

/**
 * Verifies an ordered sequence of `CryptoSealEnvelope` records offline using Web Crypto:
 * - RFC 8785 canonical JSON seal line fidelity
 * - SHA-256 seal line hash
 * - Monotonic sequence numbers and `prev` hash chaining
 * - Manifest canonical hash consistency
 * - Optional snapshot content comparison against manifest file digests
 * - Ed25519 signature verification whenever Ed25519 is supported and signatures are present
 */
export async function verifySealChain(
  envelopes: readonly CryptoSealEnvelope[],
  snapshots?: ReadonlyArray<{ title: string; sections: Record<string, string> }>
): Promise<SealChainVerificationResult> {
  const ed25519Available = await isEd25519Supported();
  const issues: SealChainIssue[] = [];
  const perSeal: PerSealVerification[] = [];
  let edCount = 0;
  let hashOnlyCount = 0;

  for (let i = 0; i < envelopes.length; i += 1) {
    const env = envelopes[i];
    const prevEnv = i > 0 ? envelopes[i - 1] : null;
    const expectedSeq = i + 1;
    const sealIssues: SealChainIssue[] = [];

    if (env.seal.format !== SEAL_FORMAT || env.manifest.format !== MANIFEST_FORMAT) {
      sealIssues.push({
        seq: env.seal.seq,
        code: 'wrong-format',
        detail: `Seal #${expectedSeq} does not match format-1 schema identifiers.`,
      });
    }

    const recomputedLine = sealText(env.seal);
    if (!isCanonicalLine(env.sealLine) || env.sealLine !== recomputedLine) {
      sealIssues.push({
        seq: env.seal.seq,
        code: 'not-canonical',
        detail: `Seal #${expectedSeq} line does not match RFC 8785 canonical JSON.`,
      });
    }

    const recomputedSealHash = await sealHash(env.sealLine);
    if (recomputedSealHash !== env.sealHash) {
      sealIssues.push({
        seq: env.seal.seq,
        code: 'seal-hash-mismatch',
        detail: `Seal #${expectedSeq} SHA-256 hash does not match its canonical line.`,
      });
    }

    if (env.seal.seq !== expectedSeq) {
      sealIssues.push({
        seq: env.seal.seq,
        code: 'seq-gap',
        detail: `Expected sequence #${expectedSeq}, found #${env.seal.seq}.`,
      });
    }

    const expectedPrev = prevEnv ? prevEnv.sealHash : null;
    if (env.seal.prev !== expectedPrev) {
      sealIssues.push({
        seq: env.seal.seq,
        code: 'broken-link',
        detail: `Seal #${expectedSeq} prev hash does not link to the prior seal.`,
      });
    }

    const recomputedManifestHash = await sha256Hex(canonicalJson(env.manifest));
    if (recomputedManifestHash !== env.manifestHash || env.seal.manifest !== env.manifestHash) {
      sealIssues.push({
        seq: env.seal.seq,
        code: 'manifest-hash-mismatch',
        detail: `Seal #${expectedSeq} manifest digest does not match its manifest payload.`,
      });
    }

    if (snapshots && snapshots[i]) {
      const snap = snapshots[i];
      const recomputedSnap = await buildManuscriptManifest({
        notebookId: env.manifest.notebook,
        entryId: env.manifest.entry,
        version: env.manifest.version,
        author: env.manifest.author,
        title: snap.title,
        sections: snap.sections,
        workDate: env.manifest.workDate,
        amends: env.manifest.amends,
        reason: env.manifest.reason,
      });
      if (recomputedSnap.manifestHash !== env.manifestHash) {
        sealIssues.push({
          seq: env.seal.seq,
          code: 'content-tampered',
          detail: `Revision #${expectedSeq} manuscript text differs from its sealed SHA-256 manifest.`,
        });
      }
    }

    let signatureValid: boolean | null = null;
    if (env.signature && env.publicKey) {
      edCount += 1;
      if (ed25519Available) {
        signatureValid = await verifySealEd25519(env.sealLine, env.signature, env.publicKey);
        if (!signatureValid) {
          sealIssues.push({
            seq: env.seal.seq,
            code: 'bad-signature',
            detail: `Seal #${expectedSeq} Ed25519 signature failed verification.`,
          });
        }
      }
    } else {
      hashOnlyCount += 1;
    }

    issues.push(...sealIssues);
    perSeal.push({
      seq: env.seal.seq,
      sealHash: env.sealHash,
      valid: sealIssues.length === 0,
      signatureValid,
      issues: sealIssues,
    });
  }

  const verifiedCount = perSeal.filter((entry) => entry.valid).length;
  const signatureMode =
    edCount > 0 && hashOnlyCount === 0
      ? 'ed25519'
      : edCount > 0 && hashOnlyCount > 0
        ? 'mixed'
        : 'hash-chain';

  return {
    valid: issues.length === 0,
    verifiedCount,
    totalCount: envelopes.length,
    ed25519Available,
    signatureMode,
    issues,
    perSeal,
  };
}

/**
 * Serializes a seal chain into newline-delimited canonical JSONL (`chains/web.jsonl` format).
 */
export function exportSealChainJsonl(envelopes: readonly CryptoSealEnvelope[]): string {
  if (envelopes.length === 0) return '';
  return `${envelopes.map((env) => env.sealLine).join('\n')}\n`;
}
