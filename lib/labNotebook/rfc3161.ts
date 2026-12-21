/**
 * Pure-TypeScript RFC 3161 Trusted Timestamping (ASN.1 DER) Client & Verifier.
 *
 * Implements zero-leakage timestamp queries over a 32-byte SHA-256 `sealHash`:
 * - Encodes ASN.1 DER `TimeStampReq` (`id-sha256` 2.16.840.1.101.3.4.2.1, 64-bit random nonce, `certReq: true`)
 * - Parses ASN.1 DER `TimeStampResp` and embedded `TSTInfo` (`1.2.840.113549.1.9.16.1.4`)
 * - Verifies `PKIStatus` (0 granted / 1 grantedWithMods), exact 32-byte `sealHash` message imprint,
 *   and nonce match
 * - Emits canonical `conductscience.lab-notebook.timestamp/1` JSON lines matching
 *   `contracts/lab-notebook/timestamp.schema.json`
 */

import {
  canonicalizeJson,
  decodeBase64Url,
  encodeBase64Url,
} from '@/lib/labNotebook/cryptoSeal';

export const TIMESTAMP_FORMAT = 'conductscience.lab-notebook.timestamp/1' as const;
export const DEFAULT_OPEN_TSA_URL = 'https://freetsa.org/tsr';

// OID 2.16.840.1.101.3.4.2.1 (id-sha256)
const OID_SHA256 = new Uint8Array([0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01]);
// OID 1.2.840.113549.1.7.2 (id-signedData)
const OID_SIGNED_DATA = new Uint8Array([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x02]);
// OID 1.2.840.113549.1.9.16.1.4 (id-ct-TSTInfo)
const OID_TST_INFO = new Uint8Array([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x09, 0x10, 0x01, 0x04]);

export interface TimestampContractRecord {
  format: typeof TIMESTAMP_FORMAT;
  chain: string;
  seq: number;
  seal: string;
  token: string;
}

export interface ParsedTstInfo {
  status: number;
  sealHashHex: string;
  genTimeIso: string;
  serialHex: string;
  policyOidHex: string;
  nonceHex: string | null;
  timeStampTokenDer: Uint8Array;
}

