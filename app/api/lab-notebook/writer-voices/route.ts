import { NextRequest, NextResponse } from 'next/server';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET() {
  const proxied = await maybeProxyCloud('/api/lab-notebook/writer-voices');
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });
  return NextResponse.json({ voices: [] });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const proxied = await maybeProxyCloud('/api/lab-notebook/writer-voices', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });
  return NextResponse.json({ ok: true, voices: [] });
}
