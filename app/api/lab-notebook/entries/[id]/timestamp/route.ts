import { NextRequest, NextResponse } from 'next/server';
import { requestRfc3161Timestamp } from '@/lib/labNotebook/rfc3161';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    sealHash?: string;
    chain?: string;
    seq?: number;
    tsaUrl?: string;
  };
  try {
    const stamped = await requestRfc3161Timestamp({
      sealHashHex: String(body.sealHash || ''),
      chain: String(body.chain || 'web'),
      seq: Number(body.seq || 1),
      tsaUrl: body.tsaUrl || process.env.NOTEBOOK_TSA_URL,
    });
    return NextResponse.json({
      record: stamped.record,
      authority: stamped.authority,
      genTimeIso: stamped.parsed.genTimeIso,
      tsaUrl: stamped.tsaUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'RFC 3161 timestamp query failed.' },
      { status: 400 }
    );
  }
}
