import type { AttachedFigure } from '@/components/labNotebook/labNotebookData';

export const CONDUCTVISION_HANDOFF_SCHEMA = 'conductvision.lab-notebook-handoff/1' as const;
const CONDUCTVISION_HANDOFF_ORIGIN = 'https://vision.conductscience.com';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,768}\.[A-Za-z0-9_-]{32,128}$/;

export interface ConductVisionHandoffPayload {
  schema: typeof CONDUCTVISION_HANDOFF_SCHEMA;
  trialId: string;
  title: string;
  protocolName: string;
  experimentLabel: string | null;
  clipName: string;
  researcherName: string | null;
  sourceUrl: string;
  scoredAt: string;
  appVersion: string;
  checklistName: string;
  journalSlug: string;
  datasetName: string;
  structuredAbstract: string;
  background: string;
  methods: string;
  results: string;
  conclusions: string;
  headlineKpis: Array<{ label: string; value: string; sublabel?: string }>;
  figures: AttachedFigure[];
}

export function isValidConductVisionToken(token: string): boolean {
  return TOKEN_PATTERN.test(token.trim());
}

/**
 * Fetches a verified ConductVision manuscript handoff payload server-side from the fixed
 * `https://vision.conductscience.com` origin using a short-lived HMAC-signed token.
 */
export async function fetchConductVisionHandoff(
  rawToken: string,
  opts?: { fetchImpl?: typeof fetch; timeoutMs?: number }
): Promise<{ payload: ConductVisionHandoffPayload | null; error: string | null }> {
  const token = rawToken.trim();
  if (!isValidConductVisionToken(token)) {
    return {
      payload: null,
      error: 'The ConductVision handoff link is malformed. Reopen it from ConductVision or import your .labitem.zip file.',
    };
  }

  const fetchImpl = opts?.fetchImpl ?? fetch;
  const timeoutMs = opts?.timeoutMs ?? 8000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = `${CONDUCTVISION_HANDOFF_ORIGIN}/api/lab-notebook/handoff?token=${encodeURIComponent(token)}`;
    const response = await fetchImpl(endpoint, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        payload: null,
        error:
          response.status === 401
            ? 'This ConductVision handoff link has expired. Return to ConductVision and click "Open pre-filled in Lab Notebook" again, or import your .labitem.zip file.'
            : 'Could not load the ConductVision analysis package right now. You can import your .labitem.zip file directly below.',
      };
    }

    const parsed = (await response.json()) as Partial<ConductVisionHandoffPayload>;
    if (
      parsed.schema !== CONDUCTVISION_HANDOFF_SCHEMA ||
      typeof parsed.trialId !== 'string' ||
      !parsed.trialId ||
      typeof parsed.title !== 'string' ||
      !parsed.title
    ) {
      return {
        payload: null,
        error: 'ConductVision returned an unexpected package format. Try importing your .labitem.zip file.',
      };
    }

    const safeFigures: AttachedFigure[] = Array.isArray(parsed.figures)
      ? parsed.figures
          .filter(
            (fig): fig is AttachedFigure =>
              Boolean(fig) &&
              typeof fig.id === 'string' &&
              typeof fig.label === 'string' &&
              typeof fig.filename === 'string' &&
              typeof fig.caption === 'string' &&
              typeof fig.imageUrl === 'string' &&
              fig.imageUrl.startsWith('https://')
          )
          .slice(0, 8)
      : [];

    return {
      payload: {
        schema: CONDUCTVISION_HANDOFF_SCHEMA,
        trialId: parsed.trialId,
        title: parsed.title,
        protocolName: typeof parsed.protocolName === 'string' ? parsed.protocolName : 'Behavioral Analysis',
        experimentLabel: typeof parsed.experimentLabel === 'string' ? parsed.experimentLabel : null,
        clipName: typeof parsed.clipName === 'string' ? parsed.clipName : '',
        researcherName: typeof parsed.researcherName === 'string' ? parsed.researcherName : null,
        sourceUrl:
          typeof parsed.sourceUrl === 'string' && parsed.sourceUrl.startsWith('https://')
            ? parsed.sourceUrl
            : CONDUCTVISION_HANDOFF_ORIGIN,
        scoredAt: typeof parsed.scoredAt === 'string' ? parsed.scoredAt : '',
        appVersion: typeof parsed.appVersion === 'string' ? parsed.appVersion : '',
        checklistName: typeof parsed.checklistName === 'string' ? parsed.checklistName : 'ARRIVE 2.0',
        journalSlug: typeof parsed.journalSlug === 'string' ? parsed.journalSlug : 'conductscience-journal',
        datasetName: typeof parsed.datasetName === 'string' ? parsed.datasetName : 'ConductVision',
        structuredAbstract: typeof parsed.structuredAbstract === 'string' ? parsed.structuredAbstract : '',
        background: typeof parsed.background === 'string' ? parsed.background : '',
        methods: typeof parsed.methods === 'string' ? parsed.methods : '',
        results: typeof parsed.results === 'string' ? parsed.results : '',
        conclusions: typeof parsed.conclusions === 'string' ? parsed.conclusions : '',
        headlineKpis: Array.isArray(parsed.headlineKpis) ? parsed.headlineKpis : [],
        figures: safeFigures,
      },
      error: null,
    };
  } catch {
    return {
      payload: null,
      error: 'Could not reach ConductVision to load your analysis package. Try again or import your .labitem.zip file.',
    };
  } finally {
    clearTimeout(timer);
  }
}
