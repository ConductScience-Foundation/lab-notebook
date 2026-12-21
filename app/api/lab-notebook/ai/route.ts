import { NextRequest, NextResponse } from 'next/server';
import { maybeProxyCloud, runSelfHostedLlm } from '@/lib/server/selfHostedEngine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const proxied = await maybeProxyCloud('/api/lab-notebook/ai', { method: 'POST', body });
  if (proxied) return NextResponse.json(await proxied.json());

  const mode = String(body.mode || 'chat');
  const section = String(body.section || 'abstract');
  const sectionText = String(body.sectionText || '');
  const selectedText = String(body.selectedText || '');
  const targetJournal = String(body.targetJournalName || 'ConductScience Journal');
  const prompt = String(body.prompt || '');

  const systemPrompt = [
    `You are ConductScience Lab Notebook's scientific writing assistant preparing a manuscript for ${targetJournal}.`,
    'Preserve every quantitative value, sample size, confidence interval, p-value, and bracketed citation [n] verbatim.',
    'Write concise, plain, matter-of-fact scientific prose without hype words or em-dashes.',
  ].join(' ');

  const userPrompt = [
    `Mode: ${mode} | Section: ${section}`,
    prompt ? `Instruction: ${prompt}` : '',
    selectedText ? `Selected passage:\n${selectedText}` : '',
    sectionText ? `Current section text:\n${sectionText}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const fallbackText =
    sectionText.trim() ||
    `Draft ${section} prepared in local mode for ${targetJournal}. Configure OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY, LOCAL_LLM_BASE_URL, or CONDUCTSCIENCE_CLOUD_URL in .env.local for generative AI restyling.`;

  const result = await runSelfHostedLlm({ systemPrompt, userPrompt, fallbackText });

  if (mode === 'inline-comment') {
    return NextResponse.json({
      text: result.text,
      inlineComment: {
        reply: `Reviewed for ${targetJournal}.`,
        proposedReplacement: result.text,
      },
      via: result.via,
      engineLabel: result.engineLabel,
    });
  }

  return NextResponse.json({
    text: result.text,
    via: result.via,
    engineLabel: result.engineLabel,
  });
}
