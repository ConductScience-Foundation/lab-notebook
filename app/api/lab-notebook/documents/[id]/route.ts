import { NextRequest, NextResponse } from 'next/server';
import { readLocalDocument, writeLocalDocument } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const doc = readLocalDocument(id);
  if (!doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 });
  return NextResponse.json({ document: doc });
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { payload?: Record<string, unknown> };
  const saved = writeLocalDocument(id, (body.payload || body) as Record<string, unknown>);
  return NextResponse.json({ ok: true, document: saved });
}
