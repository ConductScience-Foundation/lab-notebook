/**
 * Bidirectional `.eln` Consortium Archive (`application/vnd.eln+zip` / RO-Crate 1.1)
 * and Competitor Migration Bridge (`eLabFTW`, `Chemotion`, `Kadi4Mat`, `RSpace`, `Benchling`).
 *
 * - Exports ConductScience Notebook projects to standards-compliant `.eln` ZIP archives containing
 *   a single root directory, `ro-crate-metadata.json` (`https://w3id.org/ro/crate/1.1/context`),
 *   rendered HTML + Markdown entries, binary blobs, and `.research/lab-notebook/` `manifest/1`,
 *   `seal/1`, and RFC 3161 `timestamp/1` proofs for lossless round-trip verification.
 * - Imports `.eln` RO-Crate archives and Benchling HTML/CSV/GenBank export ZIPs into native
 *   `BenchEntry` records under `kind: "import"` seals with honest `entry.json.imported` attribution.
 */

import { buildZipArchive, utf8Bytes, type ZipEntry as OutZipEntry } from '@/components/labNotebook/exportEngine';
import { sha256Hex, type SealAccount } from '@/lib/labNotebook/cryptoSeal';
import { detectAttachmentPreviewKind } from '@/lib/labNotebook/blobPreviewEngine';
import {
  ENTRY_FORMAT,
  REGISTRY_ENTITY_FORMAT,
  buildBenchEntryManifestFiles,
  generateUlid,
  nextEntityCode,
  signBenchEntry,
  slugifyEntryTitle,
  type BenchBlobAttachment,
  type BenchEntry,
  type BenchSequenceBlock,
  type RegistryEntity,
  type RegistryEntityType,
} from '@/lib/labNotebook/elnDomain';
import { extractEntryBytes, readZipEntries } from '@/lib/labNotebook/parseLabItemZip';
import { serializeTimestampRecordLine } from '@/lib/labNotebook/rfc3161';
import { parseSequenceText } from '@/lib/labNotebook/sequenceEngine';

