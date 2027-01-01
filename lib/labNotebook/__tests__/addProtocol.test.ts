import { webcrypto } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ADD_PROTOCOL,
  MAX_FILE_BYTES,
  OPEN_ENTRY,
  READY,
  buildNotebookDocumentFromCheckedAdd,
  checkAdd,
  isAddMessage,
  keepFiles,
  senderName,
  type AddedFile,
} from '@/lib/labNotebook/addProtocol';
import { sha256Hex } from '@/lib/labNotebook/cryptoSeal';

beforeAll(() => {
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  }
});

async function makeAddFile(name: string, type: string, content: string | Uint8Array) {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const sha256 = await sha256Hex(bytes);
  return {
    name,
    type,
    size: bytes.byteLength,
    sha256,
    bytes: buffer,
  };
}

async function makeValidPayload(overrides?: Partial<Record<string, unknown>>) {
  const csvFile = await makeAddFile(
    'cohort-summary.csv',
    'text/csv',
    'Group,Distance\nVehicle,14.2\nDiazepam,16.8\n'
  );
  return {
    type: 'lab-notebook:add',
    protocol: ADD_PROTOCOL,
    item: {
      title: 'RCF / RPM Centrifuge Calculation',
      kind: 'tools.calculation',
      summary: '3000 rpm at 150 mm rotor radius produces 1509.3 xg.',
      markdown: '### Calculation details\nVerified rotor radius 150 mm.',
      sourceUrl: 'https://conductscience.com/tools/rcf-rpm-calculator',
      createdAt: '2026-12-18T12:00:00Z',
    },
    files: [csvFile],
    ...overrides,
  };
}

