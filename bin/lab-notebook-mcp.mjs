#!/usr/bin/env node
/**
 * ConductScience Notebook — Zero-Dependency Stdio MCP Server (`notebook-mcp` / `lab-notebook-mcp`)
 *
 * Exposes local `.notebook/` bench entries, protocol templates, sample/cryobox registry,
 * and `.eln` / `.labitem.zip` cryptographic verification over JSON-RPC 2.0 (Model Context Protocol).
 *
 * Hard Security Invariant:
 *   `entry_sign` and `entry_witness` are NEVER exposed over MCP. Legal scientific attestations
 *   require an authenticated human action in `/notebook` or explicit CLI invocation.
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
  createCliDraftEntry,
  generateUlid,
  initVaultDir,
  listCliEntries,
  packLabItemDirectory,
  resolveCliVaultDir,
  verifyAnyTarget,
  verifyLabItemArchive,
} from './lab-notebook.mjs';

function writeToolsAllowed() {
  return (
    process.env.NOTEBOOK_MCP_ALLOW_WRITE === '1' ||
    process.env.LAB_NOTEBOOK_MCP_ALLOW_WRITE === '1'
  );
}

export const READ_MCP_TOOLS = [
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
    name: 'verify_record',
    description: 'Verify a local .notebook vault directory, an .eln (RO-Crate 1.1) archive, or a .labitem.zip package.',
    inputSchema: {
      type: 'object',
      properties: {
        targetPath: { type: 'string', description: 'Path to .notebook vault, .eln file, or .labitem.zip' },
      },
      required: ['targetPath'],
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
    name: 'entries_search',
    description: 'Search chronological bench entries in the local .notebook vault by keyword, tag, or date.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional search keyword or @CODE' },
      },
    },
  },
  {
    name: 'entries_get',
    description: 'Read a full bench entry (Markdown, protocol run, materials, tables, and seal status) by ID or slug.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Entry ULID or slug' },
      },
      required: ['id'],
    },
  },
  {
    name: 'protocols_list',
    description: 'List reusable SOP / protocol templates stored in the local .notebook vault.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'registry_lookup',
    description: 'Search samples, plasmids, animals, antibodies, reagents, and equipment in the workspace registry.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Code (e.g. PLAS-0001), name, RRID, or lot' },
      },
    },
  },
  {
    name: 'registry_lineage',
    description: 'Return upstream parents, downstream derivatives, and referencing entries for a registry code.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Entity code such as SAMP-0001' },
      },
      required: ['code'],
    },
  },
  {
    name: 'freezer_find_slot',
    description: 'Find available empty slots across cryoboxes in .notebook/registry/locations.',
    inputSchema: {
      type: 'object',
      properties: {
        boxCode: { type: 'string', description: 'Optional specific cryobox code' },
      },
    },
  },
  {
    name: 'list_local_notebooks',
    description: 'List local manuscript and grant drafts saved in .notebook/documents.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'read_local_notebook',
    description: 'Read a local manuscript or grant draft JSON by document ID.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Document ID from list_local_notebooks' },
      },
      required: ['id'],
    },
  },
];

export const WRITE_MCP_TOOLS = [
  {
    name: 'entries_create_draft',
    description: 'Create an unsigned draft bench entry in the local .notebook vault (human review required before signing).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        bodyMarkdown: { type: 'string' },
        workDate: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'registry_register_draft',
    description: 'Register a new sample, plasmid, reagent, or equipment item in .notebook/registry/entities.',
    inputSchema: {
      type: 'object',
      properties: {
        entityType: {
          type: 'string',
          enum: ['sample', 'plasmid', 'cell_line', 'animal', 'antibody', 'chemical', 'equipment'],
        },
        name: { type: 'string' },
        quantityValue: { type: 'number' },
        quantityUnit: { type: 'string' },
      },
      required: ['entityType', 'name'],
    },
  },
];

export const MCP_TOOLS = READ_MCP_TOOLS;

function loadJsonDir(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export function handleMcpRequest(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'conductscience-notebook-mcp', version: '1.0.0' },
      },
    };
  }
  if (method === 'notifications/initialized') return null;
  if (method === 'tools/list') {
    const tools = writeToolsAllowed()
      ? [...READ_MCP_TOOLS, ...WRITE_MCP_TOOLS]
      : READ_MCP_TOOLS;
    return { jsonrpc: '2.0', id, result: { tools } };
  }
  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments || {};
    const root = resolveCliVaultDir();
    try {
      if (toolName === 'entry_sign' || toolName === 'entry_witness') {
        throw new Error(
          'Security boundary: entry_sign and entry_witness are human-only legal attestations and are prohibited over MCP.'
        );
      }

      let payload;
      if (toolName === 'verify_labitem') {
        payload = verifyLabItemArchive(String(args.archivePath));
      } else if (toolName === 'verify_record') {
        payload = verifyAnyTarget(String(args.targetPath));
      } else if (toolName === 'pack_labitem') {
        const { zipBuf, itemManifest, archiveSha256 } = packLabItemDirectory(String(args.sourceDir), {
          title: args.title ? String(args.title) : undefined,
        });
        const out = path.resolve(String(args.outputPath));
        fs.writeFileSync(out, zipBuf);
        payload = { ok: true, outputPath: out, bytes: zipBuf.length, sha256: archiveSha256, item: itemManifest };
      } else if (toolName === 'entries_search') {
        const q = String(args.query || '').trim().toLowerCase();
        const entries = listCliEntries(root)
          .map((x) => x.entry)
          .filter(
            (e) =>
              !q ||
              String(e.title || '').toLowerCase().includes(q) ||
              String(e.bodyMarkdown || '').toLowerCase().includes(q)
          )
          .map((e) => ({
            id: e.id,
            workDate: e.workDate,
            title: e.title,
            state: e.state,
            version: e.currentVersion,
            tags: e.tags,
          }));
        payload = { entries };
      } else if (toolName === 'entries_get') {
        const target = String(args.id || '');
        const found = listCliEntries(root).find(
          (x) => x.entry.id === target || x.entry.slug === target
        );
        if (!found) throw new Error(`Entry not found: ${target}`);
        payload = { entry: found.entry };
      } else if (toolName === 'protocols_list') {
        const protocols = loadJsonDir(path.join(root, 'projects', 'general-lab', 'protocols'));
        payload = { protocols };
      } else if (toolName === 'registry_lookup') {
        const q = String(args.query || '').trim().toLowerCase();
        const entities = loadJsonDir(path.join(root, 'registry', 'entities')).filter(
          (e) =>
            !q ||
            String(e.code || '').toLowerCase().includes(q) ||
            String(e.name || '').toLowerCase().includes(q) ||
            String(e.rrid || '').toLowerCase().includes(q)
        );
        payload = { entities };
      } else if (toolName === 'registry_lineage') {
        const code = String(args.code || '').trim().toUpperCase();
        const entities = loadJsonDir(path.join(root, 'registry', 'entities'));
        const entity = entities.find((e) => String(e.code || '').toUpperCase() === code) || null;
        const parents = entity
          ? entities.filter((e) => (entity.parentCodes || []).includes(e.code))
          : [];
        const children = entities.filter((e) => (e.parentCodes || []).includes(code));
        payload = { entity, parents, children };
      } else if (toolName === 'freezer_find_slot') {
        const boxes = loadJsonDir(path.join(root, 'registry', 'locations')).filter(
          (b) => !args.boxCode || String(b.code || '').toUpperCase() === String(args.boxCode).toUpperCase()
        );
        const free = boxes.map((b) => {
          const used = new Set((b.slots || []).map((s) => `${s.rowIdx}:${s.colIdx}`));
          let firstFree = null;
          for (let r = 0; r < (b.rows || 9) && !firstFree; r++) {
            for (let c = 0; c < (b.cols || 9); c++) {
              if (!used.has(`${r}:${c}`)) {
                firstFree = `${String.fromCharCode(65 + r)}${c + 1}`;
                break;
              }
            }
          }
          return { boxCode: b.code, title: b.title, occupiedCount: used.size, capacity: (b.rows || 9) * (b.cols || 9), nextFreeSlot: firstFree };
        });
        payload = { boxes: free };
      } else if (toolName === 'entries_create_draft') {
        if (!writeToolsAllowed()) {
          throw new Error('Set NOTEBOOK_MCP_ALLOW_WRITE=1 to permit draft creation via MCP.');
        }
        const created = createCliDraftEntry({
          vaultDir: root,
          title: String(args.title || 'Draft Entry'),
          workDate: args.workDate ? String(args.workDate) : undefined,
        });
        if (args.bodyMarkdown) {
          fs.writeFileSync(path.join(created.folder, 'entry.md'), String(args.bodyMarkdown), 'utf8');
          created.entry.bodyMarkdown = String(args.bodyMarkdown);
          fs.writeFileSync(path.join(created.folder, 'state.json'), `${JSON.stringify(created.entry, null, 2)}\n`, 'utf8');
        }
        payload = { ok: true, entryId: created.entry.id, state: 'draft' };
      } else if (toolName === 'registry_register_draft') {
        if (!writeToolsAllowed()) {
          throw new Error('Set NOTEBOOK_MCP_ALLOW_WRITE=1 to permit draft registration via MCP.');
        }
        initVaultDir(root);
        const prefixes = { sample: 'SAMP', plasmid: 'PLAS', cell_line: 'CELL', animal: 'MICE', antibody: 'ANTB', chemical: 'CHEM', equipment: 'EQUP' };
        const et = String(args.entityType || 'sample');
        const pref = prefixes[et] || 'SAMP';
        const existing = loadJsonDir(path.join(root, 'registry', 'entities'));
        const code = `${pref}-${String(existing.length + 1).padStart(4, '0')}`;
        const now = new Date().toISOString();
        const item = {
          format: 'conductscience.lab-notebook.registry-entity/1',
          id: generateUlid(),
          code,
          entityType: et,
          name: String(args.name || code),
          quantityValue: Number(args.quantityValue ?? 1),
          quantityUnit: String(args.quantityUnit || 'unit'),
          parentCodes: [],
          stockHistory: [],
          createdAt: now,
          updatedAt: now,
        };
        fs.writeFileSync(path.join(root, 'registry', 'entities', `${code}.json`), `${JSON.stringify(item, null, 2)}\n`, 'utf8');
        payload = { ok: true, entity: item };
      } else if (toolName === 'list_local_notebooks') {
        const dir = path.join(root, 'documents');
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
        const fp = path.join(root, 'documents', `${safe}.json`);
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
