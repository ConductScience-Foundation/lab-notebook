import { webcrypto } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CanonicalJsonError,
  MANIFEST_FORMAT,
  SEAL_FORMAT,
  SIGN_MEANING,
  WITNESS_MEANING,
  canonicalFromText,
  canonicalJson,
  createChainedSeal,
  exportSealChainJsonl,
  fromBase64Url,
  isCanonicalLine,
  isEd25519Supported,
  sha256Hex,
  toBase64Url,
  verifySealChain,
} from '@/lib/labNotebook/cryptoSeal';

beforeAll(() => {
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  }
});

const BASE_SECTIONS = {
  abstract: 'Elevated plus maze baseline cohort.',
  introduction: 'Anxiety-like behavior was assessed across cohorts.',
  methods: 'C57BL/6J mice were tracked for 300 s at 30 fps.',
  results: 'Open-arm time averaged 68.4 s in vehicle and 135.2 s in diazepam.',
  discussion: 'Findings confirm positive control sensitivity.',
  references: '1. ConductScience Protocol 2026.',
};

describe('cryptoSeal (RFC 8785 canonical JSON, SHA-256 manifest, chained seals, Ed25519)', () => {
  it('serializes RFC 8785 canonical JSON with sorted UTF-16 keys and rejects fractions/duplicates', () => {
    expect(canonicalJson({ b: 2, a: 1, nested: { z: true, m: null } })).toBe(
      '{"a":1,"b":2,"nested":{"m":null,"z":true}}'
    );
    expect(canonicalFromText('{ "b" : 2 , "a" : 1 }')).toBe('{"a":1,"b":2}');
    expect(isCanonicalLine('{"a":1,"b":2}')).toBe(true);
    expect(isCanonicalLine('{"b":2,"a":1}')).toBe(false);

    expect(() => canonicalJson({ x: 1.5 })).toThrow(CanonicalJsonError);
    expect(() => canonicalFromText('{"a":1,"a":2}')).toThrow(CanonicalJsonError);
    expect(() => canonicalFromText('{"a":-0}')).toThrow(CanonicalJsonError);
  });

  it('round-trips strict unpadded base64url bytes', () => {
    const input = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    const encoded = toBase64Url(input);
    expect(encoded).not.toContain('=');
    expect(encoded).not.toContain('+');
    expect(encoded).not.toContain('/');
    expect(Array.from(fromBase64Url(encoded))).toEqual(Array.from(input));
  });

  it('builds a valid append-only hash-chained seal sequence (sign + witness) and verifies offline', async () => {
    const seal1 = await createChainedSeal({
      previous: null,
      entryId: 'entry-epm-001',
      title: 'EPM Cohort B Baseline',
      sections: BASE_SECTIONS,
      signer: { account: 'researcher@conductscience.org', name: 'Dr. Ada Lin' },
      kind: 'sign',
      reason: 'Initial data lock',
      signedAt: '2026-12-18T10:00:00Z',
    });

    expect(seal1.seal.format).toBe(SEAL_FORMAT);
    expect(seal1.manifest.format).toBe(MANIFEST_FORMAT);
    expect(seal1.seal.seq).toBe(1);
    expect(seal1.seal.prev).toBeNull();
    expect(seal1.seal.meaning).toBe(SIGN_MEANING);
    expect(await sha256Hex(seal1.sealLine)).toBe(seal1.sealHash);

    const updatedSections = {
      ...BASE_SECTIONS,
      results: `${BASE_SECTIONS.results} Statistical test confirmed p < 0.001.`,
    };
    const seal2 = await createChainedSeal({
      previous: seal1,
      entryId: 'entry-epm-001',
      title: 'EPM Cohort B Baseline',
      sections: updatedSections,
      signer: { account: 'pi@conductscience.org', name: 'Prof. Sam Patel' },
      kind: 'witness',
      reason: 'Witness review complete',
      signedAt: '2026-12-18T11:30:00Z',
    });

    expect(seal2.seal.seq).toBe(2);
    expect(seal2.seal.prev).toBe(seal1.sealHash);
    expect(seal2.seal.meaning).toBe(WITNESS_MEANING);
    expect(seal2.manifest.amends).toEqual({ version: 1, manifest: seal1.manifestHash });

    const verification = await verifySealChain(
      [seal1, seal2],
      [
        { title: 'EPM Cohort B Baseline', sections: BASE_SECTIONS },
        { title: 'EPM Cohort B Baseline', sections: updatedSections },
      ]
    );
    expect(verification.valid).toBe(true);
    expect(verification.verifiedCount).toBe(2);
    expect(verification.issues).toHaveLength(0);
    if (await isEd25519Supported()) {
      expect(verification.signatureMode).toBe('ed25519');
      expect(verification.perSeal[0].signatureValid).toBe(true);
      expect(verification.perSeal[1].signatureValid).toBe(true);
    }

    const jsonl = exportSealChainJsonl([seal1, seal2]);
    expect(jsonl.trim().split('\n')).toHaveLength(2);
  });

  it('detects tampered manuscript content, broken prev hash links, and forged Ed25519 signatures', async () => {
    const seal1 = await createChainedSeal({
      previous: null,
      entryId: 'entry-epm-002',
      title: 'Original Title',
      sections: BASE_SECTIONS,
      signer: { account: null, name: 'Dr. Lin' },
      kind: 'sign',
    });
    const seal2 = await createChainedSeal({
      previous: seal1,
      entryId: 'entry-epm-002',
      title: 'Original Title',
      sections: BASE_SECTIONS,
      signer: { account: null, name: 'Dr. Patel' },
      kind: 'witness',
    });

    // 1. Tamper snapshot text
    const tamperedContent = await verifySealChain(
      [seal1, seal2],
      [
        { title: 'Original Title', sections: { ...BASE_SECTIONS, results: 'Altered number 999.9' } },
        { title: 'Original Title', sections: BASE_SECTIONS },
      ]
    );
    expect(tamperedContent.valid).toBe(false);
    expect(tamperedContent.issues.some((i) => i.code === 'content-tampered')).toBe(true);

    // 2. Break prev link on seal 2
    const brokenSeal2 = {
      ...seal2,
      seal: { ...seal2.seal, prev: 'f'.repeat(64) },
    };
    const brokenChain = await verifySealChain([seal1, brokenSeal2]);
    expect(brokenChain.valid).toBe(false);
    expect(brokenChain.issues.some((i) => i.code === 'broken-link')).toBe(true);

    // 3. Corrupt Ed25519 signature when supported
    if ((await isEd25519Supported()) && seal1.signature) {
      const badSigSeal = {
        ...seal1,
        signature: `${seal1.signature.slice(0, -2)}${seal1.signature.endsWith('AA') ? 'BB' : 'AA'}`,
      };
      const forged = await verifySealChain([badSigSeal]);
      expect(forged.valid).toBe(false);
      expect(forged.issues.some((i) => i.code === 'bad-signature')).toBe(true);
    }
  });
});
