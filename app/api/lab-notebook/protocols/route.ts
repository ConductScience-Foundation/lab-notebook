import { NextRequest, NextResponse } from 'next/server';
import type { ProtocolTemplate } from '@/lib/labNotebook/elnDomain';
import { listVaultProtocols, saveVaultProtocol } from '@/lib/server/elnVaultEngine';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET() {
  const proxied = await maybeProxyCloud('/api/lab-notebook/protocols');
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });
  return NextResponse.json({ protocols: listVaultProtocols() });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { protocol?: ProtocolTemplate } & Partial<ProtocolTemplate>;
  const proxied = await maybeProxyCloud('/api/lab-notebook/protocols', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });
  const saved = saveVaultProtocol((body.protocol || body) as ProtocolTemplate);
  return NextResponse.json({ ok: true, protocol: saved });
}