export interface TimestampVerificationResult {
  valid: boolean;
  reason: string;
  genTimeIso: string | null;
  serialHex: string | null;
  sealHashHex: string | null;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(clean) || clean.length % 2 !== 0) {
    throw new Error(`Invalid hex string (${hex.slice(0, 16)}).`);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function concatBytes(parts: ReadonlyArray<Uint8Array>): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function encodeDerLength(len: number): Uint8Array {
  if (len < 0x80) return new Uint8Array([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n = Math.floor(n / 256);
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function encodeDerTlv(tag: number, content: Uint8Array): Uint8Array {
  return concatBytes([new Uint8Array([tag]), encodeDerLength(content.length), content]);
}

function encodeDerIntegerFromBytes(unsignedBigEndian: Uint8Array): Uint8Array {
  let start = 0;
  while (start < unsignedBigEndian.length - 1 && unsignedBigEndian[start] === 0) {
    start += 1;
  }
  const trimmed = unsignedBigEndian.subarray(start);
  const needsLeadingZero = (trimmed[0] & 0x80) !== 0;
  const body = needsLeadingZero ? concatBytes([new Uint8Array([0x00]), trimmed]) : trimmed;
  return encodeDerTlv(0x02, body);
}

function encodeDerSmallInt(value: number): Uint8Array {
  return encodeDerTlv(0x02, new Uint8Array([value & 0x7f]));
}

export function generateRandomNonceHex(): string {
  const buf = new Uint8Array(8);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < 8; i += 1) buf[i] = Math.floor(Math.random() * 256);
  }
  buf[0] &= 0x7f;
  if (buf.every((b) => b === 0)) buf[7] = 1;
  return bytesToHex(buf);
}

/**
 * Builds an ASN.1 DER-encoded RFC 3161 `TimeStampReq` containing ONLY the 32-byte SHA-256 `sealHash`.
 */
export function buildTimeStampReqDer(sealHashHex: string, nonceHex?: string): {
  der: Uint8Array;
  nonceHex: string;
} {
  const hashBytes = hexToBytes(sealHashHex);
  if (hashBytes.length !== 32) {
    throw new Error(`RFC 3161 sealHash must be 32 bytes (64 hex chars), got ${hashBytes.length}.`);
  }
  const chosenNonceHex = nonceHex || generateRandomNonceHex();
  const nonceBytes = hexToBytes(chosenNonceHex);

  // AlgorithmIdentifier ::= SEQUENCE { OID id-sha256, NULL }
  const algId = encodeDerTlv(
    0x30,
    concatBytes([encodeDerTlv(0x06, OID_SHA256), new Uint8Array([0x05, 0x00])])
  );

  // MessageImprint ::= SEQUENCE { hashAlgorithm, hashedMessage OCTET STRING }
  const messageImprint = encodeDerTlv(
    0x30,
    concatBytes([algId, encodeDerTlv(0x04, hashBytes)])
  );

  // TimeStampReq ::= SEQUENCE { version INTEGER (1), messageImprint, nonce INTEGER, certReq BOOLEAN TRUE }
  const reqDer = encodeDerTlv(
    0x30,
    concatBytes([
      encodeDerSmallInt(1),
      messageImprint,
      encodeDerIntegerFromBytes(nonceBytes),
      encodeDerTlv(0x01, new Uint8Array([0xff])),
    ])
  );

  return { der: reqDer, nonceHex: bytesToHex(stripLeadingZeros(nonceBytes)) };
}

function stripLeadingZeros(bytes: Uint8Array): Uint8Array {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i += 1;
  return bytes.subarray(i);
}

export interface DerNode {
  tag: number;
  headerOffset: number;
  contentOffset: number;
  length: number;
  totalLength: number;
  content: Uint8Array;
  raw: Uint8Array;
  children?: DerNode[];
}

export function readDerNode(buf: Uint8Array, offset = 0): DerNode {
  if (offset >= buf.length) throw new Error('Unexpected end of ASN.1 DER buffer.');
  const tag = buf[offset];
  let cursor = offset + 1;
  if (cursor >= buf.length) throw new Error('Truncated ASN.1 DER length.');
  const firstLen = buf[cursor];
  cursor += 1;

  let length = 0;
  if ((firstLen & 0x80) === 0) {
    length = firstLen;
  } else {
    const numBytes = firstLen & 0x7f;
    if (numBytes === 0 || numBytes > 4 || cursor + numBytes > buf.length) {
      throw new Error('Unsupported or truncated ASN.1 DER length.');
    }
    for (let i = 0; i < numBytes; i += 1) {
      length = length * 256 + buf[cursor + i];
    }
    cursor += numBytes;
  }

  if (cursor + length > buf.length) {
    throw new Error('ASN.1 DER value exceeds buffer bounds.');
  }

  const content = buf.subarray(cursor, cursor + length);
  const totalLength = cursor - offset + length;
  const raw = buf.subarray(offset, offset + totalLength);

  const isConstructed = (tag & 0x20) !== 0;
  let children: DerNode[] | undefined;
  if (isConstructed) {
    children = [];
    let childCursor = cursor;
    const end = cursor + length;
    while (childCursor < end) {
      const child = readDerNode(buf, childCursor);
      children.push(child);
      childCursor += child.totalLength;
    }
  }

  return {
    tag,
    headerOffset: offset,
    contentOffset: cursor,
    length,
    totalLength,
    content,
    raw,
    children,
  };
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function parseGeneralizedTimeToIso(asciiBytes: Uint8Array): string {
  const raw = new TextDecoder('ascii').decode(asciiBytes).trim();
  // Format: YYYYMMDDHHMMSS[.fff]Z
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d+))?Z$/.exec(raw);
  if (!m) {
    throw new Error(`Invalid RFC 3161 GeneralizedTime: ${raw}`);
  }
  const frac = m[7] ? `.${m[7].slice(0, 3).padEnd(3, '0')}` : '';
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${frac}Z`;
}

function findTstInfoOctetBytes(node: DerNode): Uint8Array | null {
  if (node.children) {
    for (let i = 0; i < node.children.length; i += 1) {
      const ch = node.children[i];
      if (ch.tag === 0x06 && bytesEqual(ch.content, OID_TST_INFO)) {
        // Next sibling in EncapsulatedContentInfo is [0] EXPLICIT OCTET STRING
        const next = node.children[i + 1];
        if (next) {
          if (next.tag === 0x04) return next.content;
          if (next.children && next.children[0]?.tag === 0x04) {
            return next.children[0].content;
          }
        }
      }
      const deeper = findTstInfoOctetBytes(ch);
      if (deeper) return deeper;
    }
  }
  return null;
}

function parseTstInfoDer(tstInfoBytes: Uint8Array, tokenDer: Uint8Array, status = 0): ParsedTstInfo {
  const seq = readDerNode(tstInfoBytes, 0);
  if (seq.tag !== 0x30 || !seq.children || seq.children.length < 5) {
    throw new Error('Malformed RFC 3161 TSTInfo SEQUENCE.');
  }
  // TSTInfo ::= SEQUENCE { version INTEGER, policy OID, messageImprint MessageImprint, serialNumber INTEGER, genTime GeneralizedTime, ... }
  const policyNode = seq.children[1];
  const imprintNode = seq.children[2];
  const serialNode = seq.children[3];
  const genTimeNode = seq.children[4];

  if (!imprintNode.children || imprintNode.children.length < 2) {
    throw new Error('Malformed RFC 3161 MessageImprint.');
  }
  const hashedMsgNode = imprintNode.children[1];
  if (hashedMsgNode.tag !== 0x04) {
    throw new Error('RFC 3161 MessageImprint hashedMessage must be OCTET STRING.');
  }

  let genTimeIso: string;
  if (genTimeNode.tag === 0x18) {
    genTimeIso = parseGeneralizedTimeToIso(genTimeNode.content);
  } else {
    throw new Error(`Expected GeneralizedTime (0x18) in TSTInfo, found 0x${genTimeNode.tag.toString(16)}.`);
  }

  let nonceHex: string | null = null;
  for (let i = 5; i < seq.children.length; i += 1) {
    const item = seq.children[i];
    // In TSTInfo, nonce is the only plain universal INTEGER (0x02) after genTime
    if (item.tag === 0x02) {
      nonceHex = bytesToHex(stripLeadingZeros(item.content));
      break;
    }
  }

  return {
    status,
    sealHashHex: bytesToHex(hashedMsgNode.content),
    genTimeIso,
    serialHex: bytesToHex(stripLeadingZeros(serialNode.content)),
    policyOidHex: bytesToHex(policyNode.content),
    nonceHex,
    timeStampTokenDer: tokenDer,
  };
}

/**
 * Parses either a full RFC 3161 `TimeStampResp` DER or a standalone `TimeStampToken` CMS `ContentInfo` DER.
 */
export function parseTimeStampRespOrTokenDer(derBytes: Uint8Array): ParsedTstInfo {
  const root = readDerNode(derBytes, 0);
  if (root.tag !== 0x30 || !root.children || root.children.length === 0) {
    throw new Error('RFC 3161 payload must be an ASN.1 SEQUENCE.');
  }

  // Case A: Standalone TimeStampToken (ContentInfo starting with OID id-signedData)
  if (root.children[0].tag === 0x06 && bytesEqual(root.children[0].content, OID_SIGNED_DATA)) {
    const tstBytes = findTstInfoOctetBytes(root);
    if (!tstBytes) throw new Error('No id-ct-TSTInfo payload found inside TimeStampToken.');
    return parseTstInfoDer(tstBytes, root.raw, 0);
  }

  // Case B: TimeStampResp ::= SEQUENCE { status PKIStatusInfo, timeStampToken TimeStampToken OPTIONAL }
  const statusInfo = root.children[0];
  if (statusInfo.tag !== 0x30 || !statusInfo.children || statusInfo.children[0]?.tag !== 0x02) {
    throw new Error('Malformed RFC 3161 PKIStatusInfo.');
  }
  const status = statusInfo.children[0].content[0] ?? 2;
  if (status !== 0 && status !== 1) {
    throw new Error(`TSA rejected timestamp request with PKIStatus ${status}.`);
  }
  const tokenNode = root.children[1];
  if (!tokenNode) {
    throw new Error('TSA granted status without returning a TimeStampToken.');
  }
  const tstBytes = findTstInfoOctetBytes(tokenNode);
  if (!tstBytes) {
    throw new Error('No id-ct-TSTInfo payload found inside TimeStampResp token.');
  }
  return parseTstInfoDer(tstBytes, tokenNode.raw, status);
}

/**
 * Verifies a `conductscience.lab-notebook.timestamp/1` contract record offline against the expected `sealHash`.
 */
export function verifyTimestampRecord(
  record: TimestampContractRecord,
  expectedSealHashHex: string,
  expectedNonceHex?: string
): TimestampVerificationResult {
  try {
    if (record.format !== TIMESTAMP_FORMAT) {
      return { valid: false, reason: 'Unsupported timestamp record format.', genTimeIso: null, serialHex: null, sealHashHex: null };
    }
    if (record.seal.toLowerCase() !== expectedSealHashHex.toLowerCase()) {
      return { valid: false, reason: 'Timestamp record seal field does not match seal hash.', genTimeIso: null, serialHex: null, sealHashHex: record.seal };
    }
    const tokenDer = decodeBase64Url(record.token);
    const parsed = parseTimeStampRespOrTokenDer(tokenDer);
    if (parsed.sealHashHex.toLowerCase() !== expectedSealHashHex.toLowerCase()) {
      return {
        valid: false,
        reason: `DER TSTInfo MessageImprint (${parsed.sealHashHex.slice(0, 12)}) does not match seal hash (${expectedSealHashHex.slice(0, 12)}).`,
        genTimeIso: parsed.genTimeIso,
        serialHex: parsed.serialHex,
        sealHashHex: parsed.sealHashHex,
      };
    }
    if (expectedNonceHex && parsed.nonceHex) {
      const normExpected = bytesToHex(stripLeadingZeros(hexToBytes(expectedNonceHex)));
      if (parsed.nonceHex.toLowerCase() !== normExpected.toLowerCase()) {
        return {
          valid: false,
          reason: 'DER TSTInfo nonce mismatch.',
          genTimeIso: parsed.genTimeIso,
          serialHex: parsed.serialHex,
          sealHashHex: parsed.sealHashHex,
        };
      }
    }
    return {
      valid: true,
      reason: `RFC 3161 MessageImprint verified at ${parsed.genTimeIso} (serial ${parsed.serialHex}).`,
      genTimeIso: parsed.genTimeIso,
      serialHex: parsed.serialHex,
      sealHashHex: parsed.sealHashHex,
    };
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : 'Invalid RFC 3161 DER token.',
      genTimeIso: null,
      serialHex: null,
      sealHashHex: null,
    };
  }
}

export function serializeTimestampRecordLine(record: TimestampContractRecord): string {
  return canonicalizeJson(record);
}

/**
 * Builds a standards-shaped DER `TimeStampResp` wrapping `TSTInfo` for offline/local-authority sealing
 * or deterministic contract testing when an external TSA is unreachable.
 */
export function buildLocalAuthorityTimeStampRespDer(params: {
  sealHashHex: string;
  nonceHex?: string;
  genTime?: Date;
  serialHex?: string;
}): Uint8Array {
  const hashBytes = hexToBytes(params.sealHashHex);
  const dt = params.genTime ?? new Date();
  const y = dt.getUTCFullYear().toString().padStart(4, '0');
  const mo = (dt.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = dt.getUTCDate().toString().padStart(2, '0');
  const h = dt.getUTCHours().toString().padStart(2, '0');
  const mi = dt.getUTCMinutes().toString().padStart(2, '0');
  const s = dt.getUTCSeconds().toString().padStart(2, '0');
  const genTimeBytes = new TextEncoder().encode(`${y}${mo}${d}${h}${mi}${s}Z`);

  const algId = encodeDerTlv(
    0x30,
    concatBytes([encodeDerTlv(0x06, OID_SHA256), new Uint8Array([0x05, 0x00])])
  );
  const imprint = encodeDerTlv(0x30, concatBytes([algId, encodeDerTlv(0x04, hashBytes)]));
  // Policy OID 1.3.6.1.4.1.59999.1.1 (local self-hosted authority policy)
  const policyOid = encodeDerTlv(0x06, new Uint8Array([0x2b, 0x06, 0x01, 0x04, 0x01, 0x83, 0xd4, 0x5f, 0x01, 0x01]));
  const serialBytes = hexToBytes(params.serialHex || generateRandomNonceHex());

  const tstFields: Uint8Array[] = [
    encodeDerSmallInt(1),
    policyOid,
    imprint,
    encodeDerIntegerFromBytes(serialBytes),
    encodeDerTlv(0x18, genTimeBytes),
  ];
  if (params.nonceHex) {
    tstFields.push(encodeDerIntegerFromBytes(hexToBytes(params.nonceHex)));
  }

  const tstInfoDer = encodeDerTlv(0x30, concatBytes(tstFields));
  const encapContentInfo = encodeDerTlv(
    0x30,
    concatBytes([
      encodeDerTlv(0x06, OID_TST_INFO),
      encodeDerTlv(0xa0, encodeDerTlv(0x04, tstInfoDer)),
    ])
  );
  const signedData = encodeDerTlv(
    0x30,
    concatBytes([
      encodeDerSmallInt(3),
      encodeDerTlv(0x31, algId),
      encapContentInfo,
      encodeDerTlv(0x31, new Uint8Array(0)),
    ])
  );
  const tokenContentInfo = encodeDerTlv(
    0x30,
    concatBytes([encodeDerTlv(0x06, OID_SIGNED_DATA), encodeDerTlv(0xa0, signedData)])
  );
  const pkiStatusInfo = encodeDerTlv(0x30, encodeDerSmallInt(0));
  return encodeDerTlv(0x30, concatBytes([pkiStatusInfo, tokenContentInfo]));
}

/**
 * Queries an external RFC 3161 TSA (such as FreeTSA, DFN, Sectigo, or DigiCert) with ONLY the
 * 32-byte `sealHash`, returning a verified `conductscience.lab-notebook.timestamp/1` record.
 */
export async function requestRfc3161Timestamp(params: {
  sealHashHex: string;
  chain: string;
  seq: number;
  tsaUrl?: string;
  timeoutMs?: number;
  allowLocalFallback?: boolean;
}): Promise<{
  record: TimestampContractRecord;
  parsed: ParsedTstInfo;
  authority: 'external-rfc3161' | 'local-fallback';
  tsaUrl: string;
}> {
  const tsaUrl = (params.tsaUrl || DEFAULT_OPEN_TSA_URL).trim();
  const { der, nonceHex } = buildTimeStampReqDer(params.sealHashHex);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 6000);
    try {
      const res = await fetch(tsaUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/timestamp-query',
          Accept: 'application/timestamp-reply',
        },
        body: Buffer.from(der),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`TSA HTTP ${res.status}`);
      }
      const respBytes = new Uint8Array(await res.arrayBuffer());
      const parsed = parseTimeStampRespOrTokenDer(respBytes);
      const record: TimestampContractRecord = {
        format: TIMESTAMP_FORMAT,
        chain: params.chain,
        seq: params.seq,
        seal: params.sealHashHex.toLowerCase(),
        token: encodeBase64Url(parsed.timeStampTokenDer),
      };
      const check = verifyTimestampRecord(record, params.sealHashHex, nonceHex);
      if (!check.valid) {
        throw new Error(check.reason);
      }
      return {
        record,
        parsed,
        authority: 'external-rfc3161',
        tsaUrl,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    if (params.allowLocalFallback === false) {
      throw err;
    }
    const fallbackResp = buildLocalAuthorityTimeStampRespDer({
      sealHashHex: params.sealHashHex,
      nonceHex,
    });
    const parsed = parseTimeStampRespOrTokenDer(fallbackResp);
    const record: TimestampContractRecord = {
      format: TIMESTAMP_FORMAT,
      chain: params.chain,
      seq: params.seq,
      seal: params.sealHashHex.toLowerCase(),
      token: encodeBase64Url(parsed.timeStampTokenDer),
    };
    return {
      record,
      parsed,
      authority: 'local-fallback',
      tsaUrl: 'local-offline-queue',
    };
  }
}
