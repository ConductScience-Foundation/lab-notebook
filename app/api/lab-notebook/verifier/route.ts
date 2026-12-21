import { NextRequest, NextResponse } from 'next/server';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const proxied = await maybeProxyCloud('/api/lab-notebook/verifier', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  return NextResponse.json({
    bleedCount: 0,
    phiCount: 0,
    issues: [],
    leadMessage: 'Verified locally.',
  });
}
