import { describe, expect, it, vi } from 'vitest';
import {
  CONDUCTVISION_HANDOFF_SCHEMA,
  fetchConductVisionHandoff,
  isValidConductVisionToken,
} from '../conductvisionHandoff';
import { parseLabItemZipToDocument } from '../parseLabItemZip';

function buildStoreZip(entries: Array<{ name: string; bytes: Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(18, entry.bytes.length, true);
    lv.setUint32(22, entry.bytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, entry.bytes.length, true);
    cv.setUint32(24, entry.bytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);

    localParts.push(lfh, entry.bytes);
    centralParts.push(cdh);
    offset += lfh.length + entry.bytes.length;
  }

  const cdSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

describe('ConductVision Lab Notebook handoff & .labitem.zip import', () => {
  it('validates handoff tokens strictly and fetches only from vision.conductscience.com', async () => {
    expect(isValidConductVisionToken('invalid')).toBe(false);
    expect(isValidConductVisionToken('eyJ0cmlhbElkIjoiMSJ9.abcdefghijklmnopqrstuvwxyz0123456789ABCDEF')).toBe(true);

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toMatch(/^https:\/\/vision\.conductscience\.com\/api\/lab-notebook\/handoff\?token=/);
      return new Response(
        JSON.stringify({
          schema: CONDUCTVISION_HANDOFF_SCHEMA,
          trialId: 'cmxnq3tni0003rhnzxgr55xp1',
          title: 'Elevated Zero Maze — 3_3AKO_F',
          protocolName: 'Elevated Zero Maze',
          experimentLabel: 'Zero Maze Pilot',
          clipName: '3_3AKO_F.AVI',
          researcherName: 'Sydney Benson',
          sourceUrl: 'https://vision.conductscience.com/dashboard/experiments/exp1/videos/up1',
          scoredAt: '2026-12-14T18:00:00.000Z',
          appVersion: '0.67.0',
          checklistName: 'ARRIVE 2.0',
          journalSlug: 'conductscience-journal',
          datasetName: 'ConductVision · 3_3AKO_F',
          structuredAbstract: 'Background: Zero Maze test.',
          background: 'Automated behavioral tracking.',
          methods: 'ConductVisionF dual-model pipeline at 30 fps.',
          results: 'Open-arm time was 24.4% (87.1 s).',
          conclusions: 'Ready for cohort comparison.',
          headlineKpis: [{ label: 'Open-arm time', value: '24.4%' }],
          figures: [
            {
              id: 'fig1',
              label: 'Publication figure',
              filename: '3_3AKO_F_publication_figure.png',
              caption: 'Figure 1. Zero Maze summary.',
              imageUrl: 'https://cscvisionprodca682998.blob.core.windows.net/production/fig.png',
            },
            {
              id: 'bad-fig',
              label: 'Unsafe protocol',
              filename: 'bad.png',
              caption: 'Bad',
              imageUrl: 'javascript:alert(1)',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const token = 'eyJ0cmlhbElkIjoiMSJ9.abcdefghijklmnopqrstuvwxyz0123456789ABCDEF';
    const res = await fetchConductVisionHandoff(token, { fetchImpl: mockFetch as unknown as typeof fetch });
    expect(res.error).toBeNull();
    expect(res.payload?.title).toBe('Elevated Zero Maze — 3_3AKO_F');
    expect(res.payload?.figures).toHaveLength(1);
    expect(res.payload?.figures[0].id).toBe('fig1');
  });

  it('returns an actionable error on expired (401) handoff tokens', async () => {
    const mockFetch = vi.fn(async () => new Response('{"error":"expired"}', { status: 401 }));
    const token = 'eyJ0cmlhbElkIjoiMSJ9.abcdefghijklmnopqrstuvwxyz0123456789ABCDEF';
    const res = await fetchConductVisionHandoff(token, { fetchImpl: mockFetch as unknown as typeof fetch });
    expect(res.payload).toBeNull();
    expect(res.error).toMatch(/expired/i);
  });

  it('parses a STORE .labitem.zip bundle into a pre-filled ConductVision manuscript document', async () => {
    const enc = new TextEncoder();
    const manifest = {
      format: 'conductscience.lab-notebook.item/1',
      id: 'item-zero-maze-1',
      title: 'Elevated Zero Maze — 3_3AKO_F.AVI',
      summary: 'Open-arm time: 24.4% · Total distance: 6.91 m',
      source: {
        extension: 'conductvision',
        appVersion: '0.67.0',
        url: 'https://vision.conductscience.com/dashboard/experiments/exp1/videos/up1',
      },
      preview: {
        kind: 'table',
        rows: [
          ['Open-arm time', '24.4%'],
          ['Total distance', '6.91 m'],
        ],
      },
      files: [{ name: '3_3AKO_F_publication_figure.png', mediaType: 'image/png', bytes: 8 }],
      data: { protocol: 'Elevated Zero Maze', clipName: '3_3AKO_F.AVI' },
    };

    const zipBytes = buildStoreZip([
      { name: 'item.json', bytes: enc.encode(JSON.stringify(manifest)) },
      { name: 'files/3_3AKO_F_publication_figure.png', bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) },
    ]);

    const doc = await parseLabItemZipToDocument(zipBytes, {
      defaultAuthor: 'Sydney Benson',
      isSignedIn: true,
    });

    expect(doc.source).toBe('conductvision');
    expect(doc.title).toBe('Elevated Zero Maze — 3_3AKO_F.AVI');
    expect(doc.authors).toBe('Sydney Benson');
    expect(doc.checklistName).toBe('ARRIVE 2.0');
    expect(doc.sections.results).toContain('Open-arm time: 24.4%');
    expect(doc.sections.methods).toContain('ConductVision');
    expect(doc.attachedFigures).toHaveLength(1);
    expect(doc.attachedFigures?.[0].imageUrl).toMatch(/^data:image\/png;base64,/);
  });
});
