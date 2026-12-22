import { describe, expect, it, vi } from 'vitest';
import {
  LIBRARY_RAW_API_DATABASES,
  buildLibraryApiUrl,
  buildLibraryCurlCommand,
  normalizeLibraryApiResponseToTable,
  pullLibraryDatabaseTable,
} from '../libraryApiConnector';

describe('ConductScience Library Raw-Data API Connector', () => {
  it('builds canonical /api/<database>/v1 URLs and cURL commands', () => {
    expect(LIBRARY_RAW_API_DATABASES.length).toBeGreaterThanOrEqual(10);
    expect(buildLibraryApiUrl('cell-lines', 'MCF-7', 25)).toBe('/api/cell-lines/v1?q=MCF-7&limit=25');
    expect(buildLibraryCurlCommand('speech-norms', 'MLU', 10)).toBe(
      'curl -sS "https://conductscience.org/api/speech-norms/v1?q=MLU&limit=10"'
    );
  });

  it('normalizes nested Library API JSON payloads into tabular headers and rows', () => {
    const sample = {
      data: {
        total: 2,
        results: [
          { accession: 'CVCL_0031', name: 'MCF-7', species: 'Homo sapiens', tags: ['breast', 'adenocarcinoma'] },
          { accession: 'CVCL_1906', name: 'HEp-2', species: 'Homo sapiens', tags: ['HeLa contaminant'] },
        ],
      },
    };
    const parsed = normalizeLibraryApiResponseToTable(sample);
    expect(parsed.total).toBe(2);
    expect(parsed.headers).toEqual(['accession', 'name', 'species', 'tags']);
    expect(parsed.rows[0]).toEqual(['CVCL_0031', 'MCF-7', 'Homo sapiens', 'breast; adenocarcinoma']);
    expect(parsed.rows[1]).toEqual(['CVCL_1906', 'HEp-2', 'Homo sapiens', 'HeLa contaminant']);
  });

  it('pulls live API rows when available and falls back cleanly when local service is offline', async () => {
    const liveFetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: {
            total: 1,
            rows: [{ symbol: 'PCSK9', name: 'proprotein convertase', linked_trials: 142 }],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const liveResult = await pullLibraryDatabaseTable('genes', 'PCSK9', 10, liveFetcher);
    expect(liveResult.sourceMode).toBe('live-api');
    expect(liveResult.headers).toEqual(['symbol', 'name', 'linked_trials']);
    expect(liveResult.rows).toEqual([['PCSK9', 'proprotein convertase', '142']]);

    const offlineFetcher = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;

    const fallbackResult = await pullLibraryDatabaseTable('cell-lines', 'HEp-2', 10, offlineFetcher);
    expect(fallbackResult.sourceMode).toBe('schema-preview');
    expect(fallbackResult.rows.some((r) => r.includes('HEp-2'))).toBe(true);
  });
});
