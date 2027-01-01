/**
 * Keeps a file with a notebook entry. The server takes JSON with the bytes in base64 and files them under their
 * SHA-256, for signed-in people only. Every caller has to say what happened, so a file is never listed as kept
 * when it was not.
 */

/** The server reads at most 16 MB of JSON, and base64 adds a third. */
export const MAX_STORED_BYTES = 11 * 1024 * 1024;

export type StoreOutcome = 'stored' | 'signed-out' | 'too-large' | 'failed';

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return btoa(binary);
}

export async function storeNotebookFile(file: {
  bytes: Uint8Array;
  sha256: string;
  name: string;
  mediaType: string;
}): Promise<StoreOutcome> {
  if (file.bytes.byteLength > MAX_STORED_BYTES) return 'too-large';
  try {
    const res = await fetch('/api/lab-notebook/blobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bytesBase64: bytesToBase64(file.bytes),
        sha256: file.sha256,
        fileName: file.name,
        mediaType: file.mediaType,
      }),
    });
    if (res.ok) return 'stored';
    if (res.status === 401) return 'signed-out';
    return res.status === 413 ? 'too-large' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Why a file was not kept, for the person who sent it. */
export function notStoredReason(outcome: Exclude<StoreOutcome, 'stored'>): string {
  if (outcome === 'signed-out') return 'Sign in to keep this file with the entry.';
  if (outcome === 'too-large') return 'This file is over the 11 MB limit for files kept with an entry.';
  return 'The file could not be saved. Try again.';
}