describe('conductscience.lab-notebook.add/1 protocol receiver', () => {
  it('allows every ConductX workspace, Simulation and Atlas by its own name', () => {
    for (const [host, name] of [
      ['core', 'ConductX'],
      ['archaeology', 'ConductArchaeology'],
      ['ecology', 'ConductEcology'],
      ['paleo', 'ConductPaleontology'],
      ['signal', 'ConductSignal'],
      ['water', 'ConductWater'],
      ['zoo', 'ConductZoo'],
      ['art', 'ConductArt'],
      ['cloud', 'ConductCloud'],
      ['simulation', 'ConductSimulation'],
      ['atlas', 'ConductAtlas'],
    ]) {
      expect(senderName(`https://${host}.conductscience.com`, false)).toBe(name);
      expect(senderName(`http://${host}.conductscience.com`, false)).toBeNull();
    }
  });

  it('files a Methods paragraph and ConductIDs in Methods, not in Results', async () => {
    const payload = await makeValidPayload();
    const cid = 'cid:sub:04hmasw9nf6yy0938nkrkaydhc';
    const methods = 'Heart rate was compared by condition with a paired t test.';
    const res = await checkAdd(
      {
        ...payload,
        protocol: 'conductscience.lab-notebook.add/2',
        item: { ...payload.item, methods, conductIds: [{ label: 'Study', cid }] },
      },
      'https://signal.conductscience.com',
      false
    );
    if (!('add' in res)) throw new Error(res.refused);
    const { doc } = buildNotebookDocumentFromCheckedAdd(res.add, { notebookOrigin: 'https://conductscience.org' });
    expect(doc.sections.methods).toContain(methods);
    expect(doc.sections.methods).toContain(`Study: ${cid}`);
    expect(doc.sections.results).not.toContain(methods);
    expect(doc.sections.methods).not.toContain('Imported via');

    for (const bad of [{ label: 'Study', cid: 'cid:sub:short' }, { label: '', cid }, 'cid']) {
      const refused = await checkAdd(
        { ...payload, item: { ...payload.item, conductIds: [bad] } },
        'https://signal.conductscience.com',
        false
      );
      expect('refused' in refused).toBe(true);
    }
    const long = await checkAdd(
      { ...payload, item: { ...payload.item, methods: 'x'.repeat(8001) } },
      'https://signal.conductscience.com',
      false
    );
    expect('refused' in long).toBe(true);
  });

  it('shows finished results as they were sent, and invents no statistics or chart from them', async () => {
    const payload = await makeValidPayload();
    const groups = await makeAddFile(
      'groups.csv',
      'text/csv',
      'Habitat,n,mean,sd\r\n"Cove, north",3,178.512345,10.4\r\nForest,3,219.8,13.71\r\n'
    );
    const long = await makeAddFile('long.csv', 'text/csv', `a,b\n${Array.from({ length: 41 }, (_, i) => `r${i},1`).join('\n')}\n`);
    const build = async (methods?: string) => {
      const res = await checkAdd(
        { ...payload, item: { ...payload.item, ...(methods ? { methods } : {}) }, files: [groups, long] },
        'https://zoo.conductscience.com',
        false
      );
      if (!('add' in res)) throw new Error(res.refused);
      return buildNotebookDocumentFromCheckedAdd(res.add, { notebookOrigin: 'https://conductscience.org' }).doc;
    };
    const doc = await build('Means were compared with a paired t test.');
    expect(doc.figures).toHaveLength(0);
    expect(doc.tables).toHaveLength(1);
    expect(doc.tables[0].columns).toEqual(['Habitat', 'n', 'mean', 'sd']);
    expect(doc.tables[0].rows).toEqual([
      ['Cove, north', '3', '178.5', '10.4'],
      ['Forest', '3', '219.8', '13.71'],
    ]);
    expect(doc.tables[0].footnote).toMatch(/four significant digits/);

    // A raw table with no Methods is still described, and a comma inside quotes no longer splits a name in two.
    const raw = await build();
    expect(JSON.stringify(raw.tables[0].rows)).toContain('Cove, north');
    expect(raw.figures[0].rows.map((r) => r.label)).toContain('Cove, north');
  });

  it('keeps every file it does not draw, and names the ones it could not keep', async () => {
    const file = (name: string, type: string, size: number) =>
      ({ name, type, size, sha256: name.padEnd(64, '0'), bytes: new ArrayBuffer(Math.min(size, 64)) }) as AddedFile;
    const files = [
      file('chart.png', 'image/png', 2000),
      file('table.csv', 'text/csv', 2000),
      file('big.zip', 'application/zip', 4_000_000),
    ];
    const names = (k: { attachments: { name: string }[] }) => k.attachments.map((a) => a.name);

    const inAccount = await keepFiles(files, true, async () => 'stored');
    expect(names(inAccount)).toEqual(['table.csv', 'big.zip']);
    expect(inAccount.attachments.every((a) => !a.inlineData)).toBe(true);

    const store = async () => 'stored' as const;
    const signedOut = await keepFiles(files, false, store);
    expect(names(signedOut)).toEqual(['table.csv']);
    expect(signedOut.attachments[0].inlineData).toMatch(/^data:text\/csv;base64,/);
    expect(signedOut.notKept).toEqual([{ name: 'big.zip', reason: expect.stringMatching(/Sign in/) }]);

    const failed = await keepFiles(files, true, async () => 'failed');
    expect(failed.notKept.map((f) => f.name)).toEqual(['big.zip']);
  });

  it('allows the eight ConductScience origins (including Replicate) and rejects unknown origins', () => {
    expect(senderName('https://conductscience.com', false)).toBe('ConductScience');
    expect(senderName('https://www.conductscience.com', false)).toBe('ConductScience');
    expect(senderName('https://vision.conductscience.com', false)).toBe('ConductVision');
    expect(senderName('https://app.conductsignal.com', false)).toBe('ConductSignal');
    expect(senderName('https://conductscience.org', false)).toBe('ConductScience');
    expect(senderName('https://library.conductscience.org', false)).toBe('ConductScience Library');
    expect(senderName('https://os.conductscience.com', false)).toBe('Conductor OS');
    expect(senderName('https://commons.conductscience.com', false)).toBe('ConductCommons');
    expect(senderName('https://replicate.conductscience.com', false)).toBe('ConductScience Replicate');
    expect(senderName('https://evil.example', false)).toBeNull();
    expect(senderName('https://conductscience.com.evil.example', false)).toBeNull();
    expect(senderName('http://localhost:3000', false)).toBeNull();
    expect(senderName('http://localhost:3000', true)).toBe('Local ConductScience app');
  });

  it('accepts a ConductScience Library CSV, JSON, and HTML export bundle from library.conductscience.org', async () => {
    const csvFile = await makeAddFile(
      'trials-records.csv',
      'text/csv',
      'NCT ID,Phase,Enrollment\nNCT03574597,PHASE3,17604\n'
    );
    const jsonFile = await makeAddFile(
      'trials-provenance.json',
      'application/json',
      JSON.stringify({ schema: 'conductscience.library.export/1', database: 'trials' })
    );
    const htmlFile = await makeAddFile(
      'trials-citations.html',
      'text/html',
      '<article><h1>Trials export</h1></article>'
    );
    const res = await checkAdd(
      {
        type: 'lab-notebook:add',
        protocol: ADD_PROTOCOL,
        item: {
          title: 'Trials: Search clinical trials',
          kind: 'Clinical database query',
          summary: 'Verified release rows exported from ConductScience Open Library.',
          markdown: '## Trials\n- L1: NCT03574597',
          sourceUrl: 'https://library.conductscience.org/trials',
          createdAt: '2026-12-29T12:00:00Z',
        },
        files: [csvFile, jsonFile, htmlFile],
      },
      'https://library.conductscience.org',
      false
    );
    expect('add' in res).toBe(true);
    if ('add' in res) {
      expect(res.add.sender).toBe('ConductScience Library');
      expect(res.add.files).toHaveLength(3);
    }
  });

  it('accepts a Replicate methods-packet/1 bundle from replicate.conductscience.com', async () => {
    const packetFile = await makeAddFile(
      'methods-packet.json',
      'application/json',
      JSON.stringify({ schema: 'conductscience.methods-packet/1', protocolRef: { slug: 'conductor-rotarod-accelerating' } })
    );
    const htmlFile = await makeAddFile(
      'methods-draft.html',
      'text/html',
      '<article><h1>Methods Draft: Accelerating Rotarod</h1></article>'
    );
    const protocolFile = await makeAddFile(
      'protocol.json',
      'application/json',
      JSON.stringify({ slug: 'conductor-rotarod-accelerating', version: '1.0.0' })
    );
    const roCrateFile = await makeAddFile(
      'ro-crate-metadata.json',
      'application/json',
      JSON.stringify({ '@context': 'https://w3id.org/ro/crate/1.3/context' })
    );

    const res = await checkAdd(
      {
        type: 'lab-notebook:add',
        protocol: ADD_PROTOCOL,
        item: {
          title: 'Methods: Accelerating Rotarod Motor Coordination Assay (v1.0.0)',
          kind: 'replicate.methods.run',
          summary: 'Standard 300-second accelerating rotarod protocol compiled by Replicate.',
          markdown: '# Methods Draft\n\nRotarod 4 to 40 RPM over 300 s.',
          sourceUrl: 'https://conductscience.com/replicate/protocols/conductor-rotarod-accelerating',
          createdAt: '2026-12-20T18:00:00Z',
        },
        files: [packetFile, htmlFile, protocolFile, roCrateFile],
      },
      'https://replicate.conductscience.com',
      false
    );

    expect('add' in res).toBe(true);
    if (!('add' in res)) return;
    expect(res.add.sender).toBe('ConductScience Replicate');
    expect(res.add.files).toHaveLength(4);
  });

  it('exposes the READY handshake message and detects add messages', () => {
    expect(READY).toEqual({ type: 'lab-notebook:ready', protocol: 'conductscience.lab-notebook.add/1' });
    expect(isAddMessage({ type: 'lab-notebook:add' })).toBe(true);
    expect(isAddMessage({ type: 'other' })).toBe(false);
    expect(isAddMessage(null)).toBe(false);
  });

  it('accepts a valid add payload with verified SHA-256 and builds a NotebookDocument', async () => {
    const payload = await makeValidPayload();
    const res = await checkAdd(payload, 'https://conductscience.com', false);
    expect('add' in res).toBe(true);
    if (!('add' in res)) return;

    expect(res.add.sender).toBe('ConductScience');
    expect(res.add.files).toHaveLength(1);
    expect(res.add.files[0].name).toBe('cohort-summary.csv');

    const { doc, entryUrl } = buildNotebookDocumentFromCheckedAdd(res.add, {
      notebookOrigin: 'https://conductscience.org',
    });
    expect(doc.title).toBe('RCF / RPM Centrifuge Calculation');
    expect(doc.sourceUrl).toBe('https://conductscience.com/tools/rcf-rpm-calculator');
    expect(doc.tables.length).toBeGreaterThanOrEqual(1);
    expect(entryUrl).toContain(`https://conductscience.org/notebook?${OPEN_ENTRY}=`);
    expect(entryUrl).toContain(encodeURIComponent(doc.id));
  });

  it('refuses untrusted origins, wrong protocols, and tampered SHA-256 digests', async () => {
    const payload = await makeValidPayload();

    const badOrigin = await checkAdd(payload, 'https://untrusted.example', false);
    expect('refused' in badOrigin).toBe(true);

    const badProto = await checkAdd(
      { ...payload, protocol: 'conductscience.lab-notebook.add/99' },
      'https://conductscience.com',
      false
    );
    expect('refused' in badProto).toBe(true);

    const tamperedFile = { ...payload.files[0], sha256: '0'.repeat(64) };
    const tampered = await checkAdd(
      { ...payload, files: [tamperedFile] },
      'https://conductscience.com',
      false
    );
    expect('refused' in tampered).toBe(true);
    if ('refused' in tampered) {
      expect(tampered.refused).toMatch(/SHA-256/i);
    }
  });

  it('enforces file count (1-5), 20 MiB limit, extension allowlist, and unique names', async () => {
    const payload = await makeValidPayload();

    const emptyFiles = await checkAdd({ ...payload, files: [] }, 'https://vision.conductscience.com', false);
    expect('refused' in emptyFiles).toBe(true);

    const sixFiles = await Promise.all(
      [1, 2, 3, 4, 5, 6].map((i) => makeAddFile(`f${i}.json`, 'application/json', `{"i":${i}}`))
    );
    const tooMany = await checkAdd(
      { ...payload, files: sixFiles },
      'https://vision.conductscience.com',
      false
    );
    expect('refused' in tooMany).toBe(true);

    const badExt = await makeAddFile('script.svg', 'image/svg+xml', '<svg/>');
    const refusedSvg = await checkAdd(
      { ...payload, files: [badExt] },
      'https://app.conductsignal.com',
      false
    );
    expect('refused' in refusedSvg).toBe(true);

    const dupA = await makeAddFile('Report.json', 'application/json', '{"a":1}');
    const dupB = await makeAddFile('report.json', 'application/json', '{"b":2}');
    const refusedDup = await checkAdd(
      { ...payload, files: [dupA, dupB] },
      'https://app.conductsignal.com',
      false
    );
    expect('refused' in refusedDup).toBe(true);

    const oversizedBuffer = new ArrayBuffer(MAX_FILE_BYTES + 1);
    const oversized = {
      name: 'huge.json',
      type: 'application/json',
      size: oversizedBuffer.byteLength,
      sha256: 'a'.repeat(64),
      bytes: oversizedBuffer,
    };
    const refusedSize = await checkAdd(
      { ...payload, files: [oversized] },
      'https://conductscience.org',
      false
    );
    expect('refused' in refusedSize).toBe(true);
    if ('refused' in refusedSize) {
      expect(refusedSize.refused).toMatch(/20 MB/i);
    }
  });

  it('accepts YAML payloads from Conductor OS and ConductCommons', async () => {
    const yamlFile = await makeAddFile(
      'protocol.yaml',
      'text/yaml',
      'protocol: open-field\nversion: 1.0\n'
    );
    const ymlFile = await makeAddFile(
      'workflow.yml',
      'application/x-yaml',
      'steps:\n  - calibrate\n  - acquire\n'
    );
    const payload = await makeValidPayload({
      item: {
        title: 'Conductor OS Acquisition Protocol',
        kind: 'os.protocol',
        summary: 'Validated YAML protocol manifest from Conductor OS.',
        sourceUrl: 'https://os.conductscience.com/protocols/open-field',
        createdAt: '2026-12-20T12:00:00Z',
      },
      files: [yamlFile, ymlFile],
    });

    const osRes = await checkAdd(payload, 'https://os.conductscience.com', false);
    expect('add' in osRes).toBe(true);
    if ('add' in osRes) {
      expect(osRes.add.sender).toBe('Conductor OS');
      expect(osRes.add.files.map((f) => f.name)).toEqual(['protocol.yaml', 'workflow.yml']);
    }

    const commonsRes = await checkAdd(payload, 'https://commons.conductscience.com', false);
    expect('add' in commonsRes).toBe(true);
    if ('add' in commonsRes) {
      expect(commonsRes.add.sender).toBe('ConductCommons');
    }

    const mismatchedYaml = await makeAddFile('notes.txt', 'text/yaml', 'key: value\n');
    const refusedMismatch = await checkAdd(
      { ...payload, files: [mismatchedYaml] },
      'https://os.conductscience.com',
      false
    );
    expect('refused' in refusedMismatch).toBe(true);
  });
});
