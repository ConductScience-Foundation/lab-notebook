import { NextRequest, NextResponse } from 'next/server';
import type { RegistryEntity } from '@/lib/labNotebook/elnDomain';
import { listVaultRegistryEntities, saveVaultRegistryEntities } from '@/lib/server/elnVaultEngine';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET() {
  const proxied = await maybeProxyCloud('/api/lab-notebook/registry/entities');
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });
  return NextResponse.json({ entities: listVaultRegistryEntities() });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    entities?: RegistryEntity[];
    entity?: RegistryEntity;
  } & Partial<RegistryEntity>;
  const proxied = await maybeProxyCloud('/api/lab-notebook/registry/entities', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });
  const list = Array.isArray(body.entities)
    ? body.entities
    : body.entity
      ? [body.entity]
      : [body as RegistryEntity];
  const saved = saveVaultRegistryEntities(list);
  return NextResponse.json({ ok: true, entities: saved });
}
