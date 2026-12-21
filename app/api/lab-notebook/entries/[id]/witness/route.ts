import { NextRequest, NextResponse } from 'next/server';
import type { BenchEntry } from '@/lib/labNotebook/elnDomain';
import { getVaultEntryById, saveVaultEntry, verifyVaultSessionToken } from '@/lib/server/elnVaultEngine';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { entry?: BenchEntry } & Partial<BenchEntry>;
  const proxied = await maybeProxyCloud(`/api/lab-notebook/entries/${encodeURIComponent(id)}/witness`, {
    method: 'POST',
    body,
  });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  const existing = getVaultEntryById(id);
  if (!existing) return NextResponse.json({ error: 'Entry not found.' }, { status: 404 });

  const sessionUser = verifyVaultSessionToken(req.cookies.get('cs_notebook_session')?.value);
  const payload = (body.entry || body) as BenchEntry;
  const latest = payload.versions?.[payload.versions.length - 1];
  const authorAcct = (latest?.signEnvelope?.seal?.signer?.account || '').toLowerCase();
  const witnessAcct = (
    sessionUser?.email ||
    latest?.witnessEnvelope?.seal?.signer?.account ||
    ''
  ).toLowerCase();

  if (authorAcct && witnessAcct && authorAcct === witnessAcct) {
    return NextResponse.json(
      { error: 'Two-person witnessing requires an independent colleague.' },
      { status: 403 }
    );
  }

  const saved = await saveVaultEntry(payload, { allowWitnessTransition: true });
  return NextResponse.json({ ok: true, entry: saved });
}
