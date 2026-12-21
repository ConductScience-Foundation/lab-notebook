import { NextRequest, NextResponse } from 'next/server';
import { listLocalDocuments, writeLocalDocument } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ documents: listLocalDocuments() });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { id?: string; payload?: Record<string, unknown> };
  const payload = (body.payload || body) as Record<string, unknown>;
  const id = String(body.id || payload.id || `doc-${Date.now()}`);
  const saved = writeLocalDocument(id, payload);
  return NextResponse.json({ ok: true, document: saved });
}
