export const DEFAULT_LAB_NOTEBOOK_APP_URL = 'https://eln.conductscience.org';
export const LAB_NOTEBOOK_DEMO_URL = 'https://eln-demo.conductscience.org';

export const HOSTED_LAB_NOTEBOOK_ORIGINS = [
  'https://eln.conductscience.org',
  'https://notebook.conductscience.com',
] as const;

const ALLOWED_LAB_NOTEBOOK_ORIGINS = new Set<string>([
  ...HOSTED_LAB_NOTEBOOK_ORIGINS,
  LAB_NOTEBOOK_DEMO_URL,
]);

const LOCAL_DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function normalizeRootHref(url: URL): string {
  if (url.pathname === '/' && !url.search && !url.hash) {
    return url.origin;
  }
  return url.href;
}

/**
 * Resolves the browser link target for the signed ConductScience Electronic Lab
 * Notebook (`pub-ELN`), driven by `NEXT_PUBLIC_LAB_NOTEBOOK_APP_URL`.
 *
 * Distinct from `/lab-notebook` on conductscience.org (`LabNotebookStudio`
 * Manuscript Studio). Defaults to `https://eln.conductscience.org` until Wave 4
 * cutover Step 2 flips `NEXT_PUBLIC_LAB_NOTEBOOK_APP_URL` to
 * `https://notebook.conductscience.com`.
 */
export function labNotebookAppUrl(
  envValue: string | undefined = process.env.NEXT_PUBLIC_LAB_NOTEBOOK_APP_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV
): string {
  const given = envValue?.trim();
  if (!given) return DEFAULT_LAB_NOTEBOOK_APP_URL;
  try {
    const url = new URL(given);
    if (url.username || url.password) return DEFAULT_LAB_NOTEBOOK_APP_URL;
    if (ALLOWED_LAB_NOTEBOOK_ORIGINS.has(url.origin)) {
      return normalizeRootHref(url);
    }
    if (nodeEnv !== 'production' && LOCAL_DEV_ORIGIN.test(url.origin)) {
      return normalizeRootHref(url);
    }
  } catch {
    return DEFAULT_LAB_NOTEBOOK_APP_URL;
  }
  return DEFAULT_LAB_NOTEBOOK_APP_URL;
}

export function labNotebookAppHost(
  envValue: string | undefined = process.env.NEXT_PUBLIC_LAB_NOTEBOOK_APP_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV
): string {
  return new URL(labNotebookAppUrl(envValue, nodeEnv)).host;
}

export function isHostedLabNotebookUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return (HOSTED_LAB_NOTEBOOK_ORIGINS as readonly string[]).includes(url.origin);
  } catch {
    return false;
  }
}
