import { NextRequest, NextResponse } from 'next/server';
import type { BenchEntry } from '@/lib/labNotebook/elnDomain';
import {
  VaultEntryLockedError,
  deleteVaultDraftEntry,
  getVaultEntryById,
  saveVaultEntry,
} from '@/lib/server/elnVaultEngine';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const proxied = await maybeProxyCloud(`/api/lab-notebook/entries/${encodeURIComponent(id)}`);
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  const entry = getVaultEntryById(id);
  if (!entry) return NextResponse.json({ error: 'Entry not found.' }, { status: 404 });
  return NextResponse.json({ entry });
}

export async function PUT(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { entry?: BenchEntry } & Partial<BenchEntry>;
  const proxied = await maybeProxyCloud(`/api/lab-notebook/entries/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body,
  });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  const payload = { ...((body.entry || body) as BenchEntry), id };
  try {
    const saved = await saveVaultEntry(payload);
    return NextResponse.json({ ok: true, entry: saved });
  } catch (err) {
    if (err instanceof VaultEntryLockedError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 409 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to update entry.' },
      { status: 400 }
    );
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const proxied = await maybeProxyCloud(`/api/lab-notebook/entries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  const res = deleteVaultDraftEntry(id);
  if (res.locked) {
    return NextResponse.json(
      { error: 'Signed entries are immutable and cannot be deleted.', code: 'ENTRY_VERSION_LOCKED' },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: res.deleted });
}
