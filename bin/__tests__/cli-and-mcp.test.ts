import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createCliDraftEntry,
  createZipBuffer,
  exportCliElnArchive,
  importCliElnArchive,
  initVaultDir,
  packLabItemDirectory,
  reindexCliVault,
  signOrWitnessCliEntry,
  verifyAnyTarget,
  verifyLabItemArchive,
} from '../lab-notebook.mjs';
import { handleMcpRequest } from '../lab-notebook-mcp.mjs';

describe('ConductScience Notebook CLI & Stdio MCP Server (v1.0)', () => {
  it('packs a research directory into a valid .labitem.zip and detects tampered attachments via SHA-256', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-labitem-'));
    const dataDir = path.join(tmpDir, 'trial-run');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'metrics.csv'), 'group,weight_change\nCagriSema,-20.4\nSemaglutide,-14.9\n');
    fs.writeFileSync(path.join(dataDir, 'notes.md'), '# Trial Run\nPrimary endpoint verified.\n');

    const { zipBuf, itemManifest } = packLabItemDirectory(dataDir, {
      title: 'CagriSema Behavioral Cohort Run',
      source: 'unit-test',
    });
    expect(itemManifest.format).toBe('conductscience.lab-notebook.item/1');
    expect(itemManifest.files).toHaveLength(2);

    const outZip = path.join(tmpDir, 'cohort.labitem.zip');
    fs.writeFileSync(outZip, zipBuf);

    const verified = verifyLabItemArchive(outZip);
    expect(verified.valid).toBe(true);
    expect(verified.verifiedFileCount).toBe(2);
    expect(verified.errors).toHaveLength(0);

    // Tamper with attachment content without updating item.json SHA-256 -> verifier must reject
    const tamperedZip = createZipBuffer([
      { name: 'item.json', data: Buffer.from(JSON.stringify(itemManifest), 'utf8') },
      { name: 'files/metrics.csv', data: Buffer.from('group,weight_change\nCagriSema,-99.9\n', 'utf8') },
      { name: 'files/notes.md', data: fs.readFileSync(path.join(dataDir, 'notes.md')) },
    ]);
    const tamperedPath = path.join(tmpDir, 'tampered.labitem.zip');
    fs.writeFileSync(tamperedPath, tamperedZip);
    const badReport = verifyLabItemArchive(tamperedPath);
    expect(badReport.valid).toBe(false);
    expect(badReport.errors.some((e) => e.includes('SHA-256 mismatch'))).toBe(true);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('initializes a .notebook vault, creates/signs/witnesses entries, rebuilds SQLite FTS5 index, and round-trips RO-Crate 1.1 .eln archives', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-vault-v1-'));
    const vaultDir = path.join(tmpRoot, '.notebook');
    const keyPath = path.join(tmpRoot, 'test-ed25519.json');

    initVaultDir(vaultDir);
    const created = createCliDraftEntry({
      vaultDir,
      title: 'CA1 Patch Clamp Recording 04',
      workDate: '2026-12-21',
      authorName: 'Dr. Alice Chen',
      authorEmail: 'alice@lab.org',
    });
    expect(created.entry.format).toBe('conductscience.lab-notebook.entry/1');

    // Sign entry (use invalid local TSA port so offline fallback skips external network wait cleanly)
    const signRes = await signOrWitnessCliEntry({
      vaultDir,
      entryId: created.entry.id,
      kind: 'sign',
      signerName: 'Dr. Alice Chen',
      signerEmail: 'alice@lab.org',
      keyPath,
      tsaUrl: 'http://127.0.0.1:1/unreachable-tsa',
    });
    expect(signRes.ok).toBe(true);
    expect(signRes.version).toBe(1);

    // Self-witnessing by author must be rejected
    await expect(
      signOrWitnessCliEntry({
        vaultDir,
        entryId: created.entry.id,
        kind: 'witness',
        signerName: 'Dr. Alice Chen',
        signerEmail: 'alice@lab.org',
        keyPath,
      })
    ).rejects.toThrow(/independent colleague/i);

    // Independent colleague witness succeeds
    const witRes = await signOrWitnessCliEntry({
      vaultDir,
      entryId: created.entry.id,
      kind: 'witness',
      signerName: 'Dr. Marcus Vance',
      signerEmail: 'marcus@lab.org',
      keyPath,
    });
    expect(witRes.ok).toBe(true);
    expect(witRes.state).toBe('witnessed');

    // Verify vault seal chain & rebuild SQLite FTS5 index
    const vaultVerify = verifyAnyTarget(vaultDir);
    expect(vaultVerify.valid).toBe(true);
    if ('sealsVerified' in vaultVerify) {
      expect(vaultVerify.sealsVerified).toBe(2);
    }

    const reindexed = reindexCliVault(vaultDir);
    expect(reindexed.ok).toBe(true);
    expect(reindexed.entriesIndexed).toBe(1);

    // Export RO-Crate 1.1 .eln archive, verify SHA-256 manifest inside .eln, and import into fresh vault
    const outEln = path.join(tmpRoot, 'study-export.eln');
    const exp = exportCliElnArchive(vaultDir, outEln);
    expect(exp.ok).toBe(true);
    expect(exp.entriesExported).toBe(1);

    const elnVerify = verifyAnyTarget(outEln);
    expect(elnVerify.valid).toBe(true);
    expect(elnVerify.kind).toBe('eln-ro-crate');
    expect(elnVerify.verifiedFileCount).toBeGreaterThanOrEqual(3);

    const destVault = path.join(tmpRoot, 'imported-vault');
    const imp = importCliElnArchive(outEln, destVault);
    expect(imp.entriesImported).toBe(1);

    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('exposes bench ELN read tools over JSON-RPC 2.0 MCP and hard-refuses cryptographic signing by AI agents', () => {
    const tmpVault = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-mcp-vault-'));
    const prevEnv = process.env.NOTEBOOK_DIR;
    process.env.NOTEBOOK_DIR = tmpVault;

    try {
      createCliDraftEntry({
        vaultDir: tmpVault,
        title: 'Optogenetic Stimulation Cohort B',
        workDate: '2026-12-21',
        authorName: 'Dr. Alice Chen',
      });

      const initRes = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' });
      expect(initRes?.result?.serverInfo?.name).toBe('conductscience-notebook-mcp');

      const listRes = handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
      const toolNames = (listRes?.result?.tools ?? []).map((t: { name: string }) => t.name);
      expect(toolNames).toContain('verify_labitem');
      expect(toolNames).toContain('verify_record');
      expect(toolNames).toContain('entries_search');
      expect(toolNames).toContain('freezer_find_slot');

      const searchRes = handleMcpRequest({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'entries_search', arguments: { query: 'Optogenetic' } },
      });
      const searchPayload = JSON.parse(searchRes?.result?.content?.[0]?.text || '{}');
      expect(searchPayload.entries).toHaveLength(1);
      expect(searchPayload.entries[0].title).toContain('Optogenetic');

      // Security invariant: MCP must NEVER sign or witness entries on behalf of a human
      const forbiddenSign = handleMcpRequest({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'entry_sign', arguments: { id: 'any' } },
      });
      expect(forbiddenSign?.result?.isError).toBe(true);
      expect(forbiddenSign?.result?.content?.[0]?.text).toMatch(/human-only legal attestations/i);
    } finally {
      if (prevEnv === undefined) delete process.env.NOTEBOOK_DIR;
      else process.env.NOTEBOOK_DIR = prevEnv;
      fs.rmSync(tmpVault, { recursive: true, force: true });
    }
  });
});
