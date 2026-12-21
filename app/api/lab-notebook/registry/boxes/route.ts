import { NextRequest, NextResponse } from 'next/server';
import type { StorageBox } from '@/lib/labNotebook/elnDomain';
import { listVaultStorageBoxes, saveVaultStorageBox } from '@/lib/server/elnVaultEngine';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET() {
  const proxied = await maybeProxyCloud('/api/lab-notebook/registry/boxes');
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });
  return NextResponse.json({ boxes: listVaultStorageBoxes() });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { box?: StorageBox } & Partial<StorageBox>;
  const proxied = await maybeProxyCloud('/api/lab-notebook/registry/boxes', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });
  try {
    const saved = saveVaultStorageBox((body.box || body) as StorageBox);
    return NextResponse.json({ ok: true, box: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Slot conflict.', code: 'SLOT_OCCUPIED' },
      { status: 409 }
    );
  }
}
