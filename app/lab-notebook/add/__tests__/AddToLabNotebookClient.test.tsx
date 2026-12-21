import { webcrypto } from 'node:crypto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import AddToLabNotebookClient from '../AddToLabNotebookClient';
import {
  ADD_PROTOCOL,
  PENDING_ADD_HANDOFF_KEY,
} from '@/lib/labNotebook/addProtocol';
import { sha256Hex } from '@/lib/labNotebook/cryptoSeal';

beforeAll(() => {
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  if (typeof window.sessionStorage?.clear === 'function') window.sessionStorage.clear();
  if (typeof window.localStorage?.clear === 'function') window.localStorage.clear();
  Object.defineProperty(window, 'opener', { value: null, configurable: true });
});

async function makeYamlMessage() {
  const bytes = new TextEncoder().encode('protocol: open-field\nversion: 1.0\n');
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const sha256 = await sha256Hex(bytes);
  return {
    type: 'lab-notebook:add',
    protocol: ADD_PROTOCOL,
    item: {
      title: 'Conductor OS YAML Protocol',
      kind: 'os.protocol',
      summary: 'Open-field protocol exported from Conductor OS.',
      sourceUrl: 'https://os.conductscience.com/protocols/open-field',
      createdAt: '2026-12-20T12:00:00Z',
    },
    files: [
      {
        name: 'protocol.yaml',
        type: 'text/yaml',
        size: bytes.byteLength,
        sha256,
        bytes: buffer,
      },
    ],
  };
}

describe('AddToLabNotebookClient', () => {
  it('syncs accepted Conductor OS YAML transfer to POST /api/lab-notebook/documents when signed in', async () => {
    const postMessage = vi.fn();
    const fakeOpener = { postMessage } as unknown as Window;
    Object.defineProperty(window, 'opener', { value: fakeOpener, configurable: true });

    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json(
        { document: { id: 'server-doc-123', shareToken: 'tok-abc', versionRev: 1 } },
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<AddToLabNotebookClient />);
    const payload = await makeYamlMessage();

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://os.conductscience.com',
        source: fakeOpener,
        data: payload,
      })
    );

    await screen.findByText(/Verified transfer from Conductor OS/i);
    expect(screen.getByText('protocol.yaml')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Add to Lab Notebook/i }));

    await screen.findByText(/Saved to Lab Notebook Studio/i);
    expect(screen.getByText(/synced to your ConductScience account/i)).toBeTruthy();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/lab-notebook/documents');
    expect(init?.method).toBe('POST');

    const addedCall = postMessage.mock.calls.find(
      ([msg]) => msg && typeof msg === 'object' && msg.type === 'lab-notebook:added'
    );
    expect(addedCall).toBeTruthy();
    expect(addedCall?.[0].entryUrl).toContain('/notebook?open-entry=server-doc-123');
    expect(addedCall?.[1]).toBe('https://os.conductscience.com');

    const storedHandoff = JSON.parse(window.sessionStorage.getItem(PENDING_ADD_HANDOFF_KEY) || '{}');
    expect(storedHandoff.document?.id).toBe('server-doc-123');
    expect(storedHandoff.document?.shareToken).toBe('tok-abc');
    expect(storedHandoff.document?.versionRev).toBe(1);
  });

  it('falls back cleanly to local Lab Notebook storage when POST /api/lab-notebook/documents returns 401', async () => {
    const postMessage = vi.fn();
    const fakeOpener = { postMessage } as unknown as Window;
    Object.defineProperty(window, 'opener', { value: fakeOpener, configurable: true });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: 'Sign in required.' }, { status: 401 }))
    );

    render(<AddToLabNotebookClient />);
    const payload = await makeYamlMessage();

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://commons.conductscience.com',
        source: fakeOpener,
        data: payload,
      })
    );

    await screen.findByText(/Verified transfer from ConductCommons/i);
    fireEvent.click(screen.getByRole('button', { name: /Add to Lab Notebook/i }));

    await waitFor(() => {
      expect(screen.getByText(/Saved to Lab Notebook Studio/i)).toBeTruthy();
    });
    expect(screen.queryByText(/synced to your ConductScience account/i)).toBeNull();
    expect(window.sessionStorage.getItem(PENDING_ADD_HANDOFF_KEY)).not.toBeNull();
  });
});