export interface ElnExportInput {
  projectSlug: string;
  projectTitle: string;
  entries: ReadonlyArray<BenchEntry>;
  entities?: ReadonlyArray<RegistryEntity>;
  blobBytesBySha256?: ReadonlyMap<string, Uint8Array>;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderStandaloneEntryHtml(entry: BenchEntry, mdText: string): string {
  const latest = entry.versions[entry.versions.length - 1];
  const proofLine = latest
    ? `Signed v${latest.version} by ${latest.signEnvelope.seal.signer.name} at ${latest.signEnvelope.seal.signedAt} (manifest SHA-256 ${latest.manifestHash})`
    : 'Draft entry (unsigned)';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(entry.title)}</title>
<style>
  body { font-family: Inter, system-ui, sans-serif; max-width: 780px; margin: 32px auto; color: #111827; line-height: 1.6; padding: 0 16px; }
  h1 { font-size: 24px; margin-bottom: 4px; }
  .meta { color: #6B7280; font-size: 13px; border-bottom: 1px solid #ECEEF2; padding-bottom: 12px; margin-bottom: 20px; }
  pre { background: #F9FAFB; border: 1px solid #ECEEF2; border-radius: 6px; padding: 12px; overflow-x: auto; font-size: 13px; white-space: pre-wrap; }
</style>
</head>
<body>
  <h1>${escapeHtml(entry.title)}</h1>
  <div class="meta">${escapeHtml(entry.workDate)} · ${escapeHtml(entry.author.name)} · ${escapeHtml(proofLine)}</div>
  <pre>${escapeHtml(mdText)}</pre>
</body>
</html>
`;
}

/**
 * Compiles a project into a standards-compliant `.eln` (`application/vnd.eln+zip`) RO-Crate 1.1 archive.
 */
export async function exportProjectToElnZip(input: ElnExportInput): Promise<{
  zipBytes: Uint8Array;
  fileName: string;
  roCrateJson: Record<string, unknown>;
}> {
  const rootSlug = slugifyEntryTitle(input.projectSlug || 'conductscience-notebook');
  const rootPrefix = `${rootSlug}/`;
  const zipFiles: OutZipEntry[] = [];

  const graph: Array<Record<string, unknown>> = [
    {
      '@id': 'ro-crate-metadata.json',
      '@type': 'CreativeWork',
      conformsTo: { '@id': 'https://w3id.org/ro/crate/1.1' },
      about: { '@id': './' },
    },
  ];

  const rootParts: Array<{ '@id': string }> = [];
  const authorsAdded = new Set<string>();
  const chainLines: string[] = [];
  const timestampLines: string[] = [];

  for (const entry of input.entries) {
    const folderRel = `entries/${entry.workDate}-${entry.slug}-${entry.id.slice(-6)}/`;
    rootParts.push({ '@id': `./${folderRel}` });

    const authorId = entry.author.orcid
      ? entry.author.orcid
      : `#person-${slugifyEntryTitle(entry.author.name)}`;
    if (!authorsAdded.has(authorId)) {
      authorsAdded.add(authorId);
      graph.push({
        '@id': authorId,
        '@type': 'Person',
        name: entry.author.name,
        ...(entry.author.account ? { identifier: entry.author.account } : {}),
      });
    }

    const { entryJsonText, entryMdText, blocksJsonText } = await buildBenchEntryManifestFiles(entry);
    const entryHtmlText = renderStandaloneEntryHtml(entry, entryMdText);

    const entryJsonBytes = utf8Bytes(entryJsonText);
    const entryMdBytes = utf8Bytes(entryMdText);
    const entryHtmlBytes = utf8Bytes(entryHtmlText);
    const blocksJsonBytes = utf8Bytes(blocksJsonText);

    const entryParts: Array<{ '@id': string }> = [
      { '@id': `./${folderRel}entry.html` },
      { '@id': `./${folderRel}entry.md` },
      { '@id': `./${folderRel}entry.json` },
      { '@id': `./${folderRel}blocks.json` },
    ];

    zipFiles.push(
      { name: `${rootPrefix}${folderRel}entry.json`, data: entryJsonBytes },
      { name: `${rootPrefix}${folderRel}entry.md`, data: entryMdBytes },
      { name: `${rootPrefix}${folderRel}entry.html`, data: entryHtmlBytes },
      { name: `${rootPrefix}${folderRel}blocks.json`, data: blocksJsonBytes }
    );

    graph.push(
      {
        '@id': `./${folderRel}entry.html`,
        '@type': 'File',
        name: `${entry.title} (HTML)`,
        encodingFormat: 'text/html',
        contentSize: String(entryHtmlBytes.byteLength),
        sha256: await sha256Hex(entryHtmlBytes),
      },
      {
        '@id': `./${folderRel}entry.md`,
        '@type': 'File',
        name: `${entry.title} (Markdown)`,
        encodingFormat: 'text/markdown',
        contentSize: String(entryMdBytes.byteLength),
        sha256: await sha256Hex(entryMdBytes),
      },
      {
        '@id': `./${folderRel}entry.json`,
        '@type': 'File',
        name: 'entry.json',
        encodingFormat: 'application/json',
        contentSize: String(entryJsonBytes.byteLength),
        sha256: await sha256Hex(entryJsonBytes),
      },
      {
        '@id': `./${folderRel}blocks.json`,
        '@type': 'File',
        name: 'blocks.json',
        encodingFormat: 'application/json',
        contentSize: String(blocksJsonBytes.byteLength),
        sha256: await sha256Hex(blocksJsonBytes),
      }
    );

    for (const att of entry.attachments) {
      const safeName = att.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const attRel = `${folderRel}attachments/${safeName}`;
      const rawBytes = input.blobBytesBySha256?.get(att.sha256.toLowerCase());
      if (rawBytes) {
        zipFiles.push({ name: `${rootPrefix}${attRel}`, data: rawBytes });
        entryParts.push({ '@id': `./${attRel}` });
        graph.push({
          '@id': `./${attRel}`,
          '@type': 'File',
          name: att.name,
          encodingFormat: att.mediaType || 'application/octet-stream',
          contentSize: String(rawBytes.byteLength),
          sha256: att.sha256.toLowerCase(),
        });
      }
    }

    for (const ver of entry.versions) {
      const manifestPath = `.research/lab-notebook/manifests/${entry.id}/v${ver.version}.json`;
      zipFiles.push({
        name: `${rootPrefix}${manifestPath}`,
        data: utf8Bytes(`${JSON.stringify(ver.manifest, null, 2)}\n`),
      });
      chainLines.push(ver.signEnvelope.sealLine);
      if (ver.witnessEnvelope) {
        chainLines.push(ver.witnessEnvelope.sealLine);
      }
      if (ver.timestampRecord) {
        timestampLines.push(serializeTimestampRecordLine(ver.timestampRecord));
      }
    }

    graph.push({
      '@id': `./${folderRel}`,
      '@type': 'Dataset',
      identifier: entry.id,
      name: entry.title,
      dateCreated: entry.workDate,
      dateModified: entry.updatedAt,
      author: { '@id': authorId },
      keywords: entry.tags.join(', '),
      hasPart: entryParts,
    });
  }

  if (input.entities && input.entities.length > 0) {
    for (const ent of input.entities) {
      const entRel = `registry/entities/${ent.code}.json`;
      zipFiles.push({
        name: `${rootPrefix}${entRel}`,
        data: utf8Bytes(`${JSON.stringify(ent, null, 2)}\n`),
      });
    }
  }

  if (chainLines.length > 0) {
    zipFiles.push({
      name: `${rootPrefix}.research/lab-notebook/chains/web.jsonl`,
      data: utf8Bytes(`${chainLines.join('\n')}\n`),
    });
  }
  if (timestampLines.length > 0) {
    zipFiles.push({
      name: `${rootPrefix}.research/lab-notebook/timestamps/web.jsonl`,
      data: utf8Bytes(`${timestampLines.join('\n')}\n`),
    });
  }

  graph.splice(1, 0, {
    '@id': './',
    '@type': 'Dataset',
    name: input.projectTitle || 'ConductScience Notebook Export',
    datePublished: new Date().toISOString(),
    sdPublisher: {
      '@type': 'Organization',
      name: 'ConductScience Notebook',
      url: 'https://conductscience.org/notebook',
    },
    hasPart: rootParts,
  });

  const roCrateJson: Record<string, unknown> = {
    '@context': 'https://w3id.org/ro/crate/1.1/context',
    '@graph': graph,
  };

  zipFiles.unshift({
    name: `${rootPrefix}ro-crate-metadata.json`,
    data: utf8Bytes(`${JSON.stringify(roCrateJson, null, 2)}\n`),
  });

  return {
    zipBytes: buildZipArchive(zipFiles),
    fileName: `${rootSlug}-${new Date().toISOString().slice(0, 10)}.eln`,
    roCrateJson,
  };
}

function stripHtmlToMarkdown(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface ImportedElnWorkspaceResult {
  sourceSystem: string;
  entries: BenchEntry[];
  entities: RegistryEntity[];
  extractedBlobs: Map<string, Uint8Array>;
  summary: string;
}

/**
 * Imports a `.eln` Consortium archive (`eLabFTW`, `Chemotion`, `Kadi4Mat`, `RSpace`, `ConductScience`)
 * or a `Benchling` ZIP export into native `BenchEntry` and `RegistryEntity` records under `import` seals.
 */
export async function importElnOrCompetitorZip(params: {
  zipBytes: Uint8Array;
  archiveName: string;
  importer: SealAccount;
  projectSlug?: string;
}): Promise<ImportedElnWorkspaceResult> {
  const zipMap = readZipEntries(params.zipBytes);
  const decoder = new TextDecoder('utf-8');
  const extractedBlobs = new Map<string, Uint8Array>();
  const importedEntries: BenchEntry[] = [];
  const importedEntities: RegistryEntity[] = [];
  const projectSlug = params.projectSlug || 'imported-lab';

  // Locate ro-crate-metadata.json at root or single top-level folder
  const roCrateKey = Array.from(zipMap.keys()).find((k) =>
    /(?:^|\/)ro-crate-metadata\.json$/i.test(k)
  );

  if (roCrateKey) {
    const rootPrefix = roCrateKey.slice(0, roCrateKey.length - 'ro-crate-metadata.json'.length);
    const roBytes = await extractEntryBytes(zipMap.get(roCrateKey)!);
    const roJson = JSON.parse(decoder.decode(roBytes)) as {
      '@graph'?: Array<Record<string, unknown>>;
    };
    const graph = Array.isArray(roJson['@graph']) ? roJson['@graph'] : [];
    const byId = new Map<string, Record<string, unknown>>();
    for (const node of graph) {
      if (typeof node['@id'] === 'string') byId.set(node['@id'], node);
    }

    const rootDataset =
      byId.get('./') ||
      graph.find((n) => n['@type'] === 'Dataset' && n['@id'] !== 'ro-crate-metadata.json');

    const publisherObj = rootDataset?.sdPublisher as Record<string, unknown> | undefined;
    const sourceSystem =
      String(
        publisherObj?.name ||
          (/elabftw/i.test(decoder.decode(roBytes))
            ? 'eLabFTW'
            : /chemotion/i.test(decoder.decode(roBytes))
              ? 'Chemotion ELN'
              : /kadi/i.test(decoder.decode(roBytes))
                ? 'Kadi4Mat'
                : /rspace/i.test(decoder.decode(roBytes))
                  ? 'RSpace'
                  : 'RO-Crate .eln Archive')
      ).trim();

    // Load any ConductScience registry entities bundled inside the .eln
    for (const [zPath, zEntry] of zipMap.entries()) {
      if (zPath.startsWith(`${rootPrefix}registry/entities/`) && zPath.endsWith('.json')) {
        try {
          const parsed = JSON.parse(decoder.decode(await extractEntryBytes(zEntry))) as RegistryEntity;
          if (parsed && parsed.code) importedEntities.push(parsed);
        } catch {
          // Ignore malformed third-party files
        }
      }
    }

    const hasPartRaw = rootDataset?.hasPart;
    const partRefs: string[] = Array.isArray(hasPartRaw)
      ? hasPartRaw
          .map((p) => (typeof p === 'string' ? p : (p as { '@id'?: string })?.['@id'] || ''))
          .filter(Boolean)
      : graph
          .filter((n) => n['@type'] === 'Dataset' && n !== rootDataset)
          .map((n) => String(n['@id'] || ''))
          .filter(Boolean);

    for (const partId of partRefs) {
      const dsNode = byId.get(partId);
      if (!dsNode) continue;
      const cleanRel = partId.replace(/^\.\//, '');
      const title = String(dsNode.name || cleanRel.replace(/\/$/, '') || 'Imported Experiment');
      const createdRaw = String(dsNode.dateCreated || dsNode.datePublished || new Date().toISOString());
      const workDate = /^\d{4}-\d{2}-\d{2}/.test(createdRaw)
        ? createdRaw.slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      const modifiedRaw = String(dsNode.dateModified || createdRaw);

      let authorName = params.importer.name;
      const authRef = dsNode.author as { '@id'?: string; name?: string } | undefined;
      if (authRef?.name) {
        authorName = String(authRef.name);
      } else if (authRef?.['@id'] && byId.has(authRef['@id'])) {
        authorName = String(byId.get(authRef['@id'])?.name || authorName);
      }

      // Inspect files inside this entry dataset folder
      const entryZipPrefix = `${rootPrefix}${cleanRel.endsWith('/') ? cleanRel : `${cleanRel}/`}`;
      let bodyMarkdown = '';
      let blocksData: Partial<BenchEntry> = {};
      const attachments: BenchBlobAttachment[] = [];
      const sequences: BenchSequenceBlock[] = [];

      for (const [zName, zEntry] of zipMap.entries()) {
        if (!zName.startsWith(entryZipPrefix) || zName.endsWith('/')) continue;
        const subName = zName.slice(entryZipPrefix.length);
        const fileBytes = await extractEntryBytes(zEntry);

        if (subName === 'entry.md' || subName.endsWith('.md')) {
          bodyMarkdown = decoder.decode(fileBytes);
        } else if (subName === 'blocks.json') {
          try {
            blocksData = JSON.parse(decoder.decode(fileBytes)) as Partial<BenchEntry>;
          } catch {
            // Ignore
          }
        } else if (subName === 'entry.json') {
          // Handled via metadata
        } else if (subName.endsWith('.html') || subName.endsWith('.htm')) {
          if (!bodyMarkdown) {
            bodyMarkdown = stripHtmlToMarkdown(decoder.decode(fileBytes));
          }
        } else {
          const digest = await sha256Hex(fileBytes);
          extractedBlobs.set(digest, fileBytes);
          const baseFileName = subName.split('/').pop() || subName;
          const previewKind = detectAttachmentPreviewKind(baseFileName);
          if (previewKind === 'sequence') {
            sequences.push(parseSequenceText(decoder.decode(fileBytes), baseFileName));
          }
          attachments.push({
            id: `att-${digest.slice(0, 10)}`,
            sha256: digest,
            name: baseFileName,
            mediaType: 'application/octet-stream',
            byteSize: fileBytes.byteLength,
            previewKind,
            uploadedAt: new Date().toISOString(),
          });
        }
      }

      const recordBytesForHash = utf8Bytes(`${title}\n${createdRaw}\n${bodyMarkdown}`);
      const draftEntry: BenchEntry = {
        format: ENTRY_FORMAT,
        id: generateUlid(),
        projectSlug,
        slug: slugifyEntryTitle(title),
        title,
        workDate,
        author: { account: null, name: authorName },
        template: 'imported-eln',
        tags: String(dsNode.keywords || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        state: 'draft',
        currentVersion: 1,
        imported: {
          id: String(dsNode.identifier || partId),
          author: authorName,
          system: sourceSystem,
          created: createdRaw,
          modified: modifiedRaw,
          sha256: await sha256Hex(recordBytesForHash),
        },
        bodyMarkdown: bodyMarkdown || `Imported from ${sourceSystem} (${params.archiveName}).`,
        protocolRun: blocksData.protocolRun ?? undefined,
        materials: Array.isArray(blocksData.materials) ? blocksData.materials : [],
        assayTables: Array.isArray(blocksData.assayTables) ? blocksData.assayTables : [],
        attachments,
        sequences: Array.isArray(blocksData.sequences) && blocksData.sequences.length > 0 ? blocksData.sequences : sequences,
        reactions: Array.isArray(blocksData.reactions) ? blocksData.reactions : [],
        figures: Array.isArray(blocksData.figures) ? blocksData.figures : [],
        versions: [],
        updatedAt: new Date().toISOString(),
      };

      const { entry: sealedImport } = await signBenchEntry({
        entry: draftEntry,
        signer: params.importer,
        kind: 'import',
      });
      importedEntries.push(sealedImport);
    }

    return {
      sourceSystem,
      entries: importedEntries,
      entities: importedEntities,
      extractedBlobs,
      summary: `Imported ${importedEntries.length} ${importedEntries.length === 1 ? 'entry' : 'entries'} and ${importedEntities.length} registry item(s) from ${sourceSystem}.`,
    };
  }

  // Fallback: Benchling / RSpace / Generic Lab ZIP export (HTML/MD entries + CSV registry + .gb/.fasta plasmids)
  for (const [zName, zEntry] of zipMap.entries()) {
    if (zName.endsWith('/') || zName.includes('__MACOSX')) continue;
    const baseName = zName.split('/').pop() || zName;
    const lower = baseName.toLowerCase();
    const bytes = await extractEntryBytes(zEntry);

    if (lower.endsWith('.gb') || lower.endsWith('.gbk') || lower.endsWith('.fasta') || lower.endsWith('.fa')) {
      const seqBlock = parseSequenceText(decoder.decode(bytes), baseName);
      const code = nextEntityCode('plasmid', importedEntities);
      const now = new Date().toISOString();
      importedEntities.push({
        format: REGISTRY_ENTITY_FORMAT,
        id: generateUlid(),
        code,
        entityType: 'plasmid',
        name: seqBlock.name,
        quantityValue: 50,
        quantityUnit: 'uL',
        parentCodes: [],
        notes: `Imported sequence (${seqBlock.sequence.length} bp, ${seqBlock.topology}) from ${params.archiveName}.`,
        stockHistory: [],
        createdAt: now,
        updatedAt: now,
      });
    } else if (lower.endsWith('.csv') && /registry|inventory|entities|samples|plasmids/i.test(lower)) {
      const lines = decoder.decode(bytes).split(/\r?\n/).filter((l) => l.trim());
      if (lines.length >= 2) {
        const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
        const nameIdx = Math.max(0, headers.findIndex((h) => /name|title|entity/.test(h)));
        const typeIdx = headers.findIndex((h) => /type|schema|kind/.test(h));
        for (let r = 1; r < lines.length; r += 1) {
          const cols = lines[r].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
          const entName = cols[nameIdx];
          if (!entName) continue;
          const rawType = (typeIdx >= 0 ? cols[typeIdx] : '').toLowerCase();
          const entityType: RegistryEntityType = rawType.includes('plasmid')
            ? 'plasmid'
            : rawType.includes('cell')
              ? 'cell_line'
              : rawType.includes('animal') || rawType.includes('mouse')
                ? 'animal'
                : rawType.includes('antibod')
                  ? 'antibody'
                  : rawType.includes('chem') || rawType.includes('reagent')
                    ? 'chemical'
                    : 'sample';
          const now = new Date().toISOString();
          importedEntities.push({
            format: REGISTRY_ENTITY_FORMAT,
            id: generateUlid(),
            code: nextEntityCode(entityType, importedEntities),
            entityType,
            name: entName,
            quantityValue: 1,
            quantityUnit: 'vial',
            parentCodes: [],
            stockHistory: [],
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    } else if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.md')) {
      const text = decoder.decode(bytes);
      const md = lower.endsWith('.md') ? text : stripHtmlToMarkdown(text);
      const title = baseName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      const workDate = new Date().toISOString().slice(0, 10);
      const draft: BenchEntry = {
        format: ENTRY_FORMAT,
        id: generateUlid(),
        projectSlug,
        slug: slugifyEntryTitle(title),
        title,
        workDate,
        author: { account: null, name: params.importer.name },
        template: 'benchling-import',
        tags: ['imported'],
        state: 'draft',
        currentVersion: 1,
        imported: {
          id: zName,
          author: params.importer.name,
          system: 'Benchling / External ZIP',
          created: workDate,
          modified: workDate,
          sha256: await sha256Hex(bytes),
        },
        bodyMarkdown: md,
        materials: [],
        assayTables: [],
        attachments: [],
        sequences: [],
        reactions: [],
        figures: [],
        versions: [],
        updatedAt: new Date().toISOString(),
      };
      const { entry: sealed } = await signBenchEntry({
        entry: draft,
        signer: params.importer,
        kind: 'import',
      });
      importedEntries.push(sealed);
    }
  }

  return {
    sourceSystem: 'Benchling / External ZIP',
    entries: importedEntries,
    entities: importedEntities,
    extractedBlobs,
    summary: `Imported ${importedEntries.length} notebook ${importedEntries.length === 1 ? 'entry' : 'entries'} and ${importedEntities.length} registry item(s) from ${params.archiveName}.`,
  };
}
