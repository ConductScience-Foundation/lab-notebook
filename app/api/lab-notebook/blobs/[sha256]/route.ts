import { NextRequest, NextResponse } from 'next/server';
import { getVaultBlob } from '@/lib/server/elnVaultEngine';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, context: { params: Promise<{ sha256: string }> }) {
  const { sha256 } = await context.params;
  const proxied = await maybeProxyCloud(`/api/lab-notebook/blobs/${encodeURIComponent(sha256)}`);
  if (proxied && proxied.ok) {
    return new NextResponse(await proxied.arrayBuffer(), {
      status: 200,
      headers: {
        'Content-Type': proxied.headers.get('content-type') || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  const found = getVaultBlob(sha256);
  if (!found) return NextResponse.json({ error: 'Blob not found.' }, { status: 404 });
  return new NextResponse(new Uint8Array(found.bytes), {
    status: 200,
    headers: {
      'Content-Type': found.mediaType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
