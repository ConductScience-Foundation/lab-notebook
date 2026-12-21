import fs from 'node:fs';
import path from 'node:path';

export interface StoredLocalDocRecord {
  id: string;
  shareToken: string;
  title: string;
  updatedAt: string;
  payload: Record<string, unknown>;
}

function vaultDir(): string {
  const configured = process.env.NOTEBOOK_DATA_DIR || process.env.LAB_NOTEBOOK_DATA_DIR;
  const legacyDir = path.resolve(process.cwd(), '.labnotebook');
  const rootDir = configured
    ? path.resolve(process.cwd(), configured)
    : fs.existsSync(legacyDir)
      ? legacyDir
      : path.resolve(process.cwd(), '.notebook');
  const dir = path.join(rootDir, 'documents');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function safeDocFile(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'doc-default';
  return path.join(vaultDir(), `${safe}.json`);
}

export function listLocalDocuments(): StoredLocalDocRecord[] {
  const dir = vaultDir();
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  const docs: StoredLocalDocRecord[] = [];
  for (const file of files) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as StoredLocalDocRecord;
      if (parsed && parsed.id && parsed.payload) docs.push(parsed);
    } catch {
      // Ignore malformed manually edited files
    }
  }
  return docs.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export function readLocalDocument(id: string): StoredLocalDocRecord | null {
  const fp = safeDocFile(id);
  if (!fs.existsSync(fp)) return null;
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf8')) as StoredLocalDocRecord;
  } catch {
    return null;
  }
}

export function writeLocalDocument(id: string, payload: Record<string, unknown>): StoredLocalDocRecord {
  const existing = readLocalDocument(id);
  const now = new Date().toISOString();
  const record: StoredLocalDocRecord = {
    id,
    shareToken: existing?.shareToken || `local-${id}`,
    title: String(payload.title || 'Untitled Research Manuscript'),
    updatedAt: now,
    payload: { ...payload, id, updatedAt: now },
  };
  fs.writeFileSync(safeDocFile(id), `${JSON.stringify(record, null, 2)}\n`, 'utf8');
  return record;
}

export async function maybeProxyCloud(
  apiPath: string,
  init?: { method?: string; body?: unknown }
): Promise<Response | null> {
  const base = (process.env.CONDUCTSCIENCE_CLOUD_URL || '').trim().replace(/\/+$/, '');
  if (!base) return null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const key = (process.env.CONDUCTSCIENCE_API_KEY || '').trim();
  if (key) headers.Authorization = `Bearer ${key}`;
  try {
    const res = await fetch(`${base}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`, {
      method: init?.method || 'GET',
      headers,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
    if (res.ok) return res;
  } catch {
    // Fall back cleanly to local/BYOK implementation
  }
  return null;
}

export async function runSelfHostedLlm(params: {
  systemPrompt: string;
  userPrompt: string;
  fallbackText: string;
}): Promise<{ text: string; via: string; engineLabel: string }> {
  const localUrl = (process.env.LOCAL_LLM_BASE_URL || '').trim().replace(/\/+$/, '');
  if (localUrl) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (process.env.LOCAL_LLM_API_KEY) {
        headers.Authorization = `Bearer ${process.env.LOCAL_LLM_API_KEY.trim()}`;
      }
      const model = (process.env.LOCAL_LLM_MODEL || 'qwen2.5:7b-instruct').trim();
      const res = await fetch(`${localUrl}/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.25,
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: params.userPrompt },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) return { text, via: 'vllm-lora', engineLabel: `Local Model (${model})` };
      }
    } catch {
      // Fall through
    }
  }

  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (openaiKey) {
    try {
      const model = (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim();
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: params.userPrompt },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) return { text, via: 'openai', engineLabel: `OpenAI (${model}, BYOK)` };
      }
    } catch {
      // Fall through
    }
  }

  const anthropicKey = (process.env.ANTHROPIC_API_KEY || '').trim();
  if (anthropicKey) {
    try {
      const model = (process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514').trim();
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 1800,
          system: params.systemPrompt,
          messages: [{ role: 'user', content: params.userPrompt }],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { content?: Array<{ text?: string }> };
        const text = json.content?.[0]?.text?.trim();
        if (text) return { text, via: 'anthropic', engineLabel: `Anthropic (${model}, BYOK)` };
      }
    } catch {
      // Fall through
    }
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    try {
      const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: params.systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { text, via: 'gemini', engineLabel: `Gemini (${model}, BYOK)` };
      }
    } catch {
      // Fall through
    }
  }

  return {
    text: params.fallbackText,
    via: 'grounded-local',
    engineLabel: 'Offline Deterministic Engine (set OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY, or LOCAL_LLM_BASE_URL for LLM generation)',
  };
}
