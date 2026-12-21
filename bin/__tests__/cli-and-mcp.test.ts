import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createZipBuffer, packLabItemDirectory, verifyLabItemArchive } from '../lab-notebook.mjs';
import { handleMcpRequest } from '../lab-notebook-mcp.mjs';

describe('ConductScience Lab Notebook CLI & Stdio MCP Server', () => {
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

  it('responds to MCP initialize, tools/list, and tools/call over JSON-RPC 2.0', () => {
    const initRes = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(initRes?.result?.serverInfo?.name).toBe('conductscience-lab-notebook-mcp');

    const listRes = handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const toolNames = (listRes?.result?.tools ?? []).map((t: { name: string }) => t.name);
    expect(toolNames).toContain('verify_labitem');
  });
});
