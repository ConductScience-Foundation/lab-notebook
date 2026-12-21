import { NextRequest, NextResponse } from 'next/server';
import type { BenchEntry } from '@/lib/labNotebook/elnDomain';
import {
  VaultEntryLockedError,
  listVaultEntries,
  saveVaultEntry,
} from '@/lib/server/elnVaultEngine';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') || '';
  const proxied = await maybeProxyCloud(`/api/lab-notebook/entries${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  return NextResponse.json({ entries: listVaultEntries(undefined, q), signedIn: true });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { entry?: BenchEntry } & Partial<BenchEntry>;
  const proxied = await maybeProxyCloud('/api/lab-notebook/entries', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  const payload = (body.entry || body) as BenchEntry;
  try {
    const saved = await saveVaultEntry(payload);
    return NextResponse.json({ ok: true, entry: saved });
  } catch (err) {
    if (err instanceof VaultEntryLockedError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 409 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save entry.' },
      { status: 400 }
    );
  }
}
