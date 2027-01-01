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

/** The account behind the page: whether someone is signed in, and what saving an entry answers. */
function account(opts: { signedIn?: boolean | (() => boolean); documents?: () => Response }) {
  const signedIn = () => (typeof opts.signedIn === 'function' ? opts.signedIn() : opts.signedIn !== false);
  return vi.fn(async (url: string, _init?: RequestInit) => {
    if (url === '/api/lab-notebook/billing') return Response.json({ signedIn: signedIn() });
    if (url === '/api/lab-notebook/blobs') {
      return signedIn() ? Response.json({ ok: true }) : Response.json({ error: 'Sign in.' }, { status: 401 });
    }
    return opts.documents ? opts.documents() : Response.json({ document: { id: 'server-doc-1', versionRev: 1 } });
  });
}

function openWindow() {
  const postMessage = vi.fn();
  const opener = { postMessage } as unknown as Window;
  Object.defineProperty(window, 'opener', { value: opener, configurable: true });
  const deliver = async (origin: string, data: unknown) => {
    window.dispatchEvent(new MessageEvent('message', { origin, source: opener, data }));
  };
  return { postMessage, deliver };
}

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

    const fetchMock = account({
      documents: () =>
        Response.json({ document: { id: 'server-doc-123', shareToken: 'tok-abc', versionRev: 1 } }),
    });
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

    await screen.findByText(/From Conductor OS: 1 file, complete and unchanged/i);
    expect(screen.getByText('protocol.yaml')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Add to Lab Notebook/i }));

    await screen.findByText(/Saved to your Lab Notebook/i);
    expect(screen.getByText(/is in your ConductScience account/i)).toBeTruthy();
    expect(screen.queryByText(/Not kept with the entry/i)).toBeNull();

    const saves = fetchMock.mock.calls.filter(([url]) => url === '/api/lab-notebook/documents');
    expect(saves).toHaveLength(1);
    expect(saves[0][1]?.method).toBe('POST');
    // The file itself went to the account, and the entry lists it.
    const files = fetchMock.mock.calls.filter(([url]) => url === '/api/lab-notebook/blobs');
    expect(files).toHaveLength(1);
    expect(JSON.parse(String(files[0][1]?.body))).toMatchObject({
      fileName: 'protocol.yaml',
      sha256: payload.files[0].sha256,
    });
    expect(String(saves[0][1]?.body)).toContain('"attachments":[{');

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
      account({ signedIn: false, documents: () => Response.json({ error: 'Sign in required.' }, { status: 401 }) })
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

    await screen.findByText(/From ConductCommons: 1 file/i);
    const signIn = await screen.findByRole('link', { name: 'Sign in' });
    expect(signIn.getAttribute('target')).toBe('_blank');
    fireEvent.click(screen.getByRole('button', { name: /Add to Lab Notebook/i }));

    await waitFor(() => {
      expect(screen.getByText(/Saved to your Lab Notebook/i)).toBeTruthy();
    });
    expect(screen.queryByText(/is in your ConductScience account/i)).toBeNull();
    expect(screen.getByText(/You are not signed in, so it is only in this browser/i)).toBeTruthy();
    const handoff = JSON.parse(window.sessionStorage.getItem(PENDING_ADD_HANDOFF_KEY) || '{}');
    expect(handoff.document.attachments[0].name).toBe('protocol.yaml');
    expect(handoff.document.attachments[0].inlineData).toMatch(/^data:/);
  });

  it('gives the account limit as the reason when the entry stays in this browser', async () => {
    const { deliver } = openWindow();
    const limit = 'Free accounts include up to 2 cloud-synced manuscripts.';
    vi.stubGlobal('fetch', account({ documents: () => Response.json({ error: limit, code: 'DOC_LIMIT' }, { status: 402 }) }));
    render(<AddToLabNotebookClient />);
    await deliver('https://signal.conductscience.com', await makeYamlMessage());
    await screen.findByText(/From ConductSignal: 1 file/i);
    fireEvent.click(screen.getByRole('button', { name: /Add to Lab Notebook/i }));
    expect(await screen.findByText(new RegExp(limit))).toBeTruthy();
    expect(screen.queryByText(/is in your ConductScience account/i)).toBeNull();
  });

  it('answers an app it does not know, so that app stops waiting', async () => {
    const { deliver, postMessage } = openWindow();
    vi.stubGlobal('fetch', account({}));
    render(<AddToLabNotebookClient />);
    await deliver('https://unknown.example', await makeYamlMessage());
    await screen.findByText(/does not take results from this address yet/i);
    const answer = postMessage.mock.calls.find(([msg]) => msg?.type === 'lab-notebook:error');
    expect(answer?.[1]).toBe('https://unknown.example');
    expect(screen.queryByText('protocol.yaml')).toBeNull();
  });

  it('notices that the person has signed in when they come back to this window', async () => {
    const { deliver } = openWindow();
    let signedIn = false;
    vi.stubGlobal('fetch', account({ signedIn: () => signedIn }));
    render(<AddToLabNotebookClient />);
    await deliver('https://zoo.conductscience.com', await makeYamlMessage());
    await screen.findByRole('link', { name: 'Sign in' });
    signedIn = true;
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull());
    expect(screen.getByText('protocol.yaml')).toBeTruthy();
  });

  it('does not say saved when neither the account nor the browser kept the entry', async () => {
    const { deliver, postMessage } = openWindow();
    vi.stubGlobal('fetch', account({ documents: () => Response.json({ error: 'Down.' }, { status: 503 }) }));
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    try {
      render(<AddToLabNotebookClient />);
      await deliver('https://art.conductscience.com', await makeYamlMessage());
      await screen.findByText(/From ConductArt: 1 file/i);
      fireEvent.click(screen.getByRole('button', { name: /Add to Lab Notebook/i }));
      expect(await screen.findByText(/no room left for the entry/i)).toBeTruthy();
      expect(postMessage.mock.calls.some(([msg]) => msg?.type === 'lab-notebook:added')).toBe(false);
    } finally {
      setItem.mockRestore();
    }
  });
});
