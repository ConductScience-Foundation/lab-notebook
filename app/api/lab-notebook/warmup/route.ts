import { NextResponse } from 'next/server';

export async function POST() {
  const configured = Boolean(process.env.LOCAL_LLM_BASE_URL || process.env.CONDUCTSCIENCE_CLOUD_URL);
  return NextResponse.json({ ok: true, configured, status: configured ? 'ready' : 'unconfigured' });
}
