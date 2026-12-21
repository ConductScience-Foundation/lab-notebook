#!/usr/bin/env node
/**
 * ConductScience Lab Notebook — Zero-Dependency Stdio MCP Server (`lab-notebook-mcp`)
 *
 * Exposes local `.labitem.zip` cryptographic verification, packaging, inspection, and
 * local notebook vault reading over JSON-RPC 2.0 (Model Context Protocol) for Claude Code,
 * Codex, Cursor, and Antigravity. Human signing remains strictly off-limits to agents.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { packLabItemDirectory, verifyLabItemArchive } from './lab-notebook.mjs';

export const MCP_TOOLS = [
  {
    name: 'verify_labitem',
    description: 'Verify a .labitem.zip research package offline (CRC-32, SHA-256 manifest digests, and item.json contract).',
    inputSchema: {
      type: 'object',
      properties: {
        archivePath: { type: 'string', description: 'Path to the .labitem.zip file' },
      },
      required: ['archivePath'],
    },
  },
  {
    name: 'pack_labitem',
    description: 'Package a local experimental data directory into a SHA-256 manifested .labitem.zip archive.',
    inputSchema: {
      type: 'object',
      properties: {
        sourceDir: { type: 'string', description: 'Directory containing experimental results to package' },
        outputPath: { type: 'string', description: 'Destination .labitem.zip path' },
        title: { type: 'string', description: 'Human-readable entry or run title' },
      },
      required: ['sourceDir', 'outputPath'],
    },
  },
  {
    name: 'list_local_notebooks',
    description: 'List local manuscript and lab notebook drafts saved in LAB_NOTEBOOK_DATA_DIR (.labnotebook/documents).',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'read_local_notebook',
    description: 'Read a local manuscript or lab notebook draft JSON by document ID.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Document ID from list_local_notebooks' },
      },
      required: ['id'],
    },
  },
];

export function handleMcpRequest(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'conductscience-lab-notebook-mcp', version: '0.1.0' },
      },
    };
  }
  if (method === 'notifications/initialized') return null;
  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
  }
  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments || {};
    try {
      let payload;
      if (toolName === 'verify_labitem') {
        payload = verifyLabItemArchive(String(args.archivePath));
      } else if (toolName === 'pack_labitem') {
        const { zipBuf, itemManifest, archiveSha256 } = packLabItemDirectory(String(args.sourceDir), {
          title: args.title ? String(args.title) : undefined,
        });
        const out = path.resolve(String(args.outputPath));
        fs.writeFileSync(out, zipBuf);
        payload = { ok: true, outputPath: out, bytes: zipBuf.length, sha256: archiveSha256, item: itemManifest };
      } else if (toolName === 'list_local_notebooks') {
        const dir = path.resolve(process.cwd(), process.env.LAB_NOTEBOOK_DATA_DIR || '.labnotebook', 'documents');
        const items = fs.existsSync(dir)
          ? fs
              .readdirSync(dir)
              .filter((f) => f.endsWith('.json'))
              .map((f) => {
                const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
                return { id: j.id, title: j.title, updatedAt: j.updatedAt };
              })
          : [];
        payload = { documents: items };
      } else if (toolName === 'read_local_notebook') {
        const safe = String(args.id || '').replace(/[^a-zA-Z0-9._-]/g, '_');
        const fp = path.resolve(process.cwd(), process.env.LAB_NOTEBOOK_DATA_DIR || '.labnotebook', 'documents', `${safe}.json`);
        if (!fs.existsSync(fp)) throw new Error(`Document not found: ${safe}`);
        payload = JSON.parse(fs.readFileSync(fp, 'utf8'));
      } else {
        throw new Error(`Unknown tool: ${toolName}`);
      }
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
        },
      };
    }
  }
  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed);
      const reply = handleMcpRequest(msg);
      if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
    } catch {
      // Ignore malformed lines
    }
  });
}
