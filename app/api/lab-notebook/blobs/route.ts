import { NextRequest, NextResponse } from 'next/server';
import { putVaultBlob } from '@/lib/server/elnVaultEngine';
import { maybeProxyCloud } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    bytesBase64?: string;
    fileName?: string;
    mediaType?: string;
    sha256?: string;
  };
  const proxied = await maybeProxyCloud('/api/lab-notebook/blobs', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json(), { status: proxied.status });

  if (!body.bytesBase64) {
    return NextResponse.json({ error: 'Provide base64 blob payload.' }, { status: 400 });
  }
  try {
    const blob = putVaultBlob(Buffer.from(body.bytesBase64, 'base64'), {
      fileName: String(body.fileName || 'attachment.bin'),
      mediaType: String(body.mediaType || 'application/octet-stream'),
      expectedSha256: body.sha256,
    });
    return NextResponse.json({ ok: true, blob });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Blob upload failed.' },
      { status: 400 }
    );
  }
}
